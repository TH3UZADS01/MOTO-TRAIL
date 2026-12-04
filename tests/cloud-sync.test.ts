import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {ProgressSync,type SyncBackend} from '../src/cloud-sync';
import {LocalProgressStore,profileStore,progressKey,profileKey} from '../src/save-store';
import type {ProgressSave,ProgressData} from '../src/save-schema';
import type {Snapshot} from '../src/cloud-progress';
import {arrive,buyVehicle,type Career,type Job} from '../src/career';

const owner='pilot';
test('a failing cloud notification never reverses the outcome of a locally committed payment',()=>{
 const disk=storage(),game=new LocalProgressStore(disk,()=>{throw Error('Storage unavailable')});
 assert.equal(game.update(d=>{d.career.money+=500}).data.career.money,500);
 assert.equal(game.read().data.career.money,500);
});
function storage(){
 const entries=new Map<string,string>();
 return {entries,getItem:(k:string)=>entries.get(k)??null,setItem:(k:string,v:string)=>{entries.set(k,v)},removeItem:(k:string)=>{entries.delete(k)}};
}
function database(){
 const doc=profileStore(storage(),null).read();doc.data.career.money=150000;
 let head:Snapshot={document:doc,cloudRevision:1,linkedAt:new Date().toISOString()};
 const counts={reads:0,writes:0},fault={read:false,lost:false};
 const db:SyncBackend={
  read:async()=>{counts.reads++;if(fault.read)throw Error('Rede indisponível');return structuredClone(head)},
  commit:async(_,expected,doc)=>{
   counts.writes++;if(expected!==head.cloudRevision)return null;
   head={document:structuredClone(doc),cloudRevision:expected+1,linkedAt:new Date().toISOString()};
   if(fault.lost){fault.lost=false;throw Error('Conexão interrompida após gravação')}
   return structuredClone(head);
  },
 };
 return {db,counts,fault,head:()=>head};
}
function device(t:TestContext,db:SyncBackend,disk=storage()){
 let online=true;
 const sync=new ProgressSync(owner,disk,db,()=>online);
 const store=profileStore(disk,owner);
 t.after(()=>sync.stop());
 function change(edit:(data:ProgressData)=>void){
  const old=store.read();sync.record(old,store.update(edit));
 }
 return {disk,sync,change,disconnect(){online=false;sync.offline()},connect(){online=true}};
}

test('60s checkpoints skip idle saves and coalesce purchase and delivery into a single early upload',async t=>{
 t.mock.timers.enable({apis:['setInterval','setTimeout']});
 const server=database(),{sync,change}=device(t,server.db);
 await sync.sync({boot:true});sync.start();t.mock.timers.tick(60000);
 assert.deepEqual(server.counts,{reads:1,writes:0});
 change(d=>{d.nickname='Piloto'});t.mock.timers.tick(59999);assert.equal(server.counts.writes,0);
 t.mock.timers.tick(1);await sync.sync();assert.equal(server.counts.writes,1);
 const destination={name:'Vila do Ipê',x:1,z:2};
 const job:Job={id:'legitimate',vehicle:'pop',from:destination,to:destination,pay:500,name:'Carga',load:1,returning:false,pickup:false,session:'current'};
 change(d=>{
  const career:Career={...d.career,job:null,cooldowns:[]};
  buyVehicle(career,'cg150');career.job=job;
  assert.ok(arrive(career,job.id,destination,'current'));assert.equal(arrive(career,job.id,destination,'current'),'');
  const {job:temporary,cooldowns,...persistent}=career;d.career=persistent;
 });
 change(d=>{d.colors.cg150='#ab1234'});
 t.mock.timers.tick(1800);await sync.sync();
 assert.equal(server.counts.writes,2);assert.equal(server.head().document.data.career.completedFreights,1);
 assert.ok(server.head().document.data.career.owned.includes('cg150'));
 assert.equal('job' in server.head().document.data.career,false);
 await sync.sync();assert.equal(server.counts.writes,2);
});

