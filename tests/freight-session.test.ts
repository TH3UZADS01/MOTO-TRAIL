import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {maintenanceFor} from '../src/maintenance';
import {prioritizeJob,acceptJob,arrive,carriedKg,loadCareer,offer,openCareer} from '../src/career';
import {destination} from '../src/adventures';
import {RideNetwork,WORLD} from '../src/network';
import {validState} from '../server/app.mjs';
import {RiderPosture} from '../src/rider-posture';
import {specials,villages} from '../src/map-layout';
import {Navigation} from '../src/navigation';
import {observeLocalCommits,progressKey as saveKey,setBootOwner,profileKey} from '../src/save-store';

const home=villages[0],farm=specials.find(site=>site.name==='Sítio do Milharal')!;
function browser(t:TestContext,locks?:unknown){
 const storage=()=>{
  const entries=new Map<string,string>();
  return {getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>entries.set(key,value),removeItem:(key:string)=>entries.delete(key)};
 };
 class Socket {
  static OPEN=1;
  readyState=1;
  onmessage?: (e:{data:string})=>void;
  onclose?:()=>void;
  onopen?:()=>void;
  sent:Record<string,unknown>[]=[];
  constructor(readonly url:string){}
  send(data:string){this.sent.push(JSON.parse(data))}
  close(){if(this.readyState===3)return;this.readyState=3;this.onclose?.()}
  receive(data:object){this.onmessage?.({data:JSON.stringify(data)})}
 }
 function set(name:string,value:unknown){
  const previous=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else Reflect.deleteProperty(globalThis,name)});
 }
 const windowEvents=new EventTarget();
 set('window',windowEvents);set('localStorage',storage());set('sessionStorage',storage());
 const connection={locks,onLine:true};
 set('navigator',connection);set('WebSocket',Socket);set('location',{protocol:'http:'});
 const socket=(network:RideNetwork)=>network.socket as unknown as Socket;
 const welcome=(network:RideNetwork,code:string,place=home,appearanceVersion?:number,customMirrors?:boolean)=>{
  const resuming=!!network.recovery;
  socket(network).onopen?.();
  socket(network).receive({type:'welcome',world:WORLD,code,instance:code+'-instance',reservationMs:300000,id:'rider',token:'session-token',
   appearanceVersion,customMirrors,trafficEnabled:true,trafficDensity:'medium',state:{x:place.x,z:place.z}});
  if(resuming)socket(network).receive({type:'resumed'});
 };
 return {socket,welcome,offline:()=>{connection.onLine=false;windowEvents.dispatchEvent(new Event('offline'))},
  storageEvent:()=>windowEvents.dispatchEvent(Object.assign(new Event('storage'),{key:saveKey}))};
}

test('out-of-order cloud receipt identifies the delivered job and the freight still on board',t=>{
 browser(t);
 setBootOwner('shared-route');
 t.after(()=>{observeLocalCommits();setBootOwner(null)});
 const store=openCareer();
 const large=offer('Caixa',home,farm,8,'pop'),medium=offer('Ferramentas',home,villages[1],2,'pop');
 store.changeNow(s=>{
  s.garage.pop!.box=true;
  acceptJob(s,large,store.freightSession);
  acceptJob(s,medium,store.freightSession);
 });
 let changes=0;
 store.onFreightChange(priority=>{if(priority)changes++});
 store.changeNow(s=>prioritizeJob(s,medium.id));
 assert.equal(destination(store.state)?.name,medium.to.name);
 store.changeNow(s=>prioritizeJob(s,large.id));
 assert.equal(changes,2);
 let recorded:string[]=[];
 observeLocalCommits((_old,_next,job)=>{
  if(job)recorded=[job.id,...(job.queued??[]).map(v=>v.id)];
 });
 assert.ok(pay(store,medium.id,medium.to));
 assert.deepEqual(recorded,[medium.id,large.id]);
 assert.equal(carriedKg(store.state.job,'pop'),8);
 assert.equal(store.verifyResumedFreight({id:large.id,pickup:false,kg:8},'pop'),null);
 assert.ok(pay(store,large.id,large.to));
 assert.deepEqual(recorded,[large.id]);
});

