import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {ProgressSync,type SyncBackend} from '../src/cloud-sync';
import {WriterConflict,RejectedProgress,type Snapshot} from '../src/cloud-progress';
import {profileStore,profileKey,progressKey} from '../src/save-store';
import {buyVehicle,sellVehicle,repairComponent,prices,factory,bikePrices,repairPrice,resaleAssessment,type Career} from '../src/career';
import type {VehicleId} from '../src/vehicles';
import {installPart,buyUsed,usedPrice,type Market} from '../src/adventures';
import type {ProgressSave,ProgressData} from '../src/save-schema';

function storage(){
 const m=new Map<string,string>();
 return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)},removeItem:(k:string)=>{m.delete(k)}};
}

test('offline journal, price checks, receipt replay, device handoff and isolated solo recovery use the deployed RPCs',async t=>{
 const pg=new PGlite();t.after(()=>pg.close());
 const owner=crypto.randomUUID(),deviceA=crypto.randomUUID(),deviceB=crypto.randomUUID();
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid);
  create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims')::jsonb->>'sub')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
  grant usage on schema auth to authenticated;`);
 for(const file of ['001_initial_progress','002_progress_sync','003_writer_and_transactions']){
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }
 // Compare the server catalog with actual in-game invoices, including model-specific workshop pricing.
 for(const bike of Object.keys(bikePrices) as VehicleId[]){
  const g={...factory(),km:825,motor:64.5,pneus:85,forkCondition:76};
  const expected=resaleAssessment({garage:{[bike]:g}} as Career,bike);
  const {rows}=await pg.query<{price:string;services:number[];resale:string}>(
   'select moto_private.price($1) price,moto_private.service_prices($1) services,moto_private.resale($1,$2) resale',[bike,JSON.stringify(g)]);
  assert.equal(Number(rows[0].price),bikePrices[bike],bike);
  assert.equal(Number(rows[0].resale),expected.value,bike);
  assert.deepEqual(rows[0].services,(['motor','freios','pneus','forkCondition'] as const).map(part=>repairPrice(0,bike,part)),bike);
 }
 await pg.query('insert into auth.users values ($1)',[owner]);
 await pg.query('insert into auth.sessions values($1,$3),($2,$3)',[deviceA,deviceB,owner]);
 await pg.exec('set role authenticated');
 const login=(device:string)=>pg.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner,email:'teste@example.test',session_id:device})]);
 type Row={document:ProgressSave;saved_at:Date;cloud_revision:number};
 const snapshot=(r:Row):Snapshot=>({document:r.document,cloudRevision:Number(r.cloud_revision),linkedAt:r.saved_at.toISOString()});
 let loseReply=false;
 const backend=(device:string):SyncBackend=>({
  async read(){await login(device);const r=await pg.query<Row>('select * from public.moto_progress');return r.rows[0]?snapshot(r.rows[0]):null},
  async claim(force=false){
   await login(device);const r=await pg.query<{ok:boolean}>('select public.moto_claim_writer($1,$2) ok',[device,force]);
   if(!r.rows[0].ok)throw new WriterConflict();
  },
  async commit(id,rev,doc,prefs,op,action){
   await login(device);
   try{
    const r=await pg.query<Row>('select * from public.moto_commit($1,$2,$3,$4,$5,$6,$7)',
     [id,device,rev,op,JSON.stringify(action),JSON.stringify(doc),prefs]);
    if(loseReply){loseReply=false;throw Error('Conexão interrompida')}
    return snapshot(r.rows[0]);
   }catch(e){
    const code=(e as {code?:string}).code;
    if(code==='23514')throw new RejectedProgress(action.kind);
    if(code==='MT401')throw new WriterConflict();
    if(code==='40001')return null;
    throw e;
   }
  },
 });
 const a=backend(deviceA),b=backend(deviceB),disk=storage();let online=true;
 const seed=profileStore(storage(),null).read();seed.data.career.money=100000;
 await a.claim!();
 await pg.query('select public.moto_link_progress($1,$2,$3)',[owner,deviceA,JSON.stringify(seed)]);
 const make=(db:SyncBackend,store=disk)=>{
  const sync=new ProgressSync(owner,store,db,()=>online);t.after(()=>sync.stop());return sync;
 };
 let sync=make(a);await sync.sync({boot:true});
 const store=profileStore(disk,owner);
 function edit(fn:(d:ProgressData)=>void){const old=store.read();sync.record(old,store.update(fn))}
 online=false;sync.offline();
 edit(d=>buyVehicle(d.career as Career,'caloi'));
 edit(d=>{d.career.garage.caloi!.km=400;d.career.garage.caloi!.motor=70;d.career.tanks={caloi:1}});
 edit(d=>repairComponent(d.career as Career,'caloi','motor',95));
 edit(d=>installPart(d.career as Career,'caloi','engine','cam'));
 edit(d=>{d.career.garage.caloi!.box=true;d.career.money-=prices.box});
 edit(d=>{d.career.garage.caloi!.tyre='trilha';d.career.money-=prices.tyre});
 edit(d=>{d.career.garage.caloi!.color='#223344';d.career.money-=prices.paint});
 edit(d=>{d.career.tanks!.caloi=2;d.career.money-=7});
 edit(d=>sellVehicle(d.career as Career,'caloi','pop'));
 assert.equal((await a.read(owner))!.document.data.career.money,100000);
 assert.ok(disk.getItem(profileKey('cloud-operations',owner)));
 sync.stop();online=true;
 sync=make(a);loseReply=true;await sync.sync({boot:true});assert.equal(sync.state,'failed');
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const confirmed=(await a.read(owner))!.document,local=store.read();
 assert.ok(Math.abs(confirmed.data.career.money-local.data.career.money)<1e-8);
 assert.deepEqual(confirmed.data.career.owned,local.data.career.owned);
 assert.equal(confirmed.revision,local.revision);
 assert.equal(disk.getItem(profileKey('cloud-operations',owner)),null);
 const market=async()=>(await pg.query<{batch:Market}>('select public.moto_used_market($1) batch',[deviceA])).rows[0].batch;
 const offers=await market();assert.equal(offers.list.length,3);assert.deepEqual(await market(),offers);
 const item=offers.list[0];
 assert.equal(item.price,usedPrice(item.vehicle,item.km,(item.motor+item.freios+item.pneus)/3));
 edit(d=>{d.career.market=offers});edit(d=>buyUsed(d.career as Career,item.id));
 await sync.sync();assert.equal(sync.state,'clean',sync.message);
 assert.equal((await market()).list.length,2);assert.ok(!(await market()).list.some(l=>l.id===item.id));
 const remote=await a.read(owner),second=make(b,storage());
 await second.sync({boot:true});assert.equal(second.state,'occupied');
 await second.takeover();await second.sync({boot:true});assert.deepEqual(second.local,remote!.document);
 edit(d=>{d.nickname='Atrasado'});await sync.sync();assert.equal(sync.state,'displaced');
 assert.deepEqual((await a.read(owner))!.document,remote!.document);
 await sync.takeover();assert.equal(sync.state,'clean');
 const paid=store.read().data.career.money;
 edit(d=>{d.career.completedFreights=1;d.career.money+=500});
 await sync.sync();assert.equal(sync.state,'conflict');
 assert.ok(Math.abs((await a.read(owner))!.document.data.career.money-paid)<1e-8);
 assert.ok(await sync.roomAccess());sync.requestCloudBranch();sync.stop();
 sync=make(a);await sync.sync({boot:true});assert.equal(sync.state,'clean');
 assert.ok(Math.abs(store.read().data.career.money-paid)<1e-8);assert.equal(JSON.parse(sync.recoveryCopy()!).local.data.career.money,paid+500);
 assert.ok(disk.getItem(profileKey(progressKey,owner)));
});
