import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {ProgressSync,type SyncBackend} from '../src/cloud-sync';
import {LocalProgressStore,profileStore,progressKey,profileKey} from '../src/save-store';
import type {ProgressSave,ProgressData} from '../src/save-schema';
import {RejectedProgress,type Snapshot} from '../src/cloud-progress';
import {buyVehicle,type Career} from '../src/career';
import {initial} from '../src/finance';
import {operationBetween,type PendingOperation} from '../src/cloud-operations';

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

test('a rejected recovery keeps the actual error and both saves until an explicit retry',async t=>{
 const {db,head}=database();
 const {sync,change,disk}=device(t,db);
 await sync.sync({boot:true});
 const remote=head();
 change(d=>{d.nickname='Local'});
 const local=sync.local!;
 db.replace=async()=>{throw new RejectedProgress('Histórico recusado')};
 await assert.rejects(sync.resolve('local',local,remote),RejectedProgress);
 sync.stop();
 const reopened=device(t,db,disk).sync;
 await reopened.sync({boot:true});
 assert.equal(reopened.state,'conflict');
 assert.equal(reopened.message,'Histórico recusado');
 assert.deepEqual(reopened.local,local);
 assert.deepEqual(head(),remote);
 db.replace=(id,rev,doc)=>db.commit(id,rev,doc,false,'retry',{kind:'checkpoint'});
 await reopened.resolve('local',local,remote);
 assert.equal(reopened.state,'clean');
 assert.deepEqual(head().document,local);
});

test('a lost reply is distinguished from an unchanged server without replaying the choice',async t=>{
 for(const committed of [false,true]){
  const {db,head,counts}=database();
  const {sync,change}=device(t,db);
  await sync.sync({boot:true});
  const remote=head();
  change(d=>{d.nickname='Local'});
  const local=sync.local!;
  db.replace=async(id,rev,doc)=>{
   if(committed)await db.commit(id,rev,doc,false,'once',{kind:'checkpoint'});
   throw Error('Sem conexão');
  };
  await assert.rejects(sync.resolve('local',local,remote),/Sem conexão/);
  await sync.sync({inspect:true});
  assert.equal(sync.state,committed?'clean':'conflict');
  if(!committed)assert.match(sync.message,/versão anterior/);
  assert.deepEqual(sync.local,local);
  assert.equal(counts.writes,Number(committed));
 }
});

test('Pix settles only a confirmed bank change, preserves the next autosave and never resends offline',async t=>{
 const server=database(),doc=server.head().document;
 doc.data.career.finance=initial(doc.data.career);
 let calls=0;
 server.db.pix=async(expected,id,request)=>{
  assert.equal(request.mode,'open');
  assert.equal(expected,1);
  calls++;
  const row=server.head();
  row.document.revision++;row.cloudRevision=2;
  row.document.data.career.finance!.bank=2500;
  return {row,info:{key:'MT-1234567890ABCDEF',name:null,limit:2500,delta:2500,history:[]}};
 };
 const a=device(t,server.db);
 await a.sync.sync({boot:true});
 await a.sync.pix({mode:'open'});
 assert.equal(a.sync.local?.data.career.finance?.bank,2500);
 assert.equal(a.sync.state,'clean');
 a.change(d=>{d.nickname='Depois do Pix'});
 await a.sync.sync();
 assert.equal(server.counts.writes,1);
 assert.equal(server.head().document.data.career.finance?.bank,2500);
 a.disconnect();
 await assert.rejects(a.sync.pix({mode:'send',key:'MT-1234567890ABCDEF',cents:1}));
 assert.equal(calls,1);
});

test('fractional currency noise never masks a real cent or a fuel rescue',()=>{
 const before=profileStore(storage(),null).read(),after=structuredClone(before);
 before.data.career.money=50.00000000001;after.data.career.money=50;
 before.data.career.tanks={pop:0};after.data.career.tanks={pop:0};
 assert.equal(operationBetween(before,after).kind,'checkpoint');
 after.data.career.tanks.pop=.7;
 assert.deepEqual(operationBetween(before,after),{kind:'rescue',bike:'pop'});
 after.data.career.money=49.99;after.data.career.tanks.pop=.001;
 assert.deepEqual(operationBetween(before,after),{kind:'fuel',bike:'pop',liters:1/700});
});

test('an old zero-litre journal entry retains its ID and the next real refill stays payable',async t=>{
 const server=database(),disk=storage(),base=server.head().document;
 base.data.career.money=100.00000000001;base.data.career.tanks={pop:1};
 const ride=structuredClone(base);ride.revision++;ride.data.career.money=100;ride.data.career.tanks!.pop=.6;
 const refill=structuredClone(ride);refill.revision++;refill.data.career.money=93;refill.data.career.tanks!.pop=1.6;
 const ops:PendingOperation[]=[
  {origin:1,id:crypto.randomUUID(),action:{kind:'fuel',bike:'pop',liters:0},document:ride},
  {origin:1,id:crypto.randomUUID(),action:{kind:'fuel',bike:'pop',liters:1},document:refill},
 ];
 disk.setItem(profileKey('cloud-confirmed',owner),JSON.stringify(server.head()));
 disk.setItem(profileKey('cloud-operations',owner),JSON.stringify(ops));
 disk.setItem(profileKey(progressKey,owner),JSON.stringify(refill));
 const sent:unknown[]=[];
 const {sync}=device(t,{...server.db,async commit(...args){
  sent.push([args[4],args[5]]);return server.db.commit(...args);
 }},disk);
 await sync.sync({boot:true});
 assert.equal(sync.state,'clean',sync.message);
 assert.deepEqual(sent,[[ops[0].id,{kind:'checkpoint'}],[ops[1].id,ops[1].action]]);
 assert.equal(disk.getItem(profileKey('cloud-operations',owner)),null);
 assert.deepEqual(server.head().document,refill);
});

test('cloud checkpoints skip idle saves and send changes promptly in order',async t=>{
 t.mock.timers.enable({apis:['setInterval','setTimeout']});
 const server=database(),{sync,change}=device(t,server.db);
 await sync.sync({boot:true});sync.start();t.mock.timers.tick(60000);
 assert.deepEqual(server.counts,{reads:1,writes:0});
 change(d=>{d.nickname='Piloto'});t.mock.timers.tick(1799);assert.equal(server.counts.writes,0);
 t.mock.timers.tick(1);await sync.sync();assert.equal(server.counts.writes,1);
 change(d=>buyVehicle(d.career as Career,'cg150'));
 change(d=>{d.colors.cg150='#ab1234'});
 t.mock.timers.tick(1800);await sync.sync();
 assert.equal(server.counts.writes,3);
 assert.ok(server.head().document.data.career.owned.includes('cg150'));
 assert.equal('job' in server.head().document.data.career,false);
 await sync.sync();assert.equal(server.counts.writes,3);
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
 b.disconnect();b.change(d=>buyVehicle(d.career as Career,'caloi'));await b.sync.sync();assert.equal(b.sync.state,'offline');
 const c=device(t,db.db,b.disk);await c.sync.sync({boot:true});
 assert.equal(c.sync.state,'clean');assert.ok(c.sync.canRestore);
 assert.equal(c.sync.local!.data.career.money,147822);assert.deepEqual(c.sync.local,db.head().document);
 assert.equal(c.disk.getItem(profileKey('cloud-operations',owner)),null);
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