type Store=ReturnType<typeof openCareer>;
function contract(store:Store,from=home,to=farm){
 const job=offer('Documentos',from,to,1,'pop');
 store.changeNow(state=>acceptJob(state,job,store.freightSession));
 return job;
}
function pay(store:Store,id:string,at=home){
 let msg='';
 store.changeNow(state=>{msg=arrive(state,id,at,store.freightSession)});
 return msg;
}
const makeNetwork=(store:Store,welcome:ConstructorParameters<typeof RideNetwork>[0]['welcome']=()=>{},url='ws://trail.test/ws')=>new RideNetwork({
 sessionChanged:scope=>{store.switchFreightSession(scope)},recovery:value=>{if(value)store.interruptFreight()},
 welcome,ended:()=>{},players:()=>{},status:()=>{},horn:()=>{},
},url);

test('state sampling skips solo, throttled frames and congested sockets',t=>{
 const {socket,welcome}=browser(t);
 const network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 assert.equal(network.canSendState(1000),false);
 network.connect('create','Ana','pop');
 welcome(network,'PORTO010');
 assert.ok(network.canSendState(1000));
 network.send({vehicleId:'pop',x:0,y:0,z:0,heading:0,speed:0,pitch:0,lean:0,steer:0},1000);
 assert.equal(network.canSendState(1099),false);
 assert.ok(network.canSendState(1099,true));
 assert.ok(network.canSendState(1100));
 Object.assign(socket(network),{bufferedAmount:17000});
 assert.equal(network.canSendState(1100),false);
});

test('slow turns and full trail compression fit the room without changing local physics',t=>{
 const {socket,welcome}=browser(t);
 const network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','xt660r');welcome(network,'PORTO010');
 for(const direction of [-1,1]){
  const pose=new RiderPosture();
  for(let i=0;i<120;i++)pose.step(1/60,'xt660r',5,-.52*direction,1,0,true,0,0,0,0,direction);
  const original=pose.sideLean;
  const state={vehicleId:'xt660r',x:0,y:12,z:0,heading:1,speed:5,pitch:0,lean:-.52*direction,steer:direction} as const;
  for(const extra of [{pose},{frontCompression:.1725,rearCompression:.1725}]){
   assert.equal(validState({...state,...extra,sequence:1}),false);
   network.send({...state,...extra},1000,true);
   assert.equal(validState(socket(network).sent.at(-1)!.state),true);
  }
  assert.equal(pose.sideLean,original);
 }
});

test('queued snapshots bound outgoing poses and resume with current data, including older speed limits',t=>{
 const {socket,welcome}=browser(t);
 const network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','cg150');welcome(network,'PORTO010');
 const state={vehicleId:'cg150',x:0,y:12,z:0,heading:1,speed:155/3.6,pitch:0,lean:0,steer:0,burnoutSpeed:61} as const;
 for(let i=0;i<150;i++)network.send({...state,x:i},1000+i*100);
 const ws=socket(network),frames=ws.sent.filter(m=>m.type==='state');
 assert.ok(frames.length<=16&&frames.length>=8);
 assert.equal((frames[0].state as any).speed,40);
 assert.equal((frames[0].state as any).burnoutSpeed,50);
 assert.equal(state.speed,155/3.6);
 ws.receive({type:'snapshot',world:WORLD,players:[{id:'rider',connected:true,state:frames.at(-1)!.state}]});
 network.send({...state,x:200},16000);
 assert.equal((ws.sent.at(-1)!.state as any).x,200);
});

test('borrowed bike frames use a temporary key and never change the reconnect vehicle',t=>{
 const {socket,welcome}=browser(t),network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','pop');welcome(network,'PORTO010');
 const ws=socket(network),actions:string[]=[];
 network.loanChanged=e=>actions.push(e.action);
 network.borrow('owner');
 assert.deepEqual(ws.sent.at(-1),{type:'bikeLoan',action:'take',owner:'owner'});
 const state={vehicleId:'cg150',x:0,y:12,z:0,heading:1,speed:0,pitch:0,lean:0,steer:0} as const;
 ws.receive({type:'bikeLoan',action:'start',key:'temp',state});
 network.send(state,1000,true);
 assert.equal(ws.sent.at(-1)?.loanKey,'temp');
 assert.equal(network.session?.vehicleId,'pop');
 ws.receive({type:'bikeLoan',action:'end'});
 assert.deepEqual(ws.sent.at(-1),{type:'bikeLoan',action:'ack'});
 network.send({...state,vehicleId:'pop'},1200,true);
 assert.equal(ws.sent.at(-1)?.loanKey,undefined);
 assert.deepEqual(actions,['start','end']);
});