test('fresh devices recover all fields, load failures never upload defaults, room recovery cannot replace a live save',async t=>{
 const server=database(),a=device(t,server.db);
 server.fault.read=true;await a.sync.sync({boot:true});assert.equal(a.sync.state,'failed');
 assert.equal(a.sync.local,undefined);assert.equal(server.counts.writes,0);
 server.fault.read=false;await a.sync.sync({boot:true});
 a.change(d=>{d.soloPosition={id:'pop',bx:10,bz:2,bh:1,x:10,z:2,side:1,walking:false};d.career.tanks={pop:2};d.explored=['Camping']});
 const first=a.sync.sync();assert.equal(first,a.sync.sync());await first;
 const b=device(t,server.db);await b.sync.sync({boot:true});assert.deepEqual(b.sync.local,a.sync.local);
 a.change(d=>{d.nickname='outra viagem'});await a.sync.sync();
 await b.sync.sync({inspect:true});assert.equal(b.sync.state,'incoming');assert.equal(b.sync.local?.data.nickname,undefined);
 const reopened=device(t,server.db,b.disk);await reopened.sync.sync({boot:true});
 assert.deepEqual(reopened.sync.local,server.head().document);
 assert.ok([...b.disk.entries.keys()].some(key=>key.includes('cloud-before-restore')));
});

test('concurrent branches cannot roll back spent money; preferences can be explicitly selected against the latest head',async t=>{
 const db=database(),a=device(t,db.db),b=device(t,db.db);
 await a.sync.sync({boot:true});await b.sync.sync({boot:true});
 a.change(d=>{d.nickname='A'});b.change(d=>{d.nickname='B'});await a.sync.sync();await b.sync.sync();
 assert.equal(b.sync.state,'conflict');await b.sync.sync({resolvePreferences:true});assert.equal(db.head().document.data.nickname,'B');
 const c=device(t,db.db);await c.sync.sync({boot:true});
 b.change(d=>{d.career.money-=499});c.change(d=>{d.career.money+=250});await b.sync.sync();await c.sync.sync();
 assert.equal(c.sync.state,'conflict');assert.equal(c.sync.canRestore,false);assert.throws(()=>c.sync.requestRestore());
 await c.sync.sync({resolvePreferences:true});assert.equal(db.head().document.data.career.money,149501);
});

test('offline purchases remain local across restarts and a lost write acknowledgment cannot pay twice',async t=>{
 const db=database(),a=device(t,db.db);await a.sync.sync({boot:true});
 a.change(d=>{d.career.money+=300;d.career.completedFreights=1});db.fault.lost=true;await a.sync.sync();
 assert.equal(a.sync.state,'failed');assert.equal(db.counts.writes,1);
 const b=device(t,db.db,a.disk);await b.sync.sync({boot:true});
 assert.equal(b.sync.state,'clean');assert.equal(db.counts.writes,1);
 b.disconnect();b.change(d=>{d.career.money-=20});await b.sync.sync();assert.equal(b.sync.state,'offline');
 const c=device(t,db.db,b.disk);await c.sync.sync({boot:true});
 assert.equal(c.sync.state,'conflict');assert.equal(c.sync.canRestore,false);
 assert.equal(c.sync.local!.data.career.money,150280);assert.equal(db.head().document.data.career.money,150300);
 assert.ok(b.disk.getItem(profileKey(progressKey,owner)));
});

test('failed initial reads back off at 5 and 10 seconds; recovery checks the head before any write',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:1000});
 const server=database(),a=device(t,server.db);
 server.fault.read=true;await a.sync.sync({boot:true});
 t.mock.timers.tick(4999);assert.equal(server.counts.reads,1);
 t.mock.timers.tick(2);await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(server.counts.reads,2);
 server.fault.read=false;
 t.mock.timers.tick(9999);assert.equal(server.counts.reads,2);
 t.mock.timers.tick(2);await a.sync.sync();
 assert.equal(server.counts.reads,3);assert.equal(a.sync.state,'incoming');assert.equal(server.counts.writes,0);
});

test('local changes made in flight survive the acknowledgment and upload as a subsequent revision',async t=>{
 const server=database();let release!:()=>void;
 const gate=new Promise<void>(r=>{release=r});
 const a=device(t,{read:server.db.read,commit:async(...args)=>{await gate;return server.db.commit(...args)}});
 await a.sync.sync({boot:true});a.change(d=>{d.nickname='Ana'});
 const write=a.sync.sync();a.change(d=>{d.dirt.pop=.3});release();await write;
 assert.equal(a.sync.state,'pending');assert.equal(server.head().document.data.dirt.pop,undefined);
 await a.sync.sync();assert.equal(server.head().document.data.dirt.pop,.3);assert.equal(server.counts.writes,2);
});
