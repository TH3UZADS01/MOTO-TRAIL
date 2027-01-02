import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lots} from '../src/parking.mjs';
import {PGlite} from '@electric-sql/pglite';
import {ProgressSync,type SyncBackend} from '../src/cloud-sync';
import {WriterConflict,RejectedProgress,type Snapshot} from '../src/cloud-progress';
import {profileStore,profileKey,progressKey} from '../src/save-store';
import {repossess,buyVehicle,sellVehicle,repairComponent,prices,factory,bikePrices,repairPrice,resaleAssessment,type Career} from '../src/career';
import type {VehicleId} from '../src/vehicles';
import {installPart,buyUsed,usedPrice,type Market} from '../src/adventures';
import type {ProgressSave,ProgressData} from '../src/save-schema';
import {awardCub,changeBox,freightPay,type Job} from '../src/career';
import {places} from '../src/map-layout';
import {trips} from '../src/adventures';
import {needs as restNeeds} from '../src/needs';
import {buyHome,sleepSixHours} from '../src/real-estate';
import {chargeTransport,financePurchase,advanceCalendar,transfer,setAutopay,nextAutopay,payLoan,lease,evictTenant,depositRent,insure,today,quote} from '../src/finance';
import {discardItems,normalizeNeeds,supply,transferItems} from '../src/needs';
import {Fuel} from '../src/fuel';
import {passExam,recordPoints} from '../src/license';
import {payFine} from '../src/fines';
import {operationBetween} from '../src/cloud-operations';
import {initial} from '../src/finance';
import {dayMs} from '../src/world-clock';
import {enterMotocross,finishMotocross,recordMotocrossLap,soloRaceResult} from '../src/motocross';

import {stages,sundayAction} from '../src/sunday';

test('sunday validates receipts across devices and rejects repeated payments',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=0;
 const {pg,a,b,owner,deviceA,loseNextReply}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const jump=structuredClone(seed);jump.revision++;jump.data.career.sunday={step:4,paused:false};jump.data.career.money=150;
 await assert.rejects(a.commit(owner,1,jump,false,crypto.randomUUID(),{kind:'sunday'}),RejectedProgress);
 await assert.rejects(pg.query('select * from public.moto_replace_progress($1,$2,1,$3)',[owner,deviceA,JSON.stringify(jump)]),{code:'23514'});
 for(const action of ['start','meet','offer','part','pause','resume','install','papers','register','officer','paint','optional','invite','ready','checkpoint','pause','resume',...stages.slice(10,-1)] as const){
  const old=store.read();
  sync.record(old,store.update(d=>sundayAction(d.career,action,action==='checkpoint'?160:'#123456')));
  if(action==='install'||action==='register'||action==='thanks'){
   loseNextReply();await sync.sync({inspect:true});
  }
  await sync.sync({inspect:true});assert.equal(sync.state,'clean',action+' '+sync.message);
 }
 const snap=(await b.read(owner))!;
 assert.equal(snap.document.data.career.money,400);
 assert.equal(snap.document.data.career.sunday?.step,16);
 assert.equal(snap.document.data.career.sunday?.souvenir,true);
 await a.read(owner);
 jump.revision=snap.document.revision+1;
 await assert.rejects(pg.query('select * from public.moto_replace_progress($1,$2,$3,$4)',[owner,deviceA,snap.cloudRevision,JSON.stringify(jump)]),{code:'23514'});
 const fake=structuredClone(snap.document);fake.revision++;fake.data.career.money+=250;
 await assert.rejects(a.commit(owner,snap.cloudRevision,fake,false,crypto.randomUUID(),{kind:'sunday'}),RejectedProgress);
 await pg.exec('reset role');
 await assert.rejects(pg.exec("update public.moto_progress set document=document #- '{data,career,sunday}'"));
});

function storage(){
 const m=new Map<string,string>();
 return {get length(){return m.size},key:(i:number)=>[...m.keys()][i]??null,getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)},removeItem:(k:string)=>{m.delete(k)}};
}

async function upgradeEconomy(pg:PGlite){
 for(const migration of ['005_life_progress','006_finance','007_overdue_loans','008_economy','009_ktm450','010_ktm450_price','011_home_rentals','012_autopay','013_recurring_rent','014_parking','015_double_rent','016_shared_freight','017_harley']){
  await pg.exec(await readFile(new URL('../supabase/migrations/'+migration+'.sql',import.meta.url),'utf8'));
 }
}

test('008 preserves previously agreed loan payments and rent, then uses the new rate on renewal',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=10000;
 const {pg,owner,a}=await cloudFixture(t,seed);
 async function install(file:string){
  await pg.exec('reset role');
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  await pg.exec('set role authenticated');
 }
 for(const file of ['004_progress_rewards','005_life_progress','006_finance','007_overdue_loans'])await install(file);
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 function edit(fn:(s:Career)=>void){
  const old=store.read();sync.record(old,store.update(d=>fn(d.career as Career)));
 }
 edit(s=>transfer(s,500000));
 edit(s=>{
  s.homes=[1];s.money-=2400;s.finance!.bills[1]=7;
  s.finance!.loans.home1={due:7,left:4,amount:259200};
 });
 edit(s=>{s.finance!.leases[1]=7});
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 await install('008_economy');
 edit(s=>advanceCalendar(s,7*3600));
 edit(s=>payLoan(s,'home1'));
 // Simulate the historical client payouts before migration 015.
 edit(s=>{s.finance!.bank+=18000;delete s.finance!.leases[1]});
 edit(s=>lease(s,1));
 edit(s=>advanceCalendar(s,7*3600));
 edit(s=>{s.finance!.bank+=12000;delete s.finance!.leases[1]});
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const f=(await a.read(owner))!.document.data.career.finance!;
 assert.equal(f.bank,500000-259200+18000+12000);
 assert.deepEqual(f.loans.home1,{due:14,left:3,amount:259200});
});

test('two freight receipts share one ride without transferring mileage to unrelated orders',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.garage.pop={...factory(),box:true,km:0};
 const {pg,owner,a}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
 await upgradeEconomy(pg);
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const parcel=(load:number)=>({vehicle:'pop',id:crypto.randomUUID(),referenceKm:5,load}) as Job;
 const first=parcel(8),next=parcel(2);
 first.queued=[next];
 sync.record(store.read(),store.update(d=>{d.career.garage.pop!.km=5}));
 function deliver(job:Job){
  const before=store.read();
  sync.record(before,store.update(d=>{
   d.career.completedFreights=(d.career.completedFreights??0)+1;
   d.career.money+=Math.round(freightPay(5,job.load,'pop')*1.1);
  }),job);
 }
 deliver(first);deliver(next);
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 assert.equal((await a.read(owner))!.document.data.career.completedFreights,2);
 deliver(parcel(2));
 await sync.sync({inspect:true});assert.equal(sync.state,'conflict');
});