test('a transport drop retries automatically, and leaving cancels the next retry',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {socket,welcome}=browser(t),store=openCareer(),network=makeNetwork(store);
 network.connect('create','Ana','pop');welcome(network,'PORTO010');
 const job=contract(store);
 socket(network).close();
 assert.ok(network.retryScheduled);
 t.mock.timers.tick(600);
 assert.ok(network.connecting);
 welcome(network,'PORTO010');
 assert.equal(socket(network).sent[0].type,'resume');
 assert.equal(store.state.job?.id,job.id);
 assert.ok(network.connected);
 socket(network).close();network.leave();t.mock.timers.tick(30000);
 assert.equal(network.socket,undefined);
 assert.equal(network.retryScheduled,false);
});

test('appearance compatibility is negotiated on entry and resume without changing local clothing',t=>{
 const {socket,welcome}=browser(t);
 const network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','gsx750');
 welcome(network,'PORTO010');
 const state={vehicleId:'gsx750',x:0,y:12,z:0,heading:1,speed:0,pitch:0,lean:0,steer:0,
  femaleRider:true,jetHelmet:true,parts:{top:'redbull',pants:'baggy',shoes:'jordan',hair:'loose',backpack:'large'},
  riderColors:{top:123,shoeTrim:456}} as const;
 const original=structuredClone(state);
 network.send(state,1000,true);
 const legacy=socket(network).sent.at(-1)!.state;
 const {jetHelmet,...base}=original;
 assert.deepEqual(legacy,{...base,sequence:0,
  parts:{top:'original',pants:'original',shoes:'casual',backpack:'large'},riderColors:{top:123}});
 assert.deepEqual(state,original);
 socket(network).receive({type:'error',fatal:true,message:'Estado inválido.'});
 assert.equal(network.recovery?.message,'Estado inválido.');
 network.retry();
 welcome(network,'PORTO010',home,2);
 network.send(state,2000,true);
 assert.deepEqual(socket(network).sent.at(-1)!.state,{...original,sequence:0});
});

test('mirror support is independent of clothing and renegotiated on resume',t=>{
 const {socket,welcome}=browser(t);
 const network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','pop');
 welcome(network,'PORTO010',home,2);
 const state={vehicleId:'pop',x:0,y:0,z:0,heading:0,speed:0,pitch:0,lean:0,steer:0,mirrors:'none'} as const;
 for(const mirrors of ['none','cub','r1200gs'] as const){
  const local={...state,mirrors};
  network.send(local,1000,true);
  const sent=socket(network).sent.at(-1)!.state as typeof local;
  assert.equal(sent.mirrors,mirrors==='r1200gs'?mirrors:undefined);
  assert.equal(local.mirrors,mirrors);
 }
 socket(network).onclose?.();
 network.retry();
 welcome(network,'PORTO010',home,2,true);
 network.send(state,2000,true);
 assert.deepEqual(socket(network).sent.at(-1)!.state,{...state,sequence:0});
});

test('room occupancy counts only server-confirmed connected members and resets on recovery or leave',t=>{
 const {socket,welcome}=browser(t),counts:(number|undefined)[]=[];
 const network=new RideNetwork({
  roomPlayers:count=>counts.push(count),welcome:()=>{},ended:()=>{},players:()=>{},status:()=>{},horn:()=>{},
 },'ws://trail.test/ws');
 network.connect('create','Ana','pop');welcome(network,'PORTO010');
 const send=(members:object[])=>socket(network).receive({type:'snapshot',world:WORLD,players:members});
 const rider={id:'rider',connected:true,state:{}};
 send([rider]);
 assert.equal(counts.at(-1),1);
 send([rider,{id:'peer',connected:true,state:{}},{id:'reserved',connected:false,state:{}}]);
 assert.equal(counts.at(-1),2);
 send([rider,{id:'peer',connected:false,state:{}},{id:'reserved',connected:false,state:{}}]);
 assert.equal(counts.at(-1),1);
 send([{...rider,connected:false}]);
 assert.equal(counts.at(-1),undefined);
 network.leave();
 assert.equal(counts.at(-1),undefined);
});

