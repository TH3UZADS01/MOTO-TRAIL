import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {profileStore} from '../src/save-store';

test('PostgreSQL migrates existing accounts, enforces authenticated CAS and recovers the confirmed save from disk after restart',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'moto-cloud-db-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const pg=new PGlite(dir),ana=crypto.randomUUID(),beto=crypto.randomUUID();
 try{
  await pg.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid);
   create function auth.uid() returns uuid language sql stable as
    $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as
    $$select current_setting('request.jwt.claims',true)::jsonb$$;
   grant usage on schema auth to anon,authenticated;`);
  await pg.query('insert into auth.users values ($1),($2)',[ana,beto]);
  await pg.exec(await readFile(new URL('../supabase/migrations/001_initial_progress.sql',import.meta.url),'utf8'));
  await pg.exec('set role anon');
  await assert.rejects(pg.query('select * from public.moto_progress'),/permission denied/);
  await pg.exec('set role authenticated');
  const identity=async(id:string)=>pg.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({email:'rider@example.test'})]);
  const document=profileStore({getItem:()=>null,setItem:()=>{}},null).read();
  delete document.data.career.finance; // Initial schema predates the calendar and CNH.
  const insert=(id:string,save:unknown)=>pg.query('insert into public.moto_progress(owner_id,document) values ($1,$2) returning provenance,progress_id',[id,JSON.stringify(save)]);
  await identity(ana);
  assert.deepEqual((await insert(ana,document)).rows,[{provenance:'local_unverified',progress_id:document.progressId}]);
  await assert.rejects(insert(ana,{...document,progressId:crypto.randomUUID()}),/unique/);
  await identity(beto);
  assert.deepEqual((await pg.query('select * from public.moto_progress')).rows,[]);
  await assert.rejects(insert(ana,{...document,progressId:crypto.randomUUID()}),/row-level security/);
  await assert.rejects(insert(beto,document),/unique/);
  document.progressId=crypto.randomUUID();
  await assert.rejects(insert(beto,{...document,data:{...document.data,career:{...document.data.career,job:{}}}}),/check constraint/);
  await assert.rejects(insert(beto,{...document,data:{career:{}}}),/check constraint/);
  await insert(beto,document);
  await assert.rejects(pg.exec('update public.moto_progress set document=document'),/permission denied/);
  await assert.rejects(pg.exec('delete from public.moto_progress'),/permission denied/);
  assert.equal((await pg.query('select owner_id from public.moto_progress')).rows.length,1);
  // Upgrade populated Phase 2 rows in place and exercise the actual PostgreSQL RPC.
  await pg.exec('reset role');
  await pg.exec(await readFile(new URL('../supabase/migrations/002_progress_sync.sql',import.meta.url),'utf8'));
  assert.equal((await pg.query('select * from public.moto_progress_history')).rows.length,2);
  await pg.exec('set role authenticated');await identity(beto);
  const write=(owner:string,expected:number,doc:typeof document,limited=false)=>pg.query<{cloud_revision:number;document:typeof document}>(
   'select cloud_revision,document from public.save_moto_progress($1,$2,$3,$4)',[owner,expected,JSON.stringify(doc),limited]);
  document.revision++;document.data.career.money=500;document.data.career.completedFreights=1;
  const saved=(await write(beto,1,document)).rows[0];assert.equal(Number(saved.cloud_revision),2);
  assert.equal(Number((await write(beto,1,document)).rows[0].cloud_revision),2);
  await assert.rejects(write(ana,1,document),/Conta inválida/);
  const stale=structuredClone(document);stale.revision++;stale.data.career.money+=500;
  await assert.rejects(write(beto,1,stale),/Revisão divergente/);
  await assert.rejects(write(beto,2,stale,true),/Conflito protegido/);
  await assert.rejects(write(beto,2,stale),/Crédito sem atividade/);
  stale.data.career.completedFreights=0;await assert.rejects(write(beto,2,stale),/incompatível/);
  document.revision++;document.data.nickname='Ana';await write(beto,2,document,true);
  await assert.rejects(pg.exec('select * from public.moto_progress_history'),/permission denied/);
  await assert.rejects(write(beto,3,{...document,progressId:crypto.randomUUID(),revision:10}),/incompatível/);
  const row=(await pg.query<{document:typeof document}>('select document from public.moto_progress')).rows[0];
  assert.equal(row.document.data.career.money,500);assert.equal(row.document.data.career.completedFreights,1);
  await pg.exec('set role anon');await assert.rejects(write(beto,3,document),/permission denied/);

  await pg.exec('reset role');
  await pg.exec(await readFile(new URL('../supabase/migrations/003_writer_and_transactions.sql',import.meta.url),'utf8'));
  await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
  const first=crypto.randomUUID(),second=crypto.randomUUID();
  await pg.query('insert into auth.sessions values($1,$3),($2,$3)',[first,second,beto]);
  const login=async(owner:string,device:string)=>{
   await pg.exec('set role authenticated');
   await pg.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
    [owner,JSON.stringify({email:'rider@example.test',session_id:device})]);
  };
  const claim=async(device:string,force=false)=>(await pg.query<{ok:boolean}>('select public.moto_claim_writer($1,$2) ok',[device,force])).rows[0].ok;
  const commit=(device:string,revision:number,op:string,action:object,doc:typeof document,owner=beto)=>
   pg.query<{cloud_revision:number}>('select cloud_revision from public.moto_commit($1,$2,$3,$4,$5,$6,false)',
    [owner,device,revision,op,JSON.stringify(action),JSON.stringify(doc)]);
  await login(beto,first);assert.ok(await claim(first));
  await assert.rejects(write(beto,3,document),/permission denied/);
  await assert.rejects(insert(beto,document),/permission denied/);
  const base=structuredClone(document);
  document.revision++;document.data.career.garage.pop!.color='#223344';document.data.career.money-=53.10;
  const paint=crypto.randomUUID();
  assert.equal(Number((await commit(first,3,paint,{kind:'paint',bike:'pop'},document)).rows[0].cloud_revision),4);
  assert.equal(Number((await commit(first,3,paint,{kind:'paint',bike:'pop'},document)).rows[0].cloud_revision),4);
  await login(beto,second);assert.equal(await claim(second),false);assert.ok(await claim(second,true));
  await login(beto,first);await assert.rejects(commit(first,4,crypto.randomUUID(),{kind:'checkpoint'},base),/escrita/);
  await login(beto,second);
  const invalid=structuredClone(document);invalid.revision++;
  invalid.data.career.money+=500;invalid.data.career.completedFreights=2;
  await assert.rejects(commit(second,4,crypto.randomUUID(),{kind:'freight'},invalid),{code:'23514'});
  await assert.rejects(commit(second,4,crypto.randomUUID(),{kind:'checkpoint'},invalid),{code:'23514'});
  await assert.rejects(commit(second,4,crypto.randomUUID(),{kind:'checkpoint'},base),{code:'23514'});
  await assert.rejects(commit(second,4,crypto.randomUUID(),{kind:'checkpoint'},invalid,ana),{code:'MT401'});
  document.revision++;document.data.nickname='Retomado';
  await commit(second,4,crypto.randomUUID(),{kind:'checkpoint'},document);
  await assert.rejects(commit(second,4,paint,{kind:'paint',bike:'pop'},base),{code:'40001'});
  await pg.exec('reset role');
  await pg.query("update moto_private.writers set expires_at=now()-interval '1 second' where owner_id=$1",[beto]);
  await login(beto,second);await assert.rejects(commit(second,5,crypto.randomUUID(),{kind:'checkpoint'},document),{code:'MT401'});
  assert.ok(await claim(second));
  await assert.rejects(pg.exec('select * from moto_private.receipts'),/permission denied/);
  await pg.exec('reset role');await pg.query('delete from auth.sessions where id=$1',[second]);
  await login(beto,second);await assert.rejects(claim(second,true),{code:'MT403'});
 }finally{await pg.close()}
 const reopened=new PGlite(dir);
 try{
  const row=(await reopened.query<{money:string;revision:number}>(
   "select document#>>'{data,career,money}' as money,cloud_revision as revision from public.moto_progress where owner_id=$1",[beto])).rows[0];
  assert.equal(Number(row.money),446.9);assert.equal(Number(row.revision),5);
 }finally{await reopened.close()}
});