test('calendar and finance survive cloud retries, loans, rent, insurance and old saves',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=50000;
 const {pg,owner,a,loseNextReply}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
 await upgradeEconomy(pg);
 await pg.exec(await readFile(new URL('../supabase/migrations/059_motorcycle_impound.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 function edit(fn:(s:Career)=>void){
  const before=store.read();sync.record(before,store.update(d=>fn(d.career as Career)));
 }
 async function send(){
  await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
  assert.deepEqual((await a.read(owner))!.document.data.career,store.read().data.career);
 }
 edit(s=>advanceCalendar(s,20));
 const tow={key:crypto.randomUUID(),amount:86};
 const wallet=store.read().data.career.money;
 edit(s=>chargeTransport(s,tow));
 await send();
 assert.equal(store.read().data.career.money,wallet-86);
 assert.throws(()=>edit(s=>chargeTransport(s,{key:crypto.randomUUID(),amount:wallet})),/insuficiente/);
 edit(s=>transfer(s,2000000));
 edit(s=>financePurchase(s,'home1',12000,4,x=>buyHome(x,1)));
 edit(s=>financePurchase(s,'twister',bikePrices.twister,8,x=>buyVehicle(x,'twister')));
 edit(s=>setAutopay(s,'home1',true));
 edit(s=>{s.finance!.parking={stored:true,receipt:tow,list:[{home:0,slot:0,id:'pop',...lots[0][0]}]}});
 await send();
 edit(s=>{
  s.finance!.parking={stored:true,list:[{home:1,slot:0,id:'pop',...lots[1][0]}],receipt:{key:crypto.randomUUID(),amount:23}};
  s.money-=23;
 });
 await send();
 edit(s=>lease(s,0));
 await send();
 assert.throws(()=>edit(s=>lease(s,1)),/casa livre/);
 const invalid=structuredClone(store.read().data.career);
 invalid.finance!.leases[1]={due:7,amount:12000};
 const validation=await pg.query<{valid:boolean}>('select public.moto_valid_finance($1) as valid',[JSON.stringify(invalid)]);
 assert.equal(validation.rows[0].valid,false);
 edit(s=>evictTenant(s,0));
 await send();
 edit(s=>lease(s,1));
 edit(s=>insure(s,'pop'));
 edit(s=>{s.garage.pop!.motor=60});
 edit(s=>repairComponent(s,'pop','motor'));
 await send();
 assert.throws(()=>edit(s=>sellVehicle(s,'twister','pop')),/financiamento/);
 assert.throws(()=>edit(s=>sleepSixHours(s,1,true)),/alugada/);
 edit(s=>{restNeeds(s).energy=15;sleepSixHours(s,0,true)});
 edit(s=>advanceCalendar(s,7*3600));
 assert.equal(today(store.read().data.career),7);
 edit(s=>depositRent(s,1));
 assert.equal(nextAutopay(store.read().data.career),'home1');
 edit(s=>payLoan(s,'home1'));
 assert.equal(nextAutopay(store.read().data.career),undefined);
 edit(s=>setAutopay(s,'home1',false));
 for(let i=0;i<3;i++)edit(s=>payLoan(s,'home1'));
 edit(s=>transfer(s,-10000));
 loseNextReply();await sync.sync({inspect:true});assert.equal(sync.state,'failed');
 await send();
 const c=store.read().data.career;
 assert.equal(c.finance!.bank,2000000-12000+24000-4*quote(12000,4).amount-10000);
 assert.ok(!c.finance!.loans.home1);
 edit(s=>advanceCalendar(s,3600));
 edit(s=>payLoan(s,'twister'));
 await send();
 const paid=store.read().data.career;
 const amount=quote(bikePrices.twister,8).amount;
 assert.equal(paid.finance!.bank,c.finance!.bank-amount-Math.round(amount*.02));
 edit(s=>advanceCalendar(s,20*3600));
 edit(s=>depositRent(s,1));
 await send();
 assert.equal(store.read().data.career.finance!.bank,paid.finance!.bank+3*24000);
 assert.deepEqual(store.read().data.career.finance!.leases[1],{amount:12000,due:35});
 edit(s=>evictTenant(s,1));
 await send();
 const before=(await a.read(owner))!;
 assert.equal(today(before.document.data.career),28);
 const early=structuredClone(before.document);early.revision++;
 early.data.career.owned=['pop'];delete early.data.career.garage.twister;delete early.data.career.finance!.loans.twister;
 await assert.rejects(a.commit(owner,before.cloudRevision!,early,false,crypto.randomUUID(),{kind:'repossession'}),RejectedProgress);
 edit(s=>advanceCalendar(s,3600));
 edit(s=>repossess(s));
 loseNextReply();await sync.sync({inspect:true});
 await send();
 const after=store.read().data.career;
 assert.deepEqual(after.owned,before.document.data.career.owned);
 assert.equal(after.money,paid.money);assert.equal(after.finance!.bank,paid.finance!.bank+3*24000);
 assert.ok(after.finance!.loans.twister.impounded);
 assert.deepEqual(after.garage.twister,paid.garage.twister);
 edit(s=>transfer(s,amount*2));
 edit(s=>payLoan(s,'twister'));
 await send();
 assert.ok(store.read().data.career.finance!.loans.twister.impounded);
 edit(s=>payLoan(s,'twister'));
 edit(s=>payLoan(s,'twister'));
 await send();
 assert.ok(!store.read().data.career.finance!.loans.twister.impounded);
 const saved=(await a.read(owner))!,forged=structuredClone(saved.document);
 forged.revision++;forged.data.career.finance!.bank++;
 await assert.rejects(a.commit(owner,saved.cloudRevision!,forged,false,crypto.randomUUID(),{kind:'checkpoint'}),RejectedProgress);
});

async function cloudFixture(t:TestContext,seed:ProgressSave,current=false,fresh031=false){
 const pg=new PGlite();t.after(()=>pg.close());
 const owner=crypto.randomUUID(),deviceA=crypto.randomUUID(),deviceB=crypto.randomUUID();
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid);
  create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims')::jsonb->>'sub')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
  grant usage on schema auth to authenticated;`);
 for(const file of ['001_initial_progress','002_progress_sync','003_writer_and_transactions']){
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }

 if(current){
  for(const name of ['004_progress_rewards','018_conflict_recovery','019_monetra_pix','020_speeding','021_license','022_police']){
   if(name.startsWith('018'))await upgradeEconomy(pg);
   await pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  }
 }else delete seed.data.career.finance; // The 003 schema predates the calendar.
 if(fresh031)await migrate031(pg);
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
  async resolve(id,rev,steps){
   await login(device);
   try{
    const r=await pg.query<Row>('select * from public.moto_resolve_progress($1,$2,$3,$4)',[id,device,rev,JSON.stringify(steps)]);
    if(loseReply){loseReply=false;throw Error('Conexão interrompida')}
    return snapshot(r.rows[0]);
   }catch(e){
    const code=(e as {code?:string}).code;
    if(code==='23514')throw new RejectedProgress('Histórico recusado');
    if(code==='MT401')throw new WriterConflict();
    if(code==='40001')return null;
    throw e;
   }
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
 const a=backend(deviceA),b=backend(deviceB);
 await a.claim!();
 await pg.query('select public.moto_link_progress($1,$2,$3)',[owner,deviceA,JSON.stringify(seed)]);
 return {pg,owner,deviceA,a,b,loseNextReply:()=>{loseReply=true}};
}

test('025: only an already purchased box can be stored and restored for free',async t=>{
 let prev=profileStore(storage(),null).read();
 prev.data.career.money=prices.box;
 const {pg,a,owner}=await cloudFixture(t,prev,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const fake=structuredClone(prev);fake.revision++;
 fake.data.career.garage.pop!.storedBox=true;
 await assert.rejects(a.commit(owner,1,fake,false,crypto.randomUUID(),{kind:'checkpoint'}),RejectedProgress);
 let revision=1;
 for(const step of ['buy','remove','restore'] as const){
  const next=structuredClone(prev);next.revision++;
  const state={...next.data.career,job:null,cooldowns:[]};
  changeBox(state,'pop',step);
  next.data.career.money=state.money;
  const action=operationBetween(prev,next);
  assert.equal(action.kind,step==='buy'?'box':'checkpoint');
  const saved=await a.commit(owner,revision++,next,false,crypto.randomUUID(),action);
  assert.equal(saved?.document.data.career.money,0);
  assert.equal(saved?.document.data.career.garage.pop?.box,step!=='remove');
  assert.equal(saved?.document.data.career.garage.pop?.storedBox,step==='remove'?true:undefined);
  prev=next;
 }
});

test('027: custom kit pays one paint fee and validates each part',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;
 seed.data.career.garage.pop!.color='#ffffff';
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday','027_workshop_kit'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const next=structuredClone(seed);next.revision++;
 const gear=next.data.career.garage.pop!;
 gear.kit={gps:'on',barEnds:'pcx',seat:'#aa1122',screen:'smoke',wheels:'spokes',lamp:'ice'};
 const action=operationBetween(seed,next);
 assert.equal(action.kind,'paint');
 await assert.rejects(a.commit(owner,1,next,false,crypto.randomUUID(),action),RejectedProgress);
 next.data.career.money-=prices.paint;
 gear.finish='perolizado';
 const saved=await a.commit(owner,1,next,false,crypto.randomUUID(),action);
 assert.deepEqual(saved?.document.data.career.garage.pop?.kit,gear.kit);
 const reordered=structuredClone(next);
 reordered.data.career.garage.pop!.kit=Object.fromEntries(Object.entries(gear.kit).reverse());
 assert.notEqual(operationBetween(next,reordered).kind,'paint');
 const original=structuredClone(next);original.revision++;
 original.data.career.money-=prices.paint;
 delete original.data.career.garage.pop!.kit;
 original.data.career.garage.pop!.finish='cromado';
 const restored=await a.commit(owner,2,original,false,crypto.randomUUID(),operationBetween(next,original));
 assert.equal(restored?.cloudRevision,3);
 assert.equal(restored?.document.data.career.garage.pop?.kit,undefined);
});

test('043: cloud charges only changed parts and rejects the old flat rate',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=3000;
 delete seed.data.career.garage.pop!.color;
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday','027_workshop_kit','042_workshop_mirror_choices','043_workshop_prices'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const next=structuredClone(seed);next.revision++;
 next.data.career.garage.pop!.kit={gps:'on',screen:'smoke'};
 next.data.career.garage.pop!.mirrors='tiger800';
 const action=operationBetween(seed,next);
 assert.equal(action.kind,'paint');
 next.data.career.money-=prices.paint;
 await assert.rejects(a.commit(owner,1,next,false,crypto.randomUUID(),action),RejectedProgress);
 next.data.career.money=3000-350-155-210;
 const first=await a.commit(owner,1,next,false,crypto.randomUUID(),action);
 assert.equal(first?.document.data.career.money,2285);
 const repaint=structuredClone(next);repaint.revision++;
 repaint.data.career.garage.pop!.color='#223344';
 repaint.data.career.garage.pop!.kit={gps:'on'};
 repaint.data.career.money-=53.10+15;
 const last=await a.commit(owner,2,repaint,false,crypto.randomUUID(),operationBetween(next,repaint));
 assert.equal(last?.document.data.career.money,2216.90);
});

test('043: legacy mirror removal is repriced once through recovery even after a lost reply',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;
 seed.data.career.garage.pop!.color='#ffffff';
 const {pg,a,owner,loseNextReply}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday','027_workshop_kit','042_workshop_mirror_choices','043_workshop_prices'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 a.replace=async()=>{throw Error('Must validate each receipt')};
 const disk=storage(),store=profileStore(disk,owner);
 const open=()=>{const s=new ProgressSync(owner,disk,a,()=>true);t.after(()=>s.stop());return s};
 const sync=open();await sync.sync({boot:true});
 const head=(await a.read(owner))!;
 const before=store.read();
 const removal=store.update(d=>{
  d.career.garage.pop!.mirrors='none';
  d.career.money-=53.10;
 });
 sync.record(before,removal);
 const local=store.update(d=>{d.career.garage.pop!.km=1});
 sync.record(removal,local);
 await sync.sync();
 assert.equal(sync.state,'conflict');
 assert.equal(sync.pendingMirrorRefund,38.10);
 loseNextReply();
 await assert.rejects(sync.resolve('local',local,head),/Conexão interrompida/);
 assert.equal(store.read().data.career.money,946.90);
 sync.stop();
 const resumed=open();await resumed.sync({boot:true});
 assert.equal(resumed.state,'clean',resumed.message);
 assert.equal(resumed.pendingMirrorRefund,0);
 const restored=store.read();
 assert.equal(restored.data.career.money,985);
 assert.equal(restored.data.career.garage.pop!.mirrors,'none');
 assert.equal(restored.data.career.garage.pop!.km,1);
 assert.deepEqual((await a.read(owner))!.document,restored);
});

test('042: cloud workshop accepts donor pairs, removal and factory restoration',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=10000;
 seed.data.career.garage.pop!.color='#ffffff';
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday','027_workshop_kit','042_workshop_mirror_choices'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let current=seed,revision=1;
 for(const choice of ['tiger800','xt660r','none',undefined] as const){
  const next=structuredClone(current);next.revision++;
  next.data.career.money-=prices.paint;
  if(choice)next.data.career.garage.pop!.mirrors=choice;
  else delete next.data.career.garage.pop!.mirrors;
  const saved=await a.commit(owner,revision++,next,false,crypto.randomUUID(),operationBetween(current,next));
  assert.equal(saved?.document.data.career.garage.pop?.mirrors,choice);
  current=next;
 }
});

test('024: the workshop charges one visual service for a GS mirror swap or removal',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;
 seed.data.career.garage.pop!.color='#ffffff';
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 for(const file of ['023_replace_progress','024_workshop_mirrors'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const next=structuredClone(seed);next.revision++;
 next.data.career.garage.pop!.mirrors='r1200gs';
 const action=operationBetween(seed,next);
 assert.equal(action.kind,'paint');
 await assert.rejects(a.commit(owner,1,next,false,crypto.randomUUID(),action),RejectedProgress);
 next.data.career.money-=prices.paint;
 const saved=await a.commit(owner,1,next,false,crypto.randomUUID(),action);
 assert.equal(saved?.document.data.career.garage.pop?.mirrors,'r1200gs');
 const original=structuredClone(next);original.revision++;
 original.data.career.money-=prices.paint;
 delete original.data.career.garage.pop!.mirrors;
 const restored=await a.commit(owner,2,original,false,crypto.randomUUID(),operationBetween(next,original));
 assert.equal(restored?.document.data.career.garage.pop?.mirrors,undefined);
 assert.equal(restored?.cloudRevision,3);
});

test('023: complete replacement ignores an incomplete queue, pins the head and survives a lost reply',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1200;
 const {pg,a,owner,deviceA}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/023_replace_progress.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let lose=false;
 a.replace=async(id,expected,doc)=>{
  const r=await pg.query<{document:ProgressSave;cloud_revision:number;saved_at:Date}>(
   'select * from public.moto_replace_progress($1,$2,$3,$4)',[id,deviceA,expected,JSON.stringify(doc)]);
  if(lose)throw Error('Conexão perdida');
  const row=r.rows[0];
  return {document:row.document,cloudRevision:Number(row.cloud_revision),linkedAt:row.saved_at.toISOString()};
 };
 const disk=storage(),store=profileStore(disk,owner);
 const open=()=>{const s=new ProgressSync(owner,disk,a,()=>true);t.after(()=>s.stop());return s};
 const sync=open();await sync.sync({boot:true});
 const head=(await a.read(owner))!;
 const local=store.update(d=>{d.career.money=2310;d.nickname='Novo';d.career.completedFreights=3});
 disk.setItem(profileKey('cloud-offline-economy',owner),'overflow');
 const code=(code:string)=>(e:unknown)=>(e as {code:string}).code===code;
 await assert.rejects(a.replace(owner,0,local),code('40001'));
 await assert.rejects(a.replace(owner,1,{...local,progressId:crypto.randomUUID()}),code('23514'));
 await assert.rejects(a.replace(owner,1,seed),code('23514'));
 const invalid=structuredClone(local);invalid.data.career.money=-1;
 await assert.rejects(a.replace(owner,1,invalid),code('23514'));
 assert.deepEqual(await a.read(owner),head);
 lose=true;
 await assert.rejects(sync.resolve('local',local,head),/Conexão perdida/);
 assert.ok(sync.recoveryCopy());
 sync.stop();lose=false;
 const resumed=open();await resumed.sync({boot:true});
 assert.equal(resumed.state,'clean',resumed.message);
 assert.deepEqual(store.read(),local);
 assert.equal((await a.read(owner))!.cloudRevision,2);
 assert.equal(disk.getItem(profileKey('cloud-offline-economy',owner)),null);
 await assert.rejects(a.replace(owner,1,local),code('40001'));
 const next=store.update(d=>{d.nickname='Depois'});
 resumed.record(local,next);await resumed.sync();
 assert.equal(resumed.state,'clean',resumed.message);
 assert.deepEqual((await a.read(owner))!.document,next);
 await pg.exec('reset role');
 assert.equal((await pg.query('select * from moto_private.deliveries')).rows.length,0);
 assert.deepEqual((await pg.query('select document from public.moto_progress_history where cloud_revision=1')).rows[0],{document:seed});
});

test('022: replay keeps pre-upgrade radar tickets without reviving an obsolete suspension',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.finance!.driver={issued:0,points:31,until:0};
 const {owner,a}=await cloudFixture(t,seed,true);
 const disk=storage(),store=profileStore(disk,owner);
 const open=()=>{const s=new ProgressSync(owner,disk,a,()=>true);t.after(()=>s.stop());return s};
 const sync=open();await sync.sync({boot:true});
 const edit=(fn:(d:ProgressData)=>void)=>{const old=store.read();sync.record(old,store.update(fn))};
 for(const points of [38,43]){
  edit(d=>{
   const f=d.career.finance!;
   (f.tickets??=[]).unshift({time:f.time,bike:'pop',road:'Centro',limit:40,speed:points===38?80:60,mobile:false});
   f.driver={issued:0,points,until:points>=40?Math.floor(f.time/3600000)+7:0};
  });
  edit(d=>{d.career.finance!.time+=1000});
 }
 const pending=store.read();
 await sync.sync();
 assert.equal(sync.state,'conflict');
 assert.equal(await sync.resolve('local',pending,(await a.read(owner))!),true,sync.message);
 assert.deepEqual(store.read(),pending);
 sync.stop();
 const resumed=open();await resumed.sync({boot:true});
 assert.equal(resumed.state,'clean',resumed.message);
 const result=store.read().data.career;
 assert.deepEqual(result.finance?.tickets,pending.data.career.finance?.tickets);
 assert.deepEqual(result.finance?.driver,seed.data.career.finance!.driver);
 assert.equal(result.money,seed.data.career.money);
 const old=store.read();
 const next=store.update(d=>{
  const f=d.career.finance!;
  f.time+=1000;
  f.tickets=f.tickets!.map(ticket=>Object.fromEntries(Object.entries(ticket).reverse()) as typeof ticket);
  f.driver={until:0,points:31,issued:0};
 });
 assert.equal(operationBetween(old,next).kind,'checkpoint');
 resumed.record(old,next);
 await resumed.sync();
 assert.equal(resumed.state,'clean',resumed.message);
 assert.equal((await a.read(owner))?.document.revision,next.revision);
});

test('022: existing riders must qualify once and keep fines and money on migration',async t=>{
 const seed=profileStore(storage(),null).read(),f=seed.data.career.finance!;
 f.driver={issued:0,points:8,until:0};seed.data.career.money=900;
 f.tickets=[{time:f.time-1,bike:'pop',road:'Centro',speed:60,limit:40,mobile:true}];
 const {owner,a}=await cloudFixture(t,seed,true);
 const next=structuredClone(seed);next.revision++;
 passExam(next.data.career as Career,'Primeira habilitação');
 const approved=await a.commit(owner,1,next,false,crypto.randomUUID(),operationBetween(seed,next));
 assert.equal(approved?.document.data.career.money,100);
 assert.deepEqual(approved?.document.data.career.finance?.tickets,f.tickets);
 assert.equal(approved?.document.data.career.finance?.driver?.passed,true);
 const ticket=structuredClone(next);ticket.revision++;
 const off={time:f.time,bike:'pop' as const,road:'Centro',speed:15,limit:40,mobile:false,violation:'outside' as const};
 ticket.data.career.finance!.tickets!.unshift(off);recordPoints(ticket.data.career,off);
 const saved=await a.commit(owner,2,ticket,false,crypto.randomUUID(),operationBetween(next,ticket));
 assert.equal(saved?.document.data.career.finance?.driver?.points,4);
});

test('060: used batch, payment, workshop repairs and profitable resale agree with the server',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=90000;
 const {pg,a,owner,deviceA}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate060(pg);
 await pg.exec('set role authenticated');
 const market=async()=>(await pg.query<{m:Market}>('select public.moto_used_market($1) m',[deviceA])).rows[0].m;
 const offers=await market();
 assert.equal(offers.list.length,5);
 assert.deepEqual(await market(),offers);
 for(const l of offers.list)assert.equal(l.price,askingPrice(l.vehicle,l));
 const item=offers.list[0],q=restorationQuote(item);
 assert.ok(q.profit>0);
 let head=seed,rev=1;
 async function change(edit:(s:Career)=>void){
  const next=structuredClone(head);next.revision++;edit(next.data.career as Career);
  const result=await a.commit(owner,rev,next,false,crypto.randomUUID(),operationBetween(head,next));
  assert.ok(result);head=next;rev++;
 }
 await change(s=>{s.market=offers});
 await assert.rejects(change(s=>{buyLocalUsed(s,item.id);s.money+=100}),RejectedProgress);
 await change(s=>buyLocalUsed(s,item.id));
 assert.ok(!(await market()).list.some(l=>l.id===item.id));
 for(const part of usedParts)await change(s=>repairComponent(s,item.vehicle,part));
 await change(s=>sellVehicle(s,item.vehicle,'pop',q.resale));
 const saved=(await a.read(owner))!.document.data.career;
 assert.equal(Math.round((saved.money-seed.data.career.money)*100),Math.round(q.profit*100));
 assert.ok(!saved.garage[item.vehicle]);
});

test('058: competition fines and 059: checkpoint impound and release with the full cloud schema',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.finance!.driver={issued:0,points:0,until:0,passed:true};
 seed.data.career.finance!.bank=100000;
 seed.data.career.finance!.loans.pop={amount:10000,left:3,due:7};
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate050(pg);
 for(const file of ['053_backpack_capacity','054_home_lockers','055_saveiro','056_idle_battery','057_carrier_commission','058_competition_bikes','059_motorcycle_impound'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let head=seed,rev=1;
 async function change(edit:(s:Career)=>void){
  const next=structuredClone(head);next.revision++;edit(next.data.career as Career);
  const result=await a.commit(owner,rev,next,false,crypto.randomUUID(),operationBetween(head,next));
  assert.deepEqual(result?.document.data.career,next.data.career);
  head=next;rev++;
 }
 const fine=(bike:VehicleId,mobile=true,violation:'competition'|'wheelie'='competition')=>(s:Career)=>{
  const f=s.finance!,ticket={time:f.time+rev,road:'São Bento',limit:60,speed:18,bike,mobile,violation};
  (f.tickets??=[]).unshift(ticket);recordPoints(s,ticket);
 };
 await assert.rejects(change(fine('pop')),RejectedProgress);
 await assert.rejects(change(fine('saveiro')),RejectedProgress);
 await assert.rejects(change(fine('ktm450',false)),RejectedProgress);
 await assert.rejects(change(fine('ktm450',true,'wheelie')),RejectedProgress);
 for(const id of ['crf450r','ktm450','yz450f'] as const)await change(fine(id));
 assert.equal(head.data.career.finance!.driver!.points,21);
 const time=head.data.career.finance!.tickets![0].time;
 await change(s=>payFine(s,time,28000));
 assert.equal(head.data.career.finance!.bank,72000);
 await change(s=>advanceCalendar(s,8*3600));
 await change(s=>repossess(s,'pop','pop'));
 assert.equal(head.data.career.finance!.loans.pop.impounded,true);
 await assert.rejects(change(s=>{delete s.finance!.loans.pop.impounded}),RejectedProgress);
 await change(s=>payLoan(s,'pop'));
 assert.equal(head.data.career.finance!.bank,61800);
 assert.ok(!head.data.career.finance!.loans.pop.impounded);
});

test('022: patrol fines, points, suspension checks and exact Monetra payments',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.finance!.driver={issued:0,points:32,until:0,passed:true};
 seed.data.career.finance!.bank=300000;
 const {a,owner}=await cloudFixture(t,seed,true);
 let head=seed,rev=1;
 async function change(edit:(s:Career)=>void){
  const next=structuredClone(head);next.revision++;edit(next.data.career as Career);
  const result=await a.commit(owner,rev,next,false,crypto.randomUUID(),operationBetween(head,next));
  assert.deepEqual(result?.document.data.career,next.data.career);
  head=next;rev++;
 }
 const fine=(violation:import('../src/fines').Violation)=>(s:Career)=>{
  const f=s.finance!,ticket={time:f.time+rev,road:'São Bento',limit:40,speed:18,bike:'pop' as const,mobile:true,violation};
  (f.tickets??=[]).unshift(ticket);recordPoints(s,ticket);
 };
 await assert.rejects(change(fine('suspended')),RejectedProgress);
 await change(fine('wheelie'));
 assert.equal(head.data.career.finance!.driver!.points,39);
 await change(fine('escape'));
 assert.equal(head.data.career.finance!.driver!.points,49);
 await change(fine('suspended'));
 const time=head.data.career.finance!.tickets![0].time;
 await assert.rejects(change(s=>{s.finance!.tickets![0].paid=160000}),RejectedProgress);
 await change(s=>payFine(s,time,160000));
 assert.equal(head.data.career.finance!.bank,140000);
});

test('021: tuition, points and retraining are checked against the previous revision',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=1000;
 const {a,owner}=await cloudFixture(t,seed,true);
 let head=seed,rev=1;
 async function change(edit:(s:Career)=>void){
  const next=structuredClone(head);next.revision++;edit(next.data.career as Career);
  const result=await a.commit(owner,rev,next,false,crypto.randomUUID(),operationBetween(head,next));
  assert.deepEqual(result?.document.data.career,next.data.career);
  head=next;rev++;
 }
 await change(s=>passExam(s,'Primeira habilitação'));
 assert.equal(head.data.career.money,200);
 for(let i=0;i<6;i++)await change(s=>{
  const f=s.finance!,ticket={time:f.time+i,road:'São Bento',limit:40,speed:90,bike:'pop' as const,mobile:false};
  (f.tickets??=[]).unshift(ticket);recordPoints(s,ticket);
 });
 assert.equal(head.data.career.finance!.driver!.until,7);
 await assert.rejects(change(s=>{delete s.finance!.driver}),RejectedProgress);
 await change(s=>passExam(s,'Reciclagem'));
 assert.equal(head.data.career.finance!.driver!.points,0);
 assert.equal(head.data.career.money,200);
});

test('020: a radar fine survives replay and only clears against the exact Monetra debit',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=10000;
 const {pg,owner,a}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 for(const file of ['004_progress_rewards','018_conflict_recovery','019_monetra_pix','020_speeding']){
  if(file.startsWith('018'))await upgradeEconomy(pg);
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }
 await pg.exec('set role authenticated');
 const start=structuredClone(seed);
 transfer(start.data.career as Career,50000);start.revision++;
 await a.commit(owner,1,start,false,crypto.randomUUID(),operationBetween(seed,start));
 const issued=structuredClone(start),f=issued.data.career.finance!;
 f.tickets=[{time:f.time,road:'Av. São Bento',bike:'pop',mobile:false,speed:62,limit:40}];
 issued.revision++;
 await a.commit(owner,2,issued,false,crypto.randomUUID(),operationBetween(start,issued));
 const erased=structuredClone(start);erased.revision=issued.revision+1;
 await assert.rejects(a.commit(owner,3,erased,false,crypto.randomUUID(),{kind:'checkpoint'}),RejectedProgress);
 const paid=structuredClone(issued);paid.revision++;
 payFine(paid.data.career as Career,f.time,16000);
 const action=operationBetween(issued,paid);
 const forged=structuredClone(paid);forged.data.career.finance!.bank++;
 await assert.rejects(a.commit(owner,3,forged,false,crypto.randomUUID(),action),RejectedProgress);
 const result=await a.commit(owner,3,paid,false,crypto.randomUUID(),action);
 assert.equal(result?.document.data.career.finance?.bank,34000);
 const duplicate=structuredClone(paid);duplicate.revision++;
 await assert.rejects(a.commit(owner,4,duplicate,false,crypto.randomUUID(),action),RejectedProgress);
});

test('019: Monetra settles once between separate accounts and preserves offline progress',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=10000;
 const {pg,owner,deviceA,a}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 for(const file of ['004_progress_rewards','018_conflict_recovery','019_monetra_pix']){
  if(file.startsWith('018'))await upgradeEconomy(pg);
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }
 seed.data.career.finance=initial(seed.data.career);seed.data.career.finance.bank=50000;
 seed.data.career.money-=500;seed.revision++;
 await a.commit(owner,1,seed,false,crypto.randomUUID(),{kind:'transfer'});
 await pg.exec('reset role');
 const friend=crypto.randomUUID(),other=crypto.randomUUID();
 await pg.query('insert into auth.users values ($1)',[friend]);
 await pg.query('insert into auth.sessions values ($1,$2)',[other,friend]);
 const login=async(id:string,device:string)=>{
  await pg.exec('set role authenticated');
  await pg.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,email:'pix@example.test',session_id:device})]);
  await pg.query('select public.moto_claim_writer($1,true)',[device]);
 };
 const pix=async(device:string,rev:number,mode='open',key='',cents=0,id=crypto.randomUUID())=>{
  const r=await pg.query<{p:{key:string;limit:number;delta:number;document:ProgressSave;history:unknown[]}}>(
   'select public.moto_pix($1,$2,$3,$4,$5,$6) p',[device,rev,id,mode,key,cents]);
  return r.rows[0].p;
 };
 await login(friend,other);
 await pg.query('select public.moto_link_progress($1,$2,$3)',[friend,other,JSON.stringify({...seed,progressId:crypto.randomUUID()})]);
 const {key}=await pix(other,1);
 await login(owner,deviceA);
 const sender=await pix(deviceA,2);
 assert.notEqual(sender.key,key);
 await assert.rejects(pix(deviceA,2,'send',key,100)); // imported balance
 await pg.exec('reset role');
 await pg.query('insert into moto_private.deliveries values($1,$2)',[owner,crypto.randomUUID()]);
 await login(owner,deviceA);
 await assert.rejects(pix(deviceA,2,'send',sender.key,100));
 await assert.rejects(pix(deviceA,2,'send',key,-20));
 await assert.rejects(pix(deviceA,2,'send',key,17501));
 assert.equal((await pix(deviceA,2,'lookup',key,1234)).delta,0);
 const op=crypto.randomUUID();
 const sent=await pix(deviceA,2,'send',key,1234,op);
 assert.equal(sent.document.data.career.finance!.bank,48766);
 await assert.rejects(pix(deviceA,2,'send',key,1234));
 await assert.rejects(pix(deviceA,3,'send',key,1234,op));
 await login(friend,other);
 const received=await pix(other,1);
 assert.equal(received.delta,1234);assert.equal(received.limit,1234);
 assert.equal(received.document.data.career.finance!.bank,51234);
 assert.equal((await pix(other,2)).delta,0);
 assert.equal((await pix(other,2)).history.length,1);
 await assert.rejects(pg.query('select * from moto_private.pix_payments'));
});

test('018: an older offline ride cannot roll back mileage, time, wear or spent fuel on a different device',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=50000;
 const {pg,owner,a,b}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 const migrate=async(name:string)=>pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await migrate('004_progress_rewards');
 await upgradeEconomy(pg);
 await migrate('018_conflict_recovery');
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const open=()=>{const s=new ProgressSync(owner,disk,a,()=>true);t.after(()=>s.stop());return s};
 const sync=open();await sync.sync({boot:true});
 const edit=(fn:(d:ProgressData)=>void)=>{const old=store.read();sync.record(old,store.update(fn))};
 edit(d=>{
  d.career.tanks={pop:2};d.career.finance=initial(d.career);
  Object.assign(d.career.garage.pop!,{km:1,motor:98});
 });
 edit(d=>buyVehicle(d.career as Career,'caloi'));
 edit(d=>{d.nickname='Depois da compra'});
 const pending=store.read();
 await b.claim!(true);
 const remote=structuredClone(seed);remote.revision+=2;
 remote.data.career.finance=initial(remote.data.career);
 remote.data.career.finance.time+=10000;
 remote.data.career.tanks={pop:1.5};
 Object.assign(remote.data.career.garage.pop!,{km:2,motor:93,forkCondition:96});
 const latest=await b.commit(owner,1,remote,false,crypto.randomUUID(),{kind:'checkpoint'});
 await sync.takeover();
 assert.equal(sync.state,'conflict');
 assert.equal(await sync.resolve('local',pending,latest!),true);
 assert.deepEqual(store.read(),pending);
 sync.stop();
 const resumed=open();await resumed.sync({boot:true});
 assert.equal(resumed.state,'clean',resumed.message);
 const result=store.read().data.career;
 assert.deepEqual(result.garage.pop,remote.data.career.garage.pop);
 assert.equal(result.finance!.time,remote.data.career.finance.time);
 assert.equal(result.tanks!.pop,1.5);
 assert.deepEqual(result.owned,['pop','caloi']);
 assert.equal(result.money,pending.data.career.money);
 assert.ok(resumed.backups().some(copy=>copy.document.data.career.tanks?.pop===2));
});

test('018: writer handoff, atomic offline replay, backup restore and lost confirmation',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=50000;
 const {pg,owner,a,b,loseNextReply}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
 await upgradeEconomy(pg);
 await pg.exec(await readFile(new URL('../supabase/migrations/018_conflict_recovery.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 let online=true;
 const open=()=>{const s=new ProgressSync(owner,disk,a,()=>online);t.after(()=>s.stop());return s};
 let sync=open();
 const edit=(fn:(d:ProgressData)=>void)=>{const old=store.read();sync.record(old,store.update(fn))};
 await sync.sync({boot:true});
 const first=sync.remote!;
 online=false;sync.offline();
 edit(d=>buyVehicle(d.career as Career,'caloi'));
 edit(d=>{d.nickname='Piloto A'});
 const local=store.read(),raw=sync.exportBranch();
 await assert.rejects(sync.resolve('local',local,first));
 await b.claim!(true);
 const other={...seed,revision:seed.revision+1,data:{...seed.data,nickname:'Piloto B'}};
 const changed=await b.commit(owner,1,other,true,crypto.randomUUID(),{kind:'checkpoint'});
 online=true;
 await sync.sync({inspect:true});assert.equal(sync.state,'displaced');
 await sync.takeover();assert.equal(sync.state,'conflict');
 assert.ok(await sync.roomAccess());
 await assert.rejects(sync.resolve('local',local,first),RejectedProgress);
 assert.equal(await a.resolve!(owner,1,[]),null);
 await assert.rejects(b.resolve!(owner,2,[]),WriterConflict);
 const ops=JSON.parse(raw).ops;
 const forged={...local,revision:local.revision+5,data:{...local.data,career:{...local.data.career,money:900000}}};
 const firstStep={...ops[0],document:{...ops[0].document,revision:other.revision+1}};
 await assert.rejects(a.resolve!(owner,2,[firstStep,{id:crypto.randomUUID(),action:{kind:'checkpoint'},document:forged}]),RejectedProgress);
 const invalidEdits:((data:ProgressData)=>void)[]=[
  d=>{d.career.owned.push('pop')},
  d=>{d.career.needs=normalizeNeeds({});d.career.needs.bag.water++},
  d=>{d.career.completedFreights=1;d.career.money+=500},
  d=>{d.career.completedTrips=['vila'];d.career.money+=trips[0].pay},
 ];
 for(const tamper of invalidEdits){
  const document=structuredClone(other);document.revision++;tamper(document.data);
  await assert.rejects(a.resolve!(owner,2,[{id:crypto.randomUUID(),origin:2,action:{kind:'checkpoint'},document}]),RejectedProgress,String(tamper));
 }
 assert.deepEqual(await a.read(owner),changed);
 assert.equal(await sync.resolve('cloud',local,changed!),true);
 sync.stop();sync=open();await sync.sync({boot:true});
 assert.equal(sync.state,'clean');assert.deepEqual(store.read(),other);
 const archived=sync.backups().find(c=>c.document.data.nickname==='Piloto A')!;
 assert.ok(archived);
 loseNextReply();
 await assert.rejects(sync.resolve('backup',store.read(),sync.remote!,archived),/interrompida/);
 sync.stop();sync=open();await sync.sync({boot:true});
 assert.equal(sync.state,'clean',sync.message);
 assert.deepEqual(store.read().data.career.owned,['pop','caloi']);
 assert.equal(store.read().data.career.money,local.data.career.money);
 assert.equal(store.read().data.nickname,'Piloto A');
 const accepted=sync.remote!;
 await assert.rejects(a.resolve!(owner,accepted.cloudRevision!,[firstStep]),RejectedProgress);
 assert.deepEqual(await a.read(owner),accepted);
 edit(d=>{d.clothingDirt=.2});await sync.sync();
 assert.equal(sync.state,'clean',sync.message);
 assert.equal((await a.read(owner))!.cloudRevision,accepted.cloudRevision!+1);
 assert.equal(await sync.roomAccess(),'');
 const prior=sync.remote!;
 await b.claim!(true);
 const next=structuredClone(prior.document);
 next.revision++;next.data.nickname='Outro dispositivo';
 const latest=await b.commit(owner,prior.cloudRevision!,next,true,crypto.randomUUID(),{kind:'checkpoint'});
 edit(d=>{d.nickname='Solo'});
 const displayed=store.read();
 await sync.takeover();assert.equal(sync.state,'conflict');
 edit(d=>{d.clothingDirt=.4});
 await assert.rejects(sync.resolve('local',displayed,latest!),RejectedProgress);
 const current=store.read();
 const write=disk.setItem;
 disk.setItem=(key,value)=>{
  if(key.includes('cloud-before-restore:'))throw Error('quota');
  write(key,value);
 };
 await assert.rejects(sync.resolve('local',current,latest!),/quota/);
 disk.setItem=write;
 assert.deepEqual(await a.read(owner),latest);
 assert.deepEqual(store.read(),current);
 assert.equal(await sync.resolve('local',current,latest!),false);
 assert.equal(sync.state,'clean');
 assert.deepEqual((await a.read(owner))!.document,current);
 await sync.sync({inspect:true});
 assert.equal(sync.remote!.cloudRevision,latest!.cloudRevision!+1);
 sync.importBackup(JSON.stringify(other));
 assert.ok(sync.backups().some(copy=>copy.document.data.nickname==='Piloto B'));
 assert.throws(()=>sync.importBackup(JSON.stringify({...other,progressId:crypto.randomUUID()})));
 assert.deepEqual(store.read(),current);
});


import {maintenanceFor} from '../src/maintenance';
import {oilPrices,oilQuote} from '../src/oil-services';
import {plugPrice,plugQuote} from '../src/plug-services';
import {batteryPrice,batteryQuote} from '../src/battery-services';
import {usedOil,consumeOil} from '../src/oil';
import {usedBattery} from '../src/battery';
import {usedPlug,wearPlug} from '../src/plug';
import {askingPrice,buyLocalUsed,restorationQuote,usedParts} from '../src/adventures';
import {validateCareer} from '../src/save-schema';
import {reconcileRide} from '../src/cloud-sync';

import {CloudAccount} from '../src/cloud-account';

test('031: old backend is never sent a maintenance document, fork preserves a newer service',async()=>{
 const seed=profileStore(storage(),null).read();
 const incoming=structuredClone(seed);
 incoming.data.career.garage.pop={...factory(),maintenance:maintenanceFor('pop')};
 incoming.data.career.garage.pop.maintenance!.history.push({kind:'plugReplace',km:0,day:0});
 const db=new CloudAccount({rpc:async(name:string)=>{
  assert.equal(name,'moto_maintenance_version');return {error:{code:'PGRST202'}};
 }} as never);
 await assert.rejects(db.commit('owner',1,incoming,false,crypto.randomUUID(),{kind:'checkpoint'}),/031/);
 seed.data.career.garage.pop=factory();
 const local=structuredClone(seed);
 local.data.soloPosition={id:'pop',bx:1,bz:2,x:3,z:4,bh:0,walking:false,side:1};
 const merged=reconcileRide(incoming,local,{kind:'checkpoint'},seed);
 assert.deepEqual(merged.career.garage.pop?.maintenance,incoming.data.career.garage.pop.maintenance);
 assert.deepEqual(merged.soloPosition,local.data.soloPosition);
 local.data.career.partsStock={pop:{plug:1}};
 assert.throws(()=>reconcileRide(incoming,local,{kind:'checkpoint'},seed),RejectedProgress);
});

test('056: legacy idle charge spends real time and cannot fund other changes',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.garage.pop={...factory(),km:0,maintenance:{...maintenanceFor('pop'),batteryCharge:60}};
 seed.data.career.tanks={...seed.data.career.tanks,pop:2};
 const {pg,a,owner}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const file of ['032_multiplayer_assistance','056_idle_battery'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 const doc=structuredClone(seed);
 doc.revision++;
 doc.updatedAt=new Date(Date.parse(seed.updatedAt)+10000).toISOString();
 const battery=doc.data.career.garage.pop!.maintenance!;
 battery.batteryCharge+=.2;
 const commit=()=>a.commit(owner,1,doc,false,crypto.randomUUID(),{kind:'checkpoint'});
 await pg.query('insert into moto_private.ride_time values($1,now(),10,0)',[owner]);
 await pg.exec('set role authenticated');
 doc.data.career.tanks!.pop=1.996;
 await assert.rejects(commit(),RejectedProgress);
 await pg.exec('reset role; update moto_private.ride_time set remaining=60,last_at=now(); set role authenticated');
 doc.data.career.tanks!.pop=2;
 await assert.rejects(commit(),RejectedProgress);
 doc.data.career.tanks!.pop=1.996;
 battery.batteryCharge=61;
 await assert.rejects(commit(),RejectedProgress);
 battery.batteryCharge=60.2;
 battery.oilKm=1;
 await assert.rejects(commit(),RejectedProgress);
 battery.oilKm=0;
 const saved=await commit();
 assert.equal(saved?.document.data.career.garage.pop?.maintenance?.batteryCharge,60.2);
 await pg.exec('reset role');
 const time=await pg.query<{remaining:string}>('select remaining from moto_private.ride_time where owner_id=$1',[owner]);
 assert.ok(Math.abs(Number(time.rows[0].remaining)-36)<3);
});

test('031: ride_time denies direct access even with accidental grants, but accepts RPC checkpoints',async t=>{
 const seed=profileStore(storage(),null).read();
 const {pg,owner,a}=await cloudFixture(t,seed,true,true);
 const doc={...seed,revision:seed.revision+1};
 const saved=await a.commit(owner,1,doc,false,crypto.randomUUID(),{kind:'checkpoint'});
 assert.equal(saved?.cloudRevision,2);
 await pg.exec('reset role');
 const table='moto_private.ride_time';
 const flags=await pg.query(`select relrowsecurity from pg_class where oid='${table}'::regclass`);
 assert.deepEqual(flags.rows,[{relrowsecurity:true}]);
 const clock=()=>pg.query(`select * from ${table} where owner_id=$1`,[owner]);
 const before=await clock();
 assert.equal(before.rows.length,1);
 for(const role of ['anon','authenticated']){
  await pg.exec('set role '+role);
  await assert.rejects(clock(),{code:'42501'});
  await assert.rejects(pg.query(`update ${table} set remaining=999`),{code:'42501'});
  await pg.exec('reset role');
 }
 // Simulate loose grants in the disposable database to isolate RLS from ACLs.
 await pg.exec(`grant usage on schema moto_private to anon,authenticated;
  grant select,insert,update,delete on ${table} to anon,authenticated`);
 for(const role of ['anon','authenticated']){
  await pg.exec('set role '+role);
  assert.deepEqual((await clock()).rows,[]);
  assert.equal((await pg.query(`update ${table} set remaining=999`)).affectedRows,0);
  assert.equal((await pg.query(`delete from ${table}`)).affectedRows,0);
  await assert.rejects(pg.query(`insert into ${table} values($1,now(),0,0)`,[crypto.randomUUID()]),{code:'42501'});
  await pg.exec('reset role');
 }
 assert.deepEqual((await clock()).rows,before.rows);
});

test('031: fresh install, closed schemas and untrusted import',async t=>{
 const seed=profileStore(storage(),null).read();
 const {pg,owner,deviceA}=await cloudFixture(t,seed,true,true);
 const m=maintenanceFor('pop');
 const check=async(maintenance:unknown,partsStock:unknown)=>{
  const d={...seed.data,career:{...seed.data.career,garage:{pop:{...factory(),km:1,maintenance}},partsStock}};
  return (await pg.query<{ok:boolean}>('select public.moto_valid_data($1) ok',[JSON.stringify(d)])).rows[0].ok;
 };
 assert.ok(await check(m,{pop:{plug:2}}));
 for(const parts of [{unknown:{plug:1}},{pop:{'2t':1}},{caloi:{mineral:1}},{pop:{plug:-1}},{pop:{battery:1.5}},{pop:{fake:1}}])
  assert.equal(await check(m,parts),false);
 for(const invalid of [{oilLevel:-1},{oilKm:2},{oilType:'2t'},{batteryHealth:24,batteryCharge:20},{batteryHealth:99},{plugWear:101},{leak:1},
  {history:[{kind:'free',day:0,km:0}]},{history:Array(17).fill({kind:'plugClean',km:0,day:0})},{history:[{kind:'oilChange',day:0,km:0}]}])
  assert.equal(await check({...m,...invalid},undefined),false);
 for(const extra of [{partsStock:{pop:{plug:2}}},{garage:{pop:{...factory(),maintenance:{...m,history:[{kind:'plugReplace',km:0,day:0}]}}}}]){
  const doc=structuredClone(seed);Object.assign(doc.data.career,extra);
  await assert.rejects(pg.query('select public.moto_link_progress($1,$2,$3)',[owner,deviceA,JSON.stringify(doc)]),{code:'23514'});
 }
});

async function migrate031(pg:PGlite){
 await pg.exec('reset role');
 await upgradeWorkshopAndXj6(pg);
 await pg.exec(await readFile(new URL('../supabase/migrations/031_motorcycle_maintenance.sql',import.meta.url),'utf8'));
}

import {openCarrier,assign,delegate,settle,payBill,resumeTrips} from '../src/carrier';
test('039 carrier validates dispatch and credits only one saved receipt',async t=>{
 const seed=profileStore(storage(),null).read();
 Object.assign(seed.data.career,{completedFreights:30,owned:['pop','cg150','biz'],garage:{pop:factory(),cg150:factory(),biz:factory()},tanks:{biz:0}});
 seed.data.career.finance!.bank=100000;
 const {pg,a,owner}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const file of ['032_multiplayer_assistance','033_speed_limits','034_extra_long_gearing','035_exploration_cub','036_expedition_rewards','037_sunday_motocross','038_motocross_timing','039_carrier'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let head=(await a.read(owner))!;
 const change=async(edit:(s:Career)=>void)=>{
  const next=structuredClone(head.document);
  next.revision++;
  edit(next.data.career as Career);
  head=(await a.commit(owner,head.cloudRevision!,next,false,crypto.randomUUID(),operationBetween(head.document,next)))!;
 };
 await change(s=>openCarrier(s,'Vale','#ff1234'));
 await change(s=>assign(s,1,'biz','pop'));
 const job={id:crypto.randomUUID(),name:'Pacote',from:{x:0,z:0,name:'A'},to:{x:1000,z:0,name:'B'},vehicle:'pop' as const,returning:false,pickup:false,load:1,referenceKm:1,pay:175};
 await assert.rejects(change(s=>delegate(s,1,job,.5,2)),RejectedProgress);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/040_carrier_timing.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 assert.equal((await pg.query('select public.moto_carrier_version() as version')).rows[0].version,2);
 await assert.rejects(change(s=>{
  delegate(s,1,job,.5,2);
  s.carrier!.crew[0].trip!.due-=2000;
 }),RejectedProgress);
 await change(s=>delegate(s,1,job,.5,2));
 const before=head.document.data.career.money;
 await assert.rejects(change(s=>{s.carrier!.crew[0].trip=undefined;s.money+=105}),RejectedProgress);
 await change(s=>{s.finance!.time=s.carrier!.crew[0].trip!.due});
 await change(settle);
 assert.equal(head.document.data.career.money,before+105);
 await assert.rejects(change(s=>{s.money+=105;s.carrier!.xp[1]++}),RejectedProgress);
 await change(s=>{s.finance!.time=31*dayMs});
 await change(settle);
 await change(payBill);
 assert.equal(head.document.data.career.finance!.bank,100000-3570);
 await change(s=>delegate(s,1,job,.5,2));
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/046_carrier_realtime.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 assert.equal((await pg.query('select public.moto_carrier_version() as version')).rows[0].version,3);
 await change(s=>resumeTrips(s,Date.parse(head.document.updatedAt)));
 await change(s=>{s.finance!.time=s.carrier!.crew[0].trip!.due});
 await change(settle);
 await assert.rejects(change(s=>{
  delegate(s,1,job,.5);
  s.carrier!.crew[0].trip!.realDue=1;
 }),RejectedProgress);
 await change(s=>delegate(s,1,{...job,referenceKm:.01},.5));
 const paused=head.document.data.career.finance!.time;
 await assert.rejects(change(s=>{s.carrier!.crew[0].trip!.realDue=1;settle(s)}),RejectedProgress);
 await new Promise(resolve=>setTimeout(resolve,1100));
 await change(settle);
 assert.equal(head.document.data.career.finance!.time,paused);
 assert.equal(head.document.data.career.money,before+315);
 // Promote Caio in the test database and settle the next dispatch at 40%.
 await pg.exec('reset role');
 await pg.query("update public.moto_progress set document=jsonb_set(document,'{data,career,carrier,xp,1}','8') where owner_id=$1",[owner]);
 await pg.exec(await readFile(new URL('../supabase/migrations/057_carrier_commission.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 head=(await a.read(owner))!;
 const promotedTrip=async()=>{
  await change(s=>{s.finance!.time+=dayMs});
  await change(s=>delegate(s,1,job,.5));
  await change(s=>{s.finance!.time=s.carrier!.crew[0].trip!.due});
 };
 await promotedTrip();
 const adjust=(s:Career,cents:number)=>{
  settle(s);
  s.carrier!.book.fees[1]+=cents;
  s.money-=cents/100;
 };
 await assert.rejects(change(s=>adjust(s,-1)),RejectedProgress);
 await assert.rejects(change(s=>adjust(s,1)),RejectedProgress);
 await change(settle);
 assert.equal(head.document.data.career.money,before+420);
 await promotedTrip();
 await change(s=>adjust(s,875)); // Already queued by an older client at 45%.
 assert.equal(head.document.data.career.money,before+516.25);
});
test('037 and 038 validate the Sunday fee, payouts across timing versions and a repeated or legacy write',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;
 seed.data.career.finance!.time=3*dayMs+60000;
 const {pg,a,owner}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const file of ['032_multiplayer_assistance','033_speed_limits','034_extra_long_gearing','035_exploration_cub','036_expedition_rewards','037_sunday_motocross'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let head=(await a.read(owner))!;
 const change=async(edit:(data:ProgressData)=>void)=>{
  const next=structuredClone(head.document);
  next.revision++;
  edit(next.data);
  const row=await a.commit(owner,head.cloudRevision!,next,false,crypto.randomUUID(),operationBetween(head.document,next));
  head=row!;
 };
 const entry={day:3};
 await change(d=>enterMotocross(d.career as Career,entry));
 assert.equal(head.document.data.career.money,1000);
 await change(d=>recordMotocrossLap(d.career as Career,entry,160000));
 await assert.rejects(change(d=>finishMotocross(d.career as Career,entry,soloRaceResult(d.career.motocross!.entry!,1))),RejectedProgress);
 await change(d=>{d.career.finance!.time=4*dayMs});
 await change(d=>finishMotocross(d.career as Career,entry,soloRaceResult(d.career.motocross!.entry!,1)));
 assert.equal(head.document.data.career.money,1800);
 assert.ok(head.document.data.career.motocross?.trophy);
 await assert.rejects(change(d=>{d.career.money+=800}),RejectedProgress);
 const legacy=structuredClone(head.document);
 legacy.revision++;
 delete legacy.data.career.motocross;
 const saved=await a.commit(owner,head.cloudRevision!,legacy,false,crypto.randomUUID(),{kind:'checkpoint'});
 assert.ok(saved?.document.data.career.motocross?.trophy);
 assert.equal(saved?.document.data.career.money,1800);
 head=saved!;
 const online={day:3,room:'a'.repeat(32),key:crypto.randomUUID()};
 await change(d=>enterMotocross(d.career as Career,online));
 assert.equal(head.document.data.career.money,1750);
 await change(d=>recordMotocrossLap(d.career as Career,online,161000));
 const result={rank:2,winner:{day:3,name:'Ana',ms:160000}};
 const claim=()=>change(d=>finishMotocross(d.career as Career,online,result));
 await assert.rejects(claim,RejectedProgress);
 const register=()=>pg.query<{ok:boolean}>('select public.moto_register_motocross_result($1,$2,$3,3,161000,2) ok',[online.key,owner,online.room]);
 await assert.rejects(register,{code:'42501'});
 await pg.exec('reset role');
 assert.ok((await register()).rows[0].ok);
 assert.ok((await register()).rows[0].ok);
 await pg.exec(await readFile(new URL('../supabase/migrations/038_motocross_timing.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 assert.equal((await pg.query<{version:number}>('select public.moto_motocross_version() version')).rows[0].version,2);
 await claim();
 assert.equal(head.document.data.career.money,2150);
 const newer={day:10};
 await change(d=>{d.career.finance!.time=10*dayMs});
 await change(d=>enterMotocross(d.career as Career,newer));
 await change(d=>recordMotocrossLap(d.career as Career,newer,111950));
 await change(d=>{d.career.finance!.time=11*dayMs});
 await change(d=>finishMotocross(d.career as Career,newer,soloRaceResult(d.career.motocross!.entry!)));
 assert.equal(head.document.data.career.money,2900);
});

test('035: map markers sync, only the 40 real places unlock the Cub and previous awards survive',async t=>{
 const seed=profileStore(storage(),null).read();
 const coast='Costa da Brisa';
 seed.data.explored=places.map(p=>p.name).filter(name=>name!==coast);
 assert.equal(seed.data.explored.length,39);
 const {pg,a,owner}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const file of ['032_multiplayer_assistance','033_speed_limits','034_extra_long_gearing','035_exploration_cub'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 const send=async(rev:number,edit:(d:ProgressData)=>void)=>{
  const next=structuredClone(prev);
  next.revision++;
  edit(next.data);
  const saved=await a.commit(owner,rev,next,false,crypto.randomUUID(),operationBetween(prev,next));
  prev=saved!.document;
 };
 await send(1,d=>d.explored.push('@map:1','@seen:'+coast,'@site:123,456'));
 const reward=(d:ProgressData)=>awardCub(d.career as Career);
 await assert.rejects(send(2,reward),RejectedProgress);
 await send(2,d=>{d.explored=d.explored.filter(n=>n!=='@seen:'+coast);d.explored.push(coast)});
 await send(3,reward);
 assert.ok(prev.data.career.cubUnlocked);
 assert.equal(prev.data.career.money,seed.data.career.money);
 assert.ok(prev.data.explored.includes('@site:123,456'));
});

test('036: Harley purchases require an accepted Travessia and an old save still syncs',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=100000;
 const {pg,a,owner,deviceA}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const file of ['032_multiplayer_assistance','033_speed_limits','034_extra_long_gearing','035_exploration_cub','036_expedition_rewards'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 const listing={id:crypto.randomUUID(),vehicle:'harley',price:23000,km:5000,motor:90,freios:90,pneus:90,color:'#242932'};
 await pg.query("insert into moto_private.used_market values($1,now()+interval '30 minutes',$2)",[owner,JSON.stringify([listing])]);
 await pg.exec('set role authenticated');
 const market=async()=>(await pg.query<{m:Market}>('select public.moto_used_market($1) m',[deviceA])).rows[0].m;
 assert.deepEqual((await market()).list,[]);
 const locked=(await a.read(owner))!;
 const next=structuredClone(locked.document);
 next.revision++;
 next.data.career.money-=bikePrices.harley;
 next.data.career.owned.push('harley');
 next.data.career.garage.harley={...factory(),km:0};
 await assert.rejects(a.commit(owner,locked.cloudRevision!,next,false,crypto.randomUUID(),{kind:'buy',bike:'harley'}),RejectedProgress);
 // Old clients have the same JSON shape and may still commit checkpoints.
 const checkpoint=structuredClone(locked.document);
 checkpoint.revision++;
 const old=await a.commit(owner,locked.cloudRevision!,checkpoint,false,crypto.randomUUID(),{kind:'checkpoint'});
 assert.ok(old);

 // Seed a genuine prior completion as stored by the expedition settlement.
 await pg.exec('reset role');
 await pg.query("update public.moto_progress set document=jsonb_set(document,'{data,career,completedTrips}','[\"vila\",\"travessia\"]') where owner_id=$1",[owner]);
 await pg.exec('set role authenticated');
 assert.deepEqual((await market()).list,[listing]);
 const unlocked=(await a.read(owner))!;
 const equipped=structuredClone(unlocked.document);
 equipped.revision++;
 equipped.data.settings={...equipped.data.settings,parts:{top:'couro'}};
 const clothed=await a.commit(owner,unlocked.cloudRevision!,equipped,true,crypto.randomUUID(),{kind:'checkpoint'});
 assert.equal(clothed?.document.data.settings?.parts?.top,'couro');
 const purchase=structuredClone(clothed!.document);
 purchase.revision++;
 buyVehicle(purchase.data.career as Career,'harley');
 const bought=await a.commit(owner,clothed!.cloudRevision!,purchase,false,crypto.randomUUID(),{kind:'buy',bike:'harley'});
 assert.ok(bought?.document.data.career.owned.includes('harley'));
 assert.equal(bought?.document.data.career.money,100000-bikePrices.harley);
});

test('034: extra long gearing is charged once, can be reinstalled and rejects a forged price',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;
 const {pg,a,owner}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 for(const name of ['032_multiplayer_assistance','033_speed_limits'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 function install(part:'xlong'|'original'){
  const next=structuredClone(prev);
  next.revision++;
  installPart(next.data.career as Career,'pop','gearing',part);
  return next;
 }
 const purchase=install('xlong');
 const action=operationBetween(prev,purchase);
 assert.deepEqual(action,{kind:'part',bike:'pop',field:'gearing'});
 const receipt=crypto.randomUUID();
 await assert.rejects(a.commit(owner,1,purchase,false,receipt,action),RejectedProgress);
 await pg.exec('reset role');
 const migration=await readFile(new URL('../supabase/migrations/034_extra_long_gearing.sql',import.meta.url),'utf8');
 await pg.exec(migration);
 await pg.exec(migration);
 await pg.exec('set role authenticated');
 const forged=structuredClone(purchase);
 forged.data.career.money+=.01;
 await assert.rejects(a.commit(owner,1,forged,false,crypto.randomUUID(),action),RejectedProgress);
 for(let i=0;i<2;i++){
  const saved=await a.commit(owner,1,purchase,false,receipt,action);
  assert.equal(saved?.cloudRevision,2);
  prev=saved!.document;
  assert.equal(prev.data.career.money,545.7);
 }
 let rev=2;
 for(const part of ['original','xlong'] as const){
  const next=install(part);
  const saved=await a.commit(owner,rev++,next,false,crypto.randomUUID(),operationBetween(prev,next));
  prev=saved!.document;
  assert.equal(prev.data.career.money,545.7);
  assert.equal(prev.data.career.garage.pop!.prep!.gearing,part);
  assert.deepEqual(prev.data.career.garage.pop!.prep!.bought,['xlong']);
 }
});

test('032: a partial jump survives a lost response and its receipt cannot be spent again',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.garage.pop={...factory(),km:0,maintenance:{...maintenanceFor('pop'),batteryCharge:9}};
 const {pg,a,owner,loseNextReply}=await cloudFixture(t,seed,true,true);
 await pg.exec('reset role; create role service_role');
 await pg.exec(await readFile(new URL('../supabase/migrations/032_multiplayer_assistance.sql',import.meta.url),'utf8'));
 const receipt=crypto.randomUUID(),moves=JSON.stringify([{user:owner,bike:'pop',role:'receive'}]);
 const register=(id:string)=>pg.query<{ok:boolean}>('select public.moto_register_battery_assist($1,$2) ok',[id,moves]);
 await pg.exec('set role authenticated');
 await assert.rejects(register(receipt),{code:'42501'});
 await pg.exec('set role service_role');
 assert.equal((await register(receipt)).rows[0].ok,true);
 assert.equal((await register(receipt)).rows[0].ok,true);
 assert.equal((await register(crypto.randomUUID())).rows[0].ok,false);
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner),sync=new ProgressSync(owner,disk,a,()=>true);
 t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const before=store.read(),updated=store.update(d=>{
  d.career.garage.pop!.maintenance!.batteryCharge=25;
  d.batteryAssists=[receipt];
 });
 assert.deepEqual(operationBetween(before,updated),{kind:'checkpoint',assist:receipt});
 await assert.rejects(a.commit(owner,1,updated,false,crypto.randomUUID(),{kind:'checkpoint'}),RejectedProgress);
 const invalid=structuredClone(updated);invalid.data.career.garage.pop!.maintenance!.batteryCharge=100;
 await assert.rejects(a.commit(owner,1,invalid,false,crypto.randomUUID(),{kind:'checkpoint',assist:receipt}),RejectedProgress);
 sync.record(before,updated);loseNextReply();
 await sync.sync({inspect:true});await sync.sync({inspect:true});
 assert.equal(sync.state,'clean',sync.message);
 const saved=(await a.read(owner))!;
 assert.equal(saved.cloudRevision,2);
 assert.equal(saved.document.data.career.garage.pop!.maintenance!.batteryCharge,25);
 assert.equal(saved.document.data.career.garage.pop!.maintenance!.batteryHealth,100);
 const replay={...updated,revision:updated.revision+1};
 await assert.rejects(a.commit(owner,2,replay,false,crypto.randomUUID(),{kind:'checkpoint',assist:receipt}),RejectedProgress);
 const charged=store.read();
 sync.record(charged,store.update(d=>batteryQuote(d.career as Career,'pop','battery_charge').apply(d.career as Career)));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const debit=crypto.randomUUID();
 await pg.exec('set role service_role');
 const donor=JSON.stringify([{user:owner,bike:'pop',role:'donate'}]);
 assert.equal((await pg.query<{ok:boolean}>('select public.moto_register_battery_assist($1,$2) ok',[debit,donor])).rows[0].ok,true);
 await pg.exec('set role authenticated');
 const full=store.read();
 sync.record(full,store.update(d=>{
  d.career.garage.pop!.maintenance!.batteryCharge-=5;
  d.batteryAssists!.push(debit);
 }));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const donated=(await a.read(owner))!.document.data.career.garage.pop!.maintenance!;
 assert.equal(donated.batteryCharge,95);assert.equal(donated.batteryHealth,100);
 assert.deepEqual(donated.history,full.data.career.garage.pop!.maintenance!.history);
});

test('031: upgrade legacy ride, verify each receipt, prices, history, inventory, recovery and stale client',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=10000;
 seed.data.career.garage.pop={...factory(),km:0,motor:30};
 const {pg,a,owner,deviceA}=await cloudFixture(t,seed,true);
 await migrate031(pg);
 await pg.exec('set role authenticated');
 let prev=seed,rev=1;
 const next=()=>({...structuredClone(prev),revision:prev.revision+1,updatedAt:new Date().toISOString()});
 const reject=async(d:ProgressSave,op=operationBetween(prev,d))=>{
  await assert.rejects(a.commit(owner,rev,d,false,crypto.randomUUID(),op),RejectedProgress);
 };
 const send=async(d:ProgressSave,kind:string)=>{
  const op=operationBetween(prev,d),id=crypto.randomUUID();
  assert.equal(op.kind,kind);
  const saved=await a.commit(owner,rev,d,false,id,op);
  assert.equal(saved?.cloudRevision,rev+1,kind);
  assert.deepEqual(await a.commit(owner,rev,d,false,id,op),saved);
  prev=saved!.document;rev++;
 };
 await send(next(),'checkpoint');
 const ride=next(),g=ride.data.career.garage.pop!;
 const m=maintenanceFor('pop');
 wearPlug('pop',m,.1,0,0);consumeOil('pop',m,.1,0,30,()=>0);
 m.batteryHealth=99.9998;m.batteryCharge=98;g.km=.1;g.maintenance=m;
 await send(ride,'checkpoint');
 const positioned=next();
 positioned.data.soloPosition={id:'pop',bx:12,bz:40,x:12,z:40,bh:0,walking:false,side:1};
 await pg.query('select public.moto_replace_progress($1,$2,$3,$4)',[owner,deviceA,rev,JSON.stringify(positioned)]);
 rev++;prev=positioned;
 for(const change of [{oilKm:0},{leak:false},{oilLevel:100},{plugWear:0},{batteryCharge:99},{batteryHealth:100},{plugCleanings:3},{oilKm:300},{extra:true}]){
  const d=next();Object.assign(d.data.career.garage.pop!.maintenance!,change);
  await reject(d,{kind:'checkpoint'});
 }
 const stale=next();delete stale.data.career.garage.pop!.maintenance;
 await reject(stale);
 await assert.rejects(pg.query('select public.moto_replace_progress($1,$2,$3,$4)',[owner,deviceA,rev,JSON.stringify(stale)]),{code:'23514'});
 const service=async(kind:string,quote:(s:Career)=>{apply(s:Career):void})=>{
  const d=next(),s=d.data.career as Career;
  quote(s).apply(s);
  d.data.career=validateCareer(s);
  const wrong=structuredClone(d);wrong.data.career.money+=.01;
  await reject(wrong,operationBetween(prev,d));
  const forged=structuredClone(d);
  forged.data.career.garage.pop!.maintenance!.history.push({kind:'batteryReplace',km:0,day:0});
  await reject(forged,operationBetween(prev,d));
  await send(d,kind);
 };
 await service('leak_repair',s=>oilQuote(s,'pop',{kind:'leak_repair'}));
 await service('oil_topup',s=>oilQuote(s,'pop',{kind:'oil_topup',workshop:true,type:'semissintetico'}));
 await service('maintenance_buy',s=>oilQuote(s,'pop',{kind:'maintenance_buy',kit:true,type:'mineral'}));
 const inflated=next();inflated.data.career.partsStock!.pop!['kit-mineral']=2;
 await reject(inflated,{kind:'checkpoint'});
 await assert.rejects(pg.query('select public.moto_replace_progress($1,$2,$3,$4)',[owner,deviceA,rev,JSON.stringify(inflated)]),{code:'23514'});
 await service('oil_change',s=>oilQuote(s,'pop',{kind:'oil_change',workshop:false,type:'mineral'}));
 await service('plug_clean',s=>plugQuote(s,'pop','plug_clean'));
 await service('plug_replace',s=>plugQuote(s,'pop','plug_replace',true));
 await service('battery_charge',s=>batteryQuote(s,'pop','battery_charge'));
 await service('battery_replace',s=>batteryQuote(s,'pop','battery_replace',true));
 for(let i=0;i<10;i++){
  const d=next();
  oilQuote(d.data.career as Career,'pop',{kind:'oil_change',type:i%2?'mineral':'sintetico',workshop:true}).apply(d.data.career as Career);
  await send(d,'oil_change');
 }
 assert.equal(prev.data.career.garage.pop!.maintenance!.history.length,16);
 const free=next();oilQuote(free.data.career as Career,'pop',{kind:'oil_change',type:'sintetico',workshop:true}).apply(free.data.career as Career);
 free.data.career.money=prev.data.career.money;
 await reject(free);
 const d=next();plugQuote(d.data.career as Career,'pop','maintenance_buy').apply(d.data.career as Career);
 const steps=[{id:crypto.randomUUID(),document:d,origin:rev,action:operationBetween(prev,d)}];
 const confirmed=await a.resolve!(owner,rev,steps);
 assert.equal(confirmed?.document.data.career.partsStock?.pop?.plug,1);
 assert.equal(await a.resolve!(owner,rev,steps),null);
 await assert.rejects(a.resolve!(owner,rev+1,[{...steps[0],document:{...d,revision:d.revision+1}}]),RejectedProgress);
 assert.equal((await a.read(owner))?.document.data.career.money,prev.data.career.money-25);
});

test('031: two devices share paid services and retry an offline service exactly once',async t=>{
 const diskA=storage(),diskB=storage();
 const guest=profileStore(diskA,null);
 const guestSave=guest.update(d=>{d.career.money=700});
 const seed=profileStore(storage(),null).update(d=>{d.career.money=1000});
 const {pg,a,b,owner,loseNextReply}=await cloudFixture(t,seed,true,true);
 await pg.exec('set role anon');
 await assert.rejects(pg.query('select document from public.moto_progress'),{code:'42501'});
 await pg.exec('set role authenticated');

 let onlineB=true;
 const first=new ProgressSync(owner,diskA,a,()=>true);
 const second=new ProgressSync(owner,diskB,b,()=>onlineB);
 t.after(()=>{first.stop();second.stop()});
 const service=(sync:ProgressSync,disk:ReturnType<typeof storage>,type:'mineral'|'semissintetico')=>{
  const store=profileStore(disk,owner),previous=store.read();
  const updated=store.update(({career})=>{
   const state=career as Career;
   oilQuote(state,'pop',{kind:'oil_change',type,workshop:true}).apply(state);
  });
  sync.record(previous,updated);
 };

 await first.sync({boot:true});
 service(first,diskA,'mineral');
 await first.sync({inspect:true});
 assert.equal(first.state,'clean',first.message);
 await second.sync({boot:true});
 assert.equal(second.state,'occupied');
 await second.takeover();
 await second.sync({boot:true});
 assert.equal(second.state,'clean',second.message);
 assert.equal(second.local?.data.career.money,910);
 assert.equal(second.local?.data.career.garage.pop?.maintenance?.oilType,'mineral');

 onlineB=false;second.offline();
 service(second,diskB,'semissintetico');
 assert.equal(second.local?.data.career.money,805);
 assert.equal((await a.read(owner))?.document.data.career.money,910);
 onlineB=true;loseNextReply();
 await second.sync({inspect:true});
 await second.sync({inspect:true});
 assert.equal(second.state,'clean',second.message);

 await first.takeover();
 await first.sync({boot:true});
 assert.equal(first.state,'clean',first.message);
 const synced=first.local?.data.career;
 assert.equal(synced?.money,805);
 assert.deepEqual(synced?.garage.pop?.maintenance?.history.map(({kind,oilType})=>[kind,oilType]),[
  ['oilChange','mineral'],['oilChange','semissintetico'],
 ]);
 assert.deepEqual(guest.read(),guestSave);
});

async function migrate041(pg:PGlite){
 await migrate031(pg);
 await pg.exec('create role service_role');
 for(const file of ['032_multiplayer_assistance','033_speed_limits','034_extra_long_gearing','035_exploration_cub','036_expedition_rewards','037_sunday_motocross','038_motocross_timing','039_carrier','040_carrier_timing','041_trail_bikes'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
}

test('049: hunger and thirst settle once at the correct fee, including low balances',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1250;seed.data.career.needs=normalizeNeeds({food:.5,water:70,energy:60});
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');await migrate041(pg);
 for(const name of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color','045_ml125','046_carrier_realtime','047_motocross_450','048_camp','049_needs_blackout','049_needs_blackout'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 const steps=[[35,70,250],[35,.7,250],[35,35,0]].map(([food,water,money],i)=>{
  const document=structuredClone(prev);document.revision++;
  Object.assign(document.data.career.needs!,{food,water});document.data.career.money=money;
  const action=operationBetween(prev,document);
  assert.equal(action.kind,i===1?'checkpoint':'blackout');prev=document;
  return {id:crypto.randomUUID(),origin:1,document,action};
 });
 const bad=structuredClone(steps[0]);bad.document.data.career.money++;
 await assert.rejects(a.resolve!(owner,1,[bad]),RejectedProgress);
 const saved=await a.resolve!(owner,1,steps);
 assert.equal(saved.document.data.career.money,0);
});

test('048: legacy bag, camp receipts and exact food prices through the Cloud journal',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;seed.data.career.needs=normalizeNeeds({});
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');await migrate041(pg);
 for(const name of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color','045_ml125','046_carrier_realtime','047_motocross_450','048_camp','048_camp'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 const steps=['kit','picanha','linguica','frango','alho','soda'].map(item=>{
  const document=structuredClone(prev);document.revision++;
  supply(document.data.career as Career,item as Parameters<typeof supply>[1],'buy');
  const action=operationBetween(prev,document);assert.equal(action.kind,'supply');prev=document;
  return {id:crypto.randomUUID(),origin:1,document,action};
 });
 for(const patch of [{kit:2},{kit:1,frango:1},{picanha:1},{foo:1}]){
  const bad=structuredClone(steps[0]);bad.document.data.career.needs!.bag={water:0,meal:0,coffee:0,...patch};
  await assert.rejects(a.resolve!(owner,1,[bad]),RejectedProgress);
 }
 const document=structuredClone(prev);document.revision++;
 const n=document.data.career.needs!;delete n.bag.picanha;
 n.camp={id:'a',owner:'solo',x:12,y:1,z:30,seats:[null,null,null,null],pieces:[{item:'picanha',id:'b',start:10}]};
 steps.push({id:crypto.randomUUID(),origin:1,document,action:operationBetween(prev,document)});
 const saved=await a.resolve!(owner,1,steps);
 assert.equal(saved.document.data.career.money,415);
 assert.equal(saved.document.data.career.needs?.camp?.pieces[0].item,'picanha');
});

test('053: valida compras pela mochila e mantém itens após desequipar',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=1000;seed.data.career.needs=normalizeNeeds({bag:{water:8}});
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');await migrate050(pg);
 const sql=await readFile(new URL('../supabase/migrations/053_backpack_capacity.sql',import.meta.url),'utf8');
 await pg.exec(sql);await pg.exec(sql);await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 const steps=[];
 for(let i=9;i<=20;i++){
  const document=structuredClone(prev);document.revision++;
  document.data.settings={...document.data.settings,parts:{backpack:'motoboy'}};
  supply(document.data.career as Career,'water','buy','motoboy');
  const step={id:crypto.randomUUID(),origin:1,document,action:operationBetween(prev,document)};
  if(i===9||i===11){
   const bad=structuredClone(step);
   bad.document.data.settings.parts={top:'motoboy',backpack:i===9?'none':'small'};
   await assert.rejects(a.resolve!(owner,1,[...steps,bad]),RejectedProgress);
  }
  steps.push(step);prev=document;
 }
 const document=structuredClone(prev);document.revision++;
 document.data.settings={...document.data.settings,parts:{backpack:'none'}};
 supply(document.data.career as Career,'water','use');
 steps.push({id:crypto.randomUUID(),origin:1,document,action:operationBetween(prev,document)});
 const discarded=structuredClone(document);discarded.revision++;
 discardItems(discarded.data.career.needs!,'water',11);
 steps.push({id:crypto.randomUUID(),origin:1,document:discarded,action:operationBetween(document,discarded)});
 const saved=await a.resolve!(owner,1,steps);
 assert.equal(saved.document.data.career.needs?.bag.water,8);
 assert.equal(saved.document.data.career.money,952);
});

test('054: armário aceita transferências exatas, sem duplicar itens ou exceder a mochila',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=100;
 seed.data.career.needs=normalizeNeeds({bag:{water:8}});
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');await migrate050(pg);
 for(const name of ['053_backpack_capacity','054_home_lockers','054_home_lockers'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const prev=(await a.read(owner))!.document;
 function step(from:typeof prev,edit:(s:Career)=>void){
  const document=structuredClone(from);document.revision++;
  edit(document.data.career as Career);
  return {id:crypto.randomUUID(),origin:1,document,action:operationBetween(from,document)};
 }
 for(const lockers of [{0:{water:4}},{1:{water:3}},{0:{water:-1}},{0:{kit:2}}]){
  const fake=step(prev,s=>{s.needs!.bag.water-=3;s.needs!.lockers=lockers});
  await assert.rejects(a.resolve!(owner,1,[fake]),RejectedProgress);
 }
 const deposit=step(prev,s=>transferItems(s,0,'store','water',5,'none'));
 const buy=step(deposit.document,s=>supply(s,'water','buy'));
 const excess=step(buy.document,s=>transferItems(s,0,'take','water',5,'small'));
 await assert.rejects(a.resolve!(owner,1,[deposit,buy,excess]),RejectedProgress);
 const take=step(buy.document,s=>transferItems(s,0,'take','water',4,'none'));
 const saved=await a.resolve!(owner,1,[deposit,buy,take]);
 assert.equal(saved.document.data.career.needs!.bag.water,8);
 assert.deepEqual(saved.document.data.career.needs!.lockers,{0:{water:1}});
 assert.equal(saved.document.data.career.money,prev.data.career.money-4);
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 for(const direction of ['store','take'] as const){
  const old=store.read();
  sync.record(old,store.update(d=>transferItems(d.career as Career,0,direction,'water',direction==='store'?3:2,'none')));
 }
 const old=store.read();
 sync.record(old,store.update(d=>discardItems(d.career.needs!,'water',1)));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const remote=(await a.read(owner))!.document.data.career.needs!;
 assert.equal(remote.bag.water,6);
 assert.equal(remote.lockers![0].water,2);
});

async function migrate050(pg:PGlite){
 await migrate041(pg);
 for(const file of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color','045_ml125','046_carrier_realtime','047_motocross_450','048_camp','049_needs_blackout','050_tiger_sport_660'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
}

async function migrate060(pg:PGlite){
 await migrate050(pg);
 for(const file of ['053_backpack_capacity','054_home_lockers','055_saveiro','056_idle_battery','057_carrier_commission','058_competition_bikes','059_motorcycle_impound','060_used_motorcycle_market'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
}

test('060: matching server listings, resale, legacy and offline journal',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=200000;
 const {pg,a,owner,deviceA,loseNextReply}=await cloudFixture(t,seed,true);
 await migrate060(pg);
 for(const id of Object.keys(bikePrices) as VehicleId[]){
  const prices:Record<string,(number|null)[]>={plug:[plugPrice(id,false),plugPrice(id,true)],battery:[batteryPrice(id,false),batteryPrice(id,true)]};
  if(id==='caloi')prices['2t']=[15,15];
  else for(const grade of ['mineral','semissintetico','sintetico'] as const){
   const p=oilPrices(id,grade);
   prices[grade]=[p.bottle,p.bottle];prices['kit-'+grade]=[p.kit,p.workshop];prices.gasket=[null,p.gasket];
  }
  const result=await pg.query<{k:string,part:string|null,shop:string}>(
   'select k,moto_private.part_price($1,k,false) part,moto_private.part_price($1,k,true) shop from jsonb_array_elements_text($2) k',
   [id,JSON.stringify(Object.keys(prices))]);
  for(const {k,part,shop} of result.rows)assert.deepEqual([part===null?null:Number(part),Number(shop)],prices[k],id+' '+k);
 }
 const samples=await pg.query<{v:VehicleId,key:string,m:ReturnType<typeof maintenanceFor>}>(`
  select v,key,moto_private.used_condition(v,key) m from (select case when i%2=0 then 'caloi' else 'r15' end v, md5(i::text)::uuid::text key from generate_series(1,4000) i) s`);
 const counts=[0,0,0,0,0,0,0,0,0,0];
 for(const {v,key,m} of samples.rows){
  assert.deepEqual(m,{...usedOil(v,key),...usedBattery(key),plugWear:usedPlug(v,key)});
  if(v==='caloi')continue;
  const interval={mineral:245,semissintetico:350,sintetico:490}[m.oilType as 'mineral'];
  counts[m.leak?3:m.oilLevel<50?2:m.oilKm>=interval?1:0]++;
  counts[m.plugWear<30?4:m.plugWear<60?5:6]++;
  counts[m.batteryHealth<60?9:m.batteryCharge<60?8:7]++;
 }
 [.5,.25,.15,.1,.55,.25,.2,.6,.25,.15].forEach((p,i)=>assert.ok(Math.abs(counts[i]/2000-p)<.04));
 const m=maintenanceFor('r15');
 for(const kind of ['plugReplace','plugReplace','oilChange','batteryReplace'] as const){
  m.history.push({kind,day:0,km:0});
  const gear={...factory(),km:900,maintenance:m};
  const value=resaleAssessment({...seed.data.career,garage:{r15:gear}} as Career,'r15').value;
  assert.equal(Number((await pg.query<{n:string}>("select moto_private.resale('r15',$1) n",[JSON.stringify(gear)])).rows[0].n),value);
 }
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 let online=true;
 const sync=new ProgressSync(owner,disk,a,()=>online);t.after(()=>sync.stop());
 await sync.sync({boot:true});online=false;
 const old=store.read();
 sync.record(old,store.update(d=>batteryQuote(d.career as Career,'pop','maintenance_buy').apply(d.career as Career)));
 online=true;loseNextReply();await sync.sync({inspect:true});await sync.sync({inspect:true});
 assert.equal(sync.state,'clean',sync.message);
 assert.equal(store.read().data.career.money,199820);
 const market=(await pg.query<{m:Market}>('select public.moto_used_market($1) m',[deviceA])).rows[0].m;
 sync.record(store.read(),store.update(d=>{d.career.market=market}));
 const item=market.list[0];
 const listing=store.read(),tampered=structuredClone(listing);
 tampered.revision++;
 buyLocalUsed(tampered.data.career as Career,item.id);
 tampered.data.career.garage[item.vehicle]!.maintenance=maintenanceFor(item.vehicle);
 await assert.rejects(a.commit(owner,(await a.read(owner))!.cloudRevision!,tampered,false,crypto.randomUUID(),
  {kind:'used',bike:item.vehicle,listing:item.id}),RejectedProgress);
 sync.record(store.read(),store.update(d=>buyLocalUsed(d.career as Career,item.id)));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const bought=store.read();
 assert.ok(bought.data.career.garage[item.vehicle]?.maintenance);
 sync.record(bought,store.update(d=>sellVehicle(d.career as Career,item.vehicle,'pop')));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
});

async function upgradeWorkshopAndXj6(pg:PGlite){
 for(const file of ['023_replace_progress','024_workshop_mirrors','025_stored_box','026_sunday','027_workshop_kit','028_xj6','029_r15','030_biz'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
}

test('045: retry a pending ML refuel after upgrading the server without double payment',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=500;
 seed.data.career.owned.push('urban');
 seed.data.career.garage.urban={...factory(),km:12};
 seed.data.career.tanks={urban:2.94};
 const {pg,owner,a}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate041(pg);
 for(const file of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const before=store.read();
 const local=store.update(d=>{d.career.tanks!.urban=4.94;d.career.money-=14});
 sync.record(before,local);
 await sync.sync({inspect:true});
 assert.equal(sync.state,'conflict');
 const old=(await a.read(owner))!;
 assert.equal(old.document.data.career.money,500);
 await assert.rejects(sync.resolve('local',local,old),RejectedProgress);
 assert.deepEqual(store.read(),local);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/045_ml125.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 await sync.resolve('local',local,old);
 await sync.sync({boot:true});
 assert.equal(sync.state,'clean',sync.message);
 const saved=(await a.read(owner))!.document;
 assert.equal(saved.data.career.tanks!.urban,4.94);
 assert.equal(saved.data.career.money,486);
 assert.deepEqual(store.read(),saved);
});

test('045: ML accepts legacy fuel levels and up to 12 liters in the urban slot',async t=>{
 const seed=profileStore(storage(),null).read();
 const {pg}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate041(pg);
 for(const file of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color','045_ml125'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 for(const liters of [3,12,12.01]){
  const data=structuredClone(seed.data);
  data.career.tanks={...data.career.tanks,urban:liters};
  const result=await pg.query('select public.moto_valid_data($1::jsonb) as valid',[JSON.stringify(data)]);
  assert.deepEqual(result.rows,[{valid:liters<=12}]);
 }
});

test('044: replay a painted XT purchase, box, gearing and cam without allowing free parts',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=50000;
 const {pg,a,owner}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate041(pg);
 for(const file of ['042_workshop_mirror_choices','043_workshop_prices'])
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await pg.exec('set role authenticated');
 let prev=(await a.read(owner))!.document;
 const changes=[
  (s:Career)=>buyVehicle(s,'xt660r','#242932'),
  (s:Career)=>changeBox(s,'xt660r','buy'),
  (s:Career)=>installPart(s,'xt660r','gearing','xlong'),
  (s:Career)=>installPart(s,'xt660r','engine','cam'),
 ];
 const steps=changes.map(change=>{
  const document=structuredClone(prev); document.revision++;
  change(document.data.career as Career);
  const action=operationBetween(prev,document);
  prev=document;
  return {id:crypto.randomUUID(),origin:1,document,action};
 });
 await assert.rejects(a.resolve!(owner,1,steps),RejectedProgress);
 const migration=await readFile(new URL('../supabase/migrations/044_dealership_color.sql',import.meta.url),'utf8');
 await pg.exec('reset role');await pg.exec(migration);await pg.exec(migration);await pg.exec('set role authenticated');
 for(const patch of [{color:'#ffeeZZ'},{color:null},{box:true}]){
  const bad=structuredClone(steps[0]);
  Object.assign(bad.document.data.career.garage.xt660r!,patch);
  await assert.rejects(a.resolve!(owner,1,[bad]),RejectedProgress);
 }
 const saved=await a.resolve!(owner,1,steps);
 assert.equal(saved?.cloudRevision,5);
 assert.deepEqual(saved?.document.data.career.garage.xt660r,prev.data.career.garage.xt660r);
 assert.equal(saved?.document.data.career.money,15191.6);
});

test('060: all bike prices, maintenance, resale and freight match the current client',async t=>{
 const {pg}=await cloudFixture(t,profileStore(storage(),null).read(),true);
 await pg.exec('reset role');
 await migrate060(pg);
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
 for(const bike of Object.keys(bikePrices) as VehicleId[])for(const load of [0,1,2,8]){
  const km=71.45;
  const fare=await pg.query<{pay:string}>('select moto_private.delivery_pay($1,$2,$3) pay',[bike,load,km]);
  assert.equal(Number(fare.rows[0].pay),freightPay(km,load,bike),bike);
 }
});

for(const [id,litres] of [['yz450f',6.2],['crf450r',6.3],['ktm450',8.4],['harley',7.8],['xj6',17.2],['r15',10.9],['biz',5.0],['xt660r',14.9],['tiger800',18.9],['tiger660',18.6],['saveiro',55]] as const)
test(id+' purchase persists its tank and garage',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=bikePrices[id]+123;
 if(id==='harley')seed.data.career.completedTrips=['travessia'];
 const {pg,owner,a}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 if(id==='saveiro'){
  await migrate050(pg);
  for(const file of ['053_backpack_capacity','054_home_lockers','055_saveiro'])
   await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }else if(id==='tiger660')await migrate050(pg);
 else if(id==='yz450f'||id==='crf450r'){
  await migrate041(pg);
  for(const file of ['042_workshop_mirror_choices','043_workshop_prices','044_dealership_color','045_ml125','046_carrier_realtime','047_motocross_450'])
   await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 }else if(id==='xt660r'||id==='tiger800')await migrate041(pg);
 else await upgradeWorkshopAndXj6(pg);
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const before=store.read();
 sync.record(before,store.update(d=>{buyVehicle(d.career as Career,id)}));
 await sync.sync({inspect:true});
 assert.equal(sync.state,'clean',sync.message);
 const bought=store.read();
 sync.record(bought,store.update(d=>{d.career.tanks={...d.career.tanks,[id]:litres}}));
 await sync.sync({inspect:true});
 assert.equal(sync.state,'clean',sync.message);
 const saved=(await a.read(owner))!.document.data.career;
 assert.equal(saved.money,123);
 assert.ok(saved.owned.includes(id));
 assert.equal(saved.garage[id]?.km,0);
 assert.equal(saved.tanks?.[id],litres);
});

test('after refuelling a legacy balance, ordinary ride checkpoints keep syncing without another purchase',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=13495.910000000002;
 seed.data.career.owned.push('africaTwin');
 seed.data.career.garage.africaTwin={...factory(),km:114.1};
 seed.data.career.tanks={africaTwin:9.9};
 seed.data.career.completedFreights=3;
 const {pg,owner,a,loseNextReply}=await cloudFixture(t,seed);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
 await upgradeEconomy(pg);
 await pg.exec('set role authenticated');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 const fuel=new Fuel();
 fuel.bind({
  get state(){return store.read().data.career as Career},
  async change(edit:(s:Career)=>void,done?:()=>void){
   const old=store.read();
   sync.record(old,store.update(d=>edit(d.career as Career)));done?.();
  }
 } as Parameters<Fuel['bind']>[0]);
 assert.equal(await fuel.buy('africaTwin',2),2);
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const paid=store.read().data.career.money;
 assert.equal(paid,13481.91);
 assert.ok(sync.confirmed!.document.data.career.money>paid);
 for(let i=0;i<3;i++){
  fuel.consume('africaTwin',350,10,.5,35,0,false);await fuel.save();
  await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 }
 const saved=(await a.read(owner))!;
 assert.equal(saved.cloudRevision,5);
 assert.equal(saved.document.data.career.tanks!.africaTwin,fuel.get('africaTwin'));
 assert.equal(Math.round(saved.document.data.career.money*100),1348191);
 assert.equal(saved.document.data.career.completedFreights,3);

 // Reopen the exact failed request saved by the old build. The RPC still
 // rejects zero litres, so a second payment cannot accidentally hide the bug.
 const oldAction={kind:'fuel',bike:'africaTwin',liters:0} as const;
 const document=store.update(d=>{d.career.garage.africaTwin!.km=116.5});
 const id=crypto.randomUUID(),origin=saved.cloudRevision!;
 await assert.rejects(a.commit(owner,origin,document,false,id,oldAction),RejectedProgress);
 disk.setItem(profileKey('cloud-request',owner),JSON.stringify({id,origin,action:oldAction,document}));
 disk.setItem(profileKey('cloud-outbox',owner),JSON.stringify(document));
 sync.stop();
 const reopened=new ProgressSync(owner,disk,a,()=>true);t.after(()=>reopened.stop());
 loseNextReply();
 await reopened.sync({boot:true});assert.equal(reopened.state,'failed',reopened.message);
 const sent=JSON.parse(disk.getItem(profileKey('cloud-request',owner))!);
 assert.equal(sent.id,id);assert.equal(sent.action.kind,'checkpoint');assert.deepEqual(sent.document,document);
 await reopened.sync({inspect:true});assert.equal(reopened.state,'clean',reopened.message);
 assert.equal(reopened.confirmed!.cloudRevision,origin+1);
 assert.equal(reopened.confirmed!.document.data.career.money,saved.document.data.career.money);
 assert.equal(reopened.confirmed!.document.data.career.garage.africaTwin!.km,116.5);
 assert.equal(disk.getItem(profileKey('cloud-outbox',owner)),null);
 assert.equal(disk.getItem(profileKey('cloud-request',owner)),null);
});

test('offline journal, price checks, receipt replay, device handoff and isolated solo recovery use the deployed RPCs',async t=>{
 const seed=profileStore(storage(),null).read();seed.data.career.money=100000;
 const {pg,owner,deviceA,a,b,loseNextReply}=await cloudFixture(t,seed);
 const disk=storage();let online=true;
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
 sync=make(a);loseNextReply();await sync.sync({boot:true});assert.equal(sync.state,'failed');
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

 // Reproduce the old client getting stuck after it uploaded the ride but not the payout.
 for(let i=1;i<=3;i++){
  edit(d=>{d.career.garage.pop!.km=i*2});
  edit(d=>{d.career.completedFreights=i;d.career.money+=350});
 }
 await sync.sync();assert.equal(sync.state,'conflict');
 assert.equal((await a.read(owner))!.document.data.career.completedFreights,undefined);
 await pg.exec('reset role');
 await pg.exec(await readFile(new URL('../supabase/migrations/004_progress_rewards.sql',import.meta.url),'utf8'));
 await upgradeEconomy(pg);
 await pg.exec('set role authenticated');
 sync.stop();sync=make(a);
 loseNextReply();
 await sync.sync({boot:true});assert.equal(sync.state,'failed',sync.message);
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 assert.equal(disk.getItem(profileKey('cloud-operations',owner)),null);
 const recovered=(await a.read(owner))!.document;
 assert.equal(recovered.data.career.completedFreights,3);
 assert.ok(Math.abs(recovered.data.career.money-paid-1050)<1e-8);

 // Fresh deliveries carry the route parameters and a unique job ID.
 const job={vehicle:'pop',id:crypto.randomUUID(),referenceKm:5,load:2} as Job;
 const reward=Math.round(freightPay(5,2,'pop')*1.1);
 edit(d=>{d.career.garage.pop!.km=11});
 const before=store.read();
 sync.record(before,store.update(d=>{d.career.completedFreights=4;d.career.money+=reward}),job);
 edit(d=>{d.caramelos.found=['caramelo-1']});
 edit(d=>{d.explored=places.map(p=>p.name)});
 edit(d=>{awardCub(d.career as Career)});
 edit(d=>{d.career.expedition={id:'vila',paused:false,expanded:true,next:2}});
 edit(d=>{delete d.career.expedition;d.career.completedTrips=['vila'];d.career.money+=trips[0].pay});
 await sync.sync();assert.equal(sync.state,'clean',sync.message);
 const last=(await a.read(owner))!;
 assert.ok(Math.abs(last.document.data.career.money-paid-1050-reward-trips[0].pay)<1e-8);
 assert.ok(last.document.data.career.owned.includes('cub'));
 const fake=structuredClone(last.document);fake.revision++;
 fake.data.career.completedFreights=5;fake.data.career.money+=reward;
 fake.data.career.garage.pop!.km=16;
 for(const action of [{kind:'freight'},{kind:'freight',delivery:job},{kind:'freight',delivery:{...job,id:crypto.randomUUID(),referenceKm:2}}]){
  await assert.rejects(a.commit(owner,last.cloudRevision!,fake,false,crypto.randomUUID(),action),RejectedProgress);
 }
 const restored=make(b,storage());
 await restored.takeover();await restored.sync({boot:true});
 assert.deepEqual(restored.local,last.document);
});

test('4341: retry a rejected ride after upgrading the server, keeping the original queue',async t=>{
 const seed=profileStore(storage(),null).read();
 seed.revision=4340;seed.data.career.money=100000;
 const {pg,owner,a,loseNextReply}=await cloudFixture(t,seed);
 async function migrate(file:string){
  await pg.exec('reset role');
  await pg.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  await pg.exec('set role authenticated');
 }
 await migrate('004_progress_rewards');
 const disk=storage(),store=profileStore(disk,owner);
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 function edit(fn:(d:ProgressData)=>void,job?:Job){const old=store.read();sync.record(old,store.update(fn),job)}
 edit(d=>{d.clothingDirt=.25;d.career.needs=normalizeNeeds({energy:50})});
 assert.equal(store.read().revision,4341);
 await sync.sync({inspect:true});assert.equal(sync.state,'conflict',sync.message);
 const pending=JSON.parse(disk.getItem(profileKey('cloud-request',owner))!);
 assert.equal(pending.document.revision,4341);
 await migrate('005_life_progress');
 await migrate('006_finance');
 await migrate('007_overdue_loans');
 await migrate('008_economy');
 loseNextReply();await sync.sync({inspect:true});assert.equal(sync.state,'failed',sync.message);
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const saved=(await a.read(owner))!;
 assert.equal(saved.document.revision,4341);assert.equal(saved.document.data.clothingDirt,.25);
 assert.equal(saved.cloudRevision,2);
 const forged=structuredClone(saved.document);forged.revision++;
 forged.data.career.homes=[6];
 await assert.rejects(a.commit(owner,2,forged,false,crypto.randomUUID(),{kind:'checkpoint'}),RejectedProgress);
 const document=store.update(d=>{d.career.homes=[6];d.career.money-=75000});
 disk.setItem(profileKey('cloud-request',owner),JSON.stringify({id:crypto.randomUUID(),origin:2,document,action:{kind:'fuel',liters:0}}));
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 edit(d=>{d.career.needs!.bag.water++;d.career.money-=4});
 edit(d=>{d.career.needs!.energy=0});
 edit(d=>{d.career.needs=normalizeNeeds({food:10,water:10});d.career.money-=1000;d.career.sleepHours=6});
 edit(d=>{Object.assign(d.career.garage.pop!,{color:'#ffffff',rimColor:'#aaaaaa',finish:'fosco'});d.career.money-=53.1});
 edit(d=>{d.career.garage.pop!.km=5});
 const job={vehicle:'pop',id:crypto.randomUUID(),referenceKm:5,load:0,profession:'taxi'} as Job;
 const reward=Math.round(freightPay(5,0,'pop')*1.25);
 edit(d=>{d.career.completedFreights=1;d.career.money+=reward},job);
 await sync.sync({inspect:true});assert.equal(sync.state,'clean',sync.message);
 const c=(await a.read(owner))!.document.data.career;
 assert.equal(c.money,23942.9+reward);assert.deepEqual(c.homes,[6]);assert.equal(c.sleepHours,6);
});

for(const [scenario,created,anonymous,eligible] of [
 ['original recipient','2027-01-01T19:25:06Z',false,true],
 ['last instant before midnight in Brasília','2027-01-02T02:59:59.999999Z',false,true],
 ['midnight in Brasília','2027-01-02T03:00:00Z',false,false],
 ['anonymous visitor','2027-01-02T02:00:00Z',true,false],
] as const)test('052: Tiger Sport New Year gift · '+scenario,async t=>{
 const seed=profileStore(storage(),null).read();
 seed.data.career.money=70000;
 const {pg,owner,a,deviceA}=await cloudFixture(t,seed,true);
 await pg.exec('reset role');
 await migrate050(pg);
 await pg.exec('alter table auth.users add column created_at timestamptz, add column is_anonymous boolean default false');
 await pg.query('update auth.users set created_at=$1, is_anonymous=$2',[created,anonymous]);
 await pg.exec(await readFile(new URL('../supabase/migrations/051_tiger660_new_year.sql',import.meta.url),'utf8'));
 const extend=await readFile(new URL('../supabase/migrations/052_tiger660_extend_deadline.sql',import.meta.url),'utf8');
 await pg.exec(extend);
 await pg.exec('set role authenticated');
 await assert.rejects(pg.query('select * from moto_private.tiger660_new_year'));
 const disk=storage(),store=profileStore(disk,owner);
 a.claimTiger660=async expected=>{
  const grant=await pg.query('select * from public.moto_claim_tiger660($1,$2)',[deviceA,expected]);
  return grant.rows.length?await a.read(owner):null;
 };
 const sync=new ProgressSync(owner,disk,a,()=>true);t.after(()=>sync.stop());
 await sync.sync({boot:true});
 assert.equal(sync.state,'clean',sync.message);
 assert.equal(sync.receivedTiger660,eligible);
 const first=store.read();
 assert.equal(first.data.career.money,70000);
 assert.equal(first.data.career.owned.includes('tiger660'),eligible);
 if(eligible){
  assert.deepEqual(first.data.career.garage.tiger660,{...factory(),km:0});
  sync.record(first,store.update(d=>sellVehicle(d.career as Career,'tiger660','pop')));
 }else{
  sync.record(first,store.update(d=>buyVehicle(d.career as Career,'tiger660')));
 }
 await sync.sync({inspect:true});
 assert.equal(sync.state,'clean',sync.message);
 // Reapplying the extension must never reset a consumed gift.
 await pg.exec('reset role');
 await pg.exec(extend);
 await pg.exec('set role authenticated');
 const next=new ProgressSync(owner,storage(),a,()=>true);t.after(()=>next.stop());
 await next.sync({boot:true});
 assert.equal(next.state,'clean',next.message);
 assert.equal(next.receivedTiger660,false);
 assert.equal(next.local?.data.career.owned.includes('tiger660'),!eligible);
 if(!eligible)assert.equal(next.local?.data.career.money,7010);
});