test('Vila do Ipê and Sítio do Milharal pay for regular trips but cancel at both session boundaries',t=>{
 const {welcome}=browser(t),store=openCareer();
 const out=contract(store);
 assert.equal(pay(store,out.id,home),'');
 assert.match(pay(store,out.id,farm),/Serviço concluído/);
 const balance=store.state.money;
 const returning=contract(store,farm,home);
 const gps=new Navigation();
 gps.update(farm,destination(store.state),returning.id);
 assert.deepEqual(gps.goal,home);
 assert.ok(gps.path);
 const online=makeNetwork(store,()=>{
  assert.equal(store.state.job,null);
  assert.equal(carriedKg(store.state.job,'pop'),0);
  assert.equal(destination(store.state),undefined);
  gps.update(home,destination(store.state));
  assert.equal(gps.goal,null);
  assert.equal(gps.path,null);
  assert.equal(pay(store,returning.id,home),'');
 });
 online.connect('create','Ana','pop');welcome(online,'PORTO001');
 assert.equal(store.state.money,balance);
 const onlineOut=contract(store);
 assert.equal(pay(store,onlineOut.id,home),'');
 assert.match(pay(store,onlineOut.id,farm),/Serviço concluído/);
 const onlineBalance=store.state.money;
 const pending=contract(store,home,farm);
 online.leave();
 assert.equal(pay(store,pending.id,farm),'');
 assert.equal(store.state.money,onlineBalance);
 assert.equal(loadCareer().job,null);
});

test('a Cloud profile keeps Vila and Milharal cargo bound to the ride across room and account changes',t=>{
 const {welcome}=browser(t);
 const owner=crypto.randomUUID();setBootOwner(owner);t.after(()=>setBootOwner(null));
 const store=openCareer(),ride=makeNetwork(store);
 const job=contract(store,home,farm);
 ride.connect('create','Ana','pop');welcome(ride,'PORTO003',farm);
 assert.equal(store.state.job,null);assert.equal(pay(store,job.id,farm),'');
 const other=contract(store,farm,home);ride.leave();
 assert.equal(pay(store,other.id,home),'');assert.equal(store.state.money,0);
 const original=localStorage.getItem(profileKey(saveKey,owner));
 assert.ok(!original?.includes(job.id)&&!original?.includes(other.id));
 setBootOwner(crypto.randomUUID());
 const fresh=openCareer();assert.equal(fresh.state.job,null);assert.equal(fresh.state.money,0);
});

test('joining a room and changing servers invalidate the previous contract before welcome',t=>{
 const {welcome}=browser(t),store=openCareer();
 const solo=contract(store,farm,home),first=makeNetwork(store);
 first.connect('join','Ana','pop','PORTO001');welcome(first,'PORTO001');
 assert.equal(pay(store,solo.id),'');
 const online=contract(store,farm,home),oldSession=store.freightSession;
 const second=makeNetwork(store,()=>assert.equal(store.state.job,null),'ws://other-trail.test/ws');
 second.connect('join','Ana','pop','PORTO001');welcome(second,'PORTO001');
 assert.notEqual(store.freightSession,oldSession);
 assert.equal(pay(store,online.id),'');
 first.leave();second.leave();
});

test('031: resume just before five minutes preserves freight, position and maintenance',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000000});
 const {socket,welcome}=browser(t),store=openCareer();
 let pos:unknown;
 const network=makeNetwork(store,state=>{pos=state});
 network.connect('create','Ana','pop');welcome(network,'PORTO001',farm);
 const job=contract(store);
 store.changeNow(s=>{s.garage.pop!.maintenance={...maintenanceFor('pop'),batteryCharge:43}});
 socket(network).close();
 t.mock.timers.tick(299999);
 pos=null;
 network.retry();welcome(network,'PORTO001',farm);
 assert.equal(network.connected,true);
 assert.deepEqual(pos,{x:farm.x,z:farm.z});
 assert.equal(store.state.job?.id,job.id);
 assert.equal(store.state.garage.pop!.maintenance!.batteryCharge,43);
 network.leave();
});

test('manual retries preserve the contract until the room closes; only the player returns to solo',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {socket,welcome}=browser(t),store=openCareer(),network=makeNetwork(store);
 network.connect('create','Ana','pop');welcome(network,'PORTO001');
 const job=contract(store),original=store.freightSession;
 socket(network).close();
 const deadline=network.recovery!.deadline;
 network.retry();const attempt=socket(network);
 network.retry();assert.equal(socket(network),attempt);
 attempt.close();
 assert.equal(network.recovery!.deadline,deadline);
 assert.equal(network.connected,false);
 assert.equal(store.state.job?.id,job.id);
 network.retry();
 welcome(network,'PORTO001');
 assert.equal(store.freightSession,original);
 assert.equal(store.state.job?.id,job.id);
 socket(network).close();
 network.retry();
 socket(network).receive({type:'error',fatal:true,reason:'closed',message:'Sala encerrada'});
 assert.equal(network.recovery?.end,'closed');
 assert.equal(network.active,true);
 network.leave();assert.equal(network.active,false);
 assert.equal(store.state.job,null);
 assert.equal(pay(store,job.id,farm),'');
});

test('reload purges saved freight and storage events cannot restore it',t=>{
 const {storageEvent,welcome}=browser(t),old=openCareer(),network=makeNetwork(old);
 network.connect('create','Ana','pop');welcome(network,'PORTO001');
 const job=contract(old,farm,home);
 const stale=localStorage.getItem(saveKey)!;
 const store=openCareer();
 assert.equal(store.canceledOnLoad,true);
 assert.equal(loadCareer().job,null);
 const restored=makeNetwork(store,()=>assert.equal(store.state.job,null));
 restored.restore();welcome(restored,'PORTO001');
 localStorage.setItem(saveKey,stale);storageEvent();
 assert.equal(store.state.job,null);
 assert.equal(pay(store,job.id),'');
 const saved=JSON.parse(stale);
 saved.data.career.job={...job,session:'old-session'};
 localStorage.setItem(saveKey,JSON.stringify(saved));storageEvent();
 assert.equal(openCareer().canceledOnLoad,false);
 assert.equal(loadCareer().job,null);
 restored.leave();network.leave();
});

test('internet loss suspends rewards, keeps the vacancy, and cancels the freight exactly once at expiry',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
 const queued:(()=>void)[]=[];
 const {welcome,offline}=browser(t,{request:(_key:string,fn:()=>void)=>new Promise<void>(resolve=>queued.push(()=>{fn();resolve()}))});
 const store=openCareer(),network=makeNetwork(store);
 network.connect('join','Ana','pop','PORTO001');welcome(network,'PORTO001');
 const job=contract(store,home,farm),session=store.freightSession;
 const pending=store.changeFreight(session,s=>{arrive(s,job.id,farm,session)},()=>network.connected);
 offline();
 assert.equal(network.recovery?.cause,'offline');
 assert.equal(network.recovery?.deadline,1_300_000);
 assert.equal(network.active,true);
 assert.equal(network.connected,false);
 const suspended=store.changeFreight(session,s=>{arrive(s,job.id,farm,session)},()=>network.connected);
 queued.shift()!();queued.shift()!();
 assert.deepEqual(await Promise.all([pending,suspended]),[false,false]);
 t.mock.timers.tick(299999);
 assert.equal(store.state.job?.id,job.id);
 t.mock.timers.tick(1);
 assert.equal(network.recovery?.end,'expired');
 assert.equal(store.state.job,null);
 assert.equal(store.state.money,0);
 network.retry();assert.equal(network.socket,undefined);
 network.leave();
});

test('an unresponsive room pauses a rider without freight; a queued payment cannot survive even a successful reconnect',async t=>{
 const queued:(()=>void)[]=[];
 const {socket,welcome}=browser(t,{request:(_key:string,fn:()=>void)=>new Promise<void>(resolve=>queued.push(()=>{fn();resolve()}))});
 const clock=t.mock.method(performance,'now',()=>now);
 let now=100;
 t.mock.timers.enable({apis:['setTimeout']});
 const store=openCareer(),network=makeNetwork(store);
 network.connect('join','Ana','pop','PORTO001');welcome(network,'PORTO001');
 now+=15000;t.mock.timers.tick(15000);
 assert.equal(network.recovery?.cause,'timeout');
 assert.equal(store.state.job,null);
 network.retry();welcome(network,'PORTO001');
 const job=contract(store),session=store.freightSession;
 const pending=store.changeFreight(session,s=>{arrive(s,job.id,farm,session)},()=>network.connected);
 socket(network).close();network.retry();welcome(network,'PORTO001');
 queued.shift()!();
 assert.equal(await pending,false);
 assert.equal(pay(store,job.id,farm).startsWith('Serviço concluído'),true);
 assert.equal(pay(store,job.id,farm),'');
 network.leave();clock.mock.restore();
});

test('queued acceptance and payment cannot cross a session change or pay twice',async t=>{
 const queued:(()=>void)[]=[];
 browser(t,{request:(_key:string,fn:()=>void)=>new Promise<void>(resolve=>queued.push(()=>{fn();resolve()}))});
 const store=openCareer(),job=contract(store,farm,home),session=store.freightSession;
 const stale=structuredClone(store.state);
 assert.equal(arrive(stale,job.id,home,'different-session'),'');
 const pending=store.changeFreight(session,state=>{arrive(state,job.id,home,session)});
 store.switchFreightSession('room-a');
 queued.shift()!();
 assert.equal(await pending,false);
 const unaccepted=offer('Documentos',home,farm,1,'pop');
 const acceptance=store.changeFreight(store.freightSession,state=>acceptJob(state,unaccepted,store.freightSession));
 store.switchFreightSession('solo');queued.shift()!();
 assert.equal(await acceptance,false);
 assert.equal(store.state.money,0);
 const valid=contract(store,farm,home),current=store.freightSession;
 const staleSave=localStorage.getItem(saveKey)!;
 const messages:string[]=[];
 const complete=()=>store.changeFreight(current,state=>{messages.push(arrive(state,valid.id,home,current))});
 const first=complete(),second=complete();
 queued.shift()!();
 const balance=store.state.money;
 const replay=JSON.parse(staleSave);
 replay.data.career.money=balance;
 replay.data.career.job=valid;
 localStorage.setItem(saveKey,JSON.stringify(replay));
 queued.shift()!();
 await Promise.all([first,second]);
 assert.equal(messages.filter(Boolean).length,1);
 assert.equal(store.state.money,balance);
});

test('the room checkpoint validates live cargo and cannot bring back a paid or canceled contract',t=>{
 browser(t);
 const store=openCareer();
 store.switchFreightSession('room');
 const job=contract(store);
 const checkpoint={id:job.id,pickup:false,kg:carriedKg(store.state.job,'pop')};
 assert.equal(store.verifyResumedFreight(checkpoint,'pop'),null);
 assert.match(pay(store,job.id,farm),/Serviço concluído/);
 const balance=store.state.money;
 assert.equal(store.verifyResumedFreight(checkpoint,'pop'),null);
 assert.equal(store.state.job,null);
 assert.equal(pay(store,job.id,farm),'');
 const next=contract(store);
 assert.equal(store.verifyResumedFreight(checkpoint,'pop')?.id,next.id);
 assert.equal(store.state.job,null);
 assert.equal(store.state.money,balance);
});

test('an old socket still closing after four attempts does not strand the rider',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {socket,welcome}=browser(t),network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','pop');welcome(network,'PORTO010');
 socket(network).close();
 const deadline=network.recovery!.deadline;
 for(const delay of [600,2000,5000,10000]){
  t.mock.timers.tick(delay);
  assert.ok(network.connecting);
  socket(network).receive({type:'error',fatal:true,reason:'busy',message:'A conexão anterior ainda está encerrando.'});
  assert.equal(network.recovery!.deadline,deadline);
 }
 assert.ok(network.retryScheduled);
 t.mock.timers.tick(15000);
 assert.ok(network.connecting);
 welcome(network,'PORTO010');
 assert.ok(network.connected);
});

test('late browser timers let queued snapshots arrive before declaring a timeout',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let now=100;
 t.mock.method(performance,'now',()=>now);
 const {socket,welcome}=browser(t),network=makeNetwork(openCareer());
 t.after(()=>network.leave());
 network.connect('create','Ana','pop');welcome(network,'PORTO010');
 now+=18000;t.mock.timers.tick(15000);
 assert.ok(network.connected);
 socket(network).receive({type:'snapshot',world:WORLD,players:[],at:Date.now()});
 now+=750;t.mock.timers.tick(750);
 assert.ok(network.connected);
 now+=18000;t.mock.timers.tick(15000);
 now+=750;t.mock.timers.tick(750);
 assert.equal(network.recovery?.cause,'timeout');
});
