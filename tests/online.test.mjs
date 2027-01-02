import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createGameServer,WORLD,validState} from '../server/app.mjs';
import {roomAssistance} from '../server/assistance.mjs';
import {dayMs,startTime} from '../src/world-time.mjs';
import {buildTrafficRoute,TrafficSimulation} from '../server/traffic-core.mjs';
const origin='http://127.0.0.1:5173';
const state=(x,sequence=0)=>({vehicleId:'cub',x,y:12,z:0,heading:1,speed:9,pitch:.05,lean:.1,steer:.2,sequence});
test('rider selection supports older clients and only accepts booleans',()=>{
 assert.ok(validState({...state(0),fullFace:true,stormHelmet:true}));
 assert.equal(validState({...state(0),jetHelmet:true,stormHelmet:true}),false);
 assert.equal(validState({...state(0),fullFace:true,stormHelmet:'true'}),false);
 assert.ok(validState({...state(0),registration:'BRA2E19'}));
 assert.ok(validState({...state(0),finish:'cromado',kit:{gps:'on',wheel:'#137ab2',lamp:'white'}}));
 assert.equal(validState({...state(0),kit:{wheels:'unknown'}}),false);
 assert.equal(validState({...state(0),kit:{motor:100}}),false);
 assert.ok(validState({...state(0),barAngle:-.32}));
 assert.equal(validState({...state(0),barAngle:1.2}),false);
 assert.equal(validState({...state(0),clutchLever:1.1}),false);
 assert.equal(validState({...state(0),frontBrake:-.1}),false);
 for(const registration of ['ABC1234','invalid',{},'BRA2E19!'])assert.equal(validState({...state(0),registration}),false);
 for(const femaleRider of [true,false,undefined])assert.ok(validState({...state(0),femaleRider}));
 assert.equal(validState({...state(0),femaleRider:'false'}),false);
 assert.equal(validState({...state(0),trailHelmet:'yes'}),false);
 assert.equal(validState({...state(0),trailHelmet:true,fullFace:true}),false);
 assert.ok(validState({...state(0),jetHelmet:true}));
 assert.ok(validState({...state(0),femaleRider:true,parts:{hair:'loose'}}));
 assert.ok(!validState({...state(0),parts:{hair:'unknown'}}));
 assert.ok(validState({...state(0),parts:{shoes:'airforce'},riderColors:{shoes:0xffffff,shoeTrim:0}}));
 assert.ok(!validState({...state(0),parts:{top:'airforce'}}));
 assert.ok(validState({...state(0),parts:{top:'moletom'}}));
 assert.ok(validState({...state(0),parts:{top:'couro'}}));
 assert.ok(!validState({...state(0),parts:{pants:'couro'}}));
 assert.ok(!validState({...state(0),parts:{pants:'moletom'}}));
 assert.ok(validState({...state(0),parts:{top:'redbull',pants:'baggy',shoes:'jordan'}}));
 assert.ok(!validState({...state(0),parts:{top:'jordan',shoes:'redbull'}}));
 assert.ok(!validState({...state(0),riderColors:{shoeTrim:0x1000000}}));
 assert.equal(validState({...state(0),jetHelmet:'yes'}),false);
 assert.equal(validState({...state(0),jetHelmet:true,trailHelmet:true}),false);
 assert.equal(validState({...state(0),jetHelmet:true,fullFace:true}),false);
 for(const parts of [{top:'unknown'},{backpack:'invalid'},{shoes:4},{extra:'cria'},[]])assert.ok(!validState({...state(0),parts}));
 for(const invalid of [{skinTone:4},{skinTone:-1},{skinTone:'1'},{skinTone:1.2},{finish:'bad'},{clothingDirt:1.1},{rimColor:'#red'},{boxColor:5}])assert.ok(!validState({...state(0),...invalid}));
 for(const riderColors of [{top:-1},{shell:0x1000000},{decal:'red'},{extra:1},[],null])assert.ok(!validState({...state(0),riderColors}));
 for(const outfit of ['original','cria','trilheiro','viajeiro','esportivo','casual','motoboy'])assert.ok(validState({...state(0),outfit}));
 for(const outfit of ['toString','unknown',1,null])assert.equal(validState({...state(0),outfit}),false);
});
test('network accepts each engine at its own cutoff',()=>{
 for(const [vehicleId,rpm] of Object.entries({yz450f:9500,crf450r:9500,biz:8500,r15:11000,xj6:11500,harley:6200,sahara:8500,cg150:9500,pop:8500,cub:9200,urban:10000,caloi:6500})){
  assert.ok(validState({...state(0),vehicleId,rpm}));
  assert.equal(validState({...state(0),vehicleId,rpm:rpm+1}),false);
 }
});
async function client(port, autoConfirm=true){const ws=new WebSocket(`ws://127.0.0.1:${port}/ws`,{origin});const messages=[];let resuming=false;ws.on('message',data=>{const m=JSON.parse(data.toString());if(autoConfirm&&m.type==='reservation'){resuming=true;ws.send(JSON.stringify({type:'resumeConfirm'}))}if(autoConfirm&&resuming&&m.type==='welcome')ws.send(JSON.stringify({type:'resumeReady'}));messages.push(m)});await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject)});return {ws,messages,send:m=>ws.send(JSON.stringify(m)),wait:async predicate=>{const deadline=Date.now()+5000;while(Date.now()<deadline){const index=messages.findIndex(predicate);if(index>=0)return messages.splice(index,1)[0];await new Promise(r=>setTimeout(r,10))}throw new Error('Timed out waiting for server message')}}}
const hello=(type,name,extra={})=>({type,name,world:WORLD,vehicleId:'pop',...extra});

test('Camp: two seats, shared grill, concurrent meals and a five-minute reservation',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-camp-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const clients=[];
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 t.after(async()=>{for(const c of clients)c.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 const {port}=await game.listen(0);
 const open=async()=>{const c=await client(port);clients.push(c);return c};
 const a=await open();a.send(hello('create','Ana',{trafficEnabled:false}));
 const host=await a.wait(m=>m.type==='welcome');assert.equal(host.campVersion,1);
 const b=await open();b.send(hello('join','Beto',{code:host.code}));
 const guest=await b.wait(m=>m.type==='welcome');
 const walk=c=>c.send({type:'state',state:{...state(-310),vehicleId:'pop',speed:0,
  walker:{x:-305,y:12,z:16,heading:0,blend:1,side:1,phase:0,stride:0,hold:0}}});
 walk(a);walk(b);
 const send=(c,seq,op)=>{c.send({type:'camp',op,seq});return c.wait(m=>m.type==='campResult'&&m.seq===seq)};
 const snapshot=(c,check)=>c.wait(m=>m.type==='snapshot'&&check(m.camps));
 const pitch={action:'pitch',x:-305,y:12,z:19};
 assert.ok(!(await send(a,1,pitch)).error);
 const {id}=(await snapshot(b,l=>l?.length===1)).camps[0];
 assert.ok((await send(a,2,pitch)).error);
 assert.ok((await send(b,1,{action:'pack',id})).error);
 await send(a,3,{action:'sit',id});await send(b,2,{action:'sit',id});
 await snapshot(a,l=>l?.[0]?.seats.includes(host.id)&&l[0].seats.includes(guest.id));
 const put={action:'put',id,item:'picanha'};
 const first=await send(a,4,put);assert.equal(first.spent,'picanha');
 assert.deepEqual(await send(a,4,put),first);
 const piece=(await snapshot(b,l=>l?.[0]?.pieces.length===1)).camps[0].pieces[0].id;
 now+=12000;assert.ok(!(await send(b,3,{action:'turn',id,piece})).error);
 now+=12000;const eat={action:'eat',id,piece};
 const results=await Promise.all([send(a,5,eat),send(b,4,eat)]);
 assert.equal(results.filter(m=>m.ate==='no ponto').length,1);
 assert.equal(results.filter(m=>m.error).length,1);
 const next=await send(a,6,put);assert.equal(next.spent,'picanha');
 a.ws.terminate();
 await b.wait(m=>m.type==='snapshot'&&!m.camps.length&&m.players.some(p=>p.id===host.id&&!p.connected));
 now+=299000;
 const back=await open();back.send(hello('resume','Ana',{code:host.code,id:host.id,instance:host.instance,token:host.token}));
 assert.equal((await back.wait(m=>m.type==='welcome')).campReceipt.seq,6);
 await back.wait(m=>m.type==='resumed');
 const restored=(await snapshot(back,l=>l?.[0]?.id===id)).camps[0];
 assert.equal(restored.pieces.length,1);assert.equal(restored.pieces[0].start,now-299000);
 assert.deepEqual(await send(back,6,put),next);
 back.send({type:'leave'});
 await b.wait(m=>m.type==='snapshot'&&m.players.length===1&&!m.camps.length);
});

test('Sunday room shares the two personal records and retains them after reconnect and closure',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-motocross-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const clients=[];
 let now=3*dayMs-startTime+60_000;
 t.mock.method(Date,'now',()=>now);
 t.after(async()=>{
  for(const c of clients)c.ws.terminate();
  await game.close();
  rmSync(dir,{recursive:true,force:true});
 });
 const {port}=await game.listen(0);
 const open=async()=>{const c=await client(port);clients.push(c);return c};
 const a=await open();
 a.send(hello('create','Ana',{trafficEnabled:false}));
 const host=await a.wait(m=>m.type==='welcome');
 const b=await open();
 b.send(hello('join','Beto',{code:host.code}));
 const guest=await b.wait(m=>m.type==='welcome');
 assert.equal(host.motocrossVersion,1);
 assert.equal(host.motocrossTiming,2);
 const aKey=crypto.randomUUID(),bKey=crypto.randomUUID();
 a.send({type:'motocrossEnter',key:aKey});
 b.send({type:'motocrossEnter',key:bKey});
 assert.ok((await a.wait(m=>m.type==='motocrossEntered')).accepted);
 assert.ok((await b.wait(m=>m.type==='motocrossEntered')).accepted);
 now+=190000;
 a.send({type:'motocrossLap',ms:109000});
 b.send({type:'motocrossLap',ms:111950});
 const board=m=>m.type==='snapshot'&&m.motocross?.list.map(r=>r.ms).join(',')==='109000,111950';
 const visible=await a.wait(board);
 assert.ok(!JSON.stringify(visible).includes(aKey)&&!JSON.stringify(visible).includes(bKey));
 await b.wait(board);
 b.ws.terminate();
 await a.wait(m=>board(m)&&m.players.some(p=>p.id===guest.id&&!p.connected));
 const back=await open();
 back.send(hello('resume','Beto',{code:guest.code,id:guest.id,instance:guest.instance,token:guest.token}));
 await back.wait(m=>m.type==='resumed');
 await back.wait(board);
 now=4*dayMs-startTime;
 const claim=await open();
 claim.send({type:'motocrossResult',room:host.instance,day:3,key:bKey});
 const settled=await claim.wait(m=>m.type==='motocrossResult');
 assert.equal(settled.result.rank,2);
 assert.deepEqual(settled.result.winner,{day:3,name:'Ana',ms:109000});
});

test('leather jacket replicates the outfit ID, with a fallback for an old client',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-jacket-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const clients=[];
 t.after(async()=>{
  for(const c of clients)c.ws.terminate();
  await game.close();
  rmSync(dir,{recursive:true,force:true});
 });
 const {port}=await game.listen(0);
 const open=async()=>{const c=await client(port);clients.push(c);return c};
 const wearer=await open(),friend=await open(),legacy=await open();
 wearer.send(hello('create','Ana',{expeditionJacket:true,trafficEnabled:false}));
 const {id,code}=await wearer.wait(m=>m.type==='welcome');
 friend.send(hello('join','Lua',{code,expeditionJacket:true}));
 legacy.send(hello('join','Leo',{code,appearanceVersion:2}));
 await friend.wait(m=>m.type==='welcome');
 await legacy.wait(m=>m.type==='welcome');
 wearer.send({type:'state',state:{...state(-310),vehicleId:'pop',parts:{top:'couro'},speed:0}});
 const wearerState=m=>m.players?.find(p=>p.id===id)?.state;
 const modern=await friend.wait(m=>wearerState(m)?.parts?.top==='couro');
 const old=await legacy.wait(m=>wearerState(m)?.parts?.top==='original');
 assert.deepEqual(wearerState(modern).parts,{top:'couro'});
 assert.deepEqual(wearerState(old).parts,{top:'original'});
});

test('assistance enforces distance, engine, donor charge, expiration and rate limits',()=>{
 const events=[];
 const api=roomAssistance((socket,event)=>{if(socket)events.push({...event,socket})});
 const rider=(id,x,rpm)=>({id,name:id,socket:id,state:{...state(x),vehicleId:'r15',speed:0,rpm}});
 const a=rider('a',0,0),b=rider('b',5,1400),room={members:new Map([[a.id,a],[b.id,b]])};
 api.init(a,{assistVersion:1});api.init(b,{assistVersion:1});
 const now=100000;
 const ask=(at,donor='donor')=>{
  api.frame(a,{battery:'low',forward:false,move:false,pushing:false},at);
  api.frame(b,{battery:donor,forward:false,move:false,pushing:false},at);
  api.command(room,a,{action:'request',kind:'jump',peer:b.id},at);
  return events.at(-1);
 };
 assert.match(ask(now).message,/4 m/);b.state.x=3;
 assert.match(ask(now+1,'ok').message,/bateria/);
 b.state.rpm=0;assert.match(ask(now+2).message,/motor/);
 b.state.rpm=1400;assert.match(ask(now+3).message,/três pedidos/);
 const expired=ask(now+61000);assert.equal(expired.phase,'pending');
 api.tick(room,now+76000);assert.match(events.at(-1).message,/expirou/);
 const denied=ask(now+77000);
 api.command(room,b,{action:'decline',id:denied.id},now+77001);
 assert.match(events.at(-1).message,/recusado/);
 const valid=ask(now+78000);api.command(room,b,{action:'accept',id:valid.id},now+78000);
 for(let t=1000;t<=5000;t+=1000){
  api.frame(a,{battery:'low',forward:false,move:false,pushing:false},now+78000+t);
  api.frame(b,{battery:'donor',forward:false,move:false,pushing:false},now+78000+t);
  api.tick(room,now+78000+t);
 }
 assert.equal(a.batteryReceipt.role,'receive');assert.equal(b.batteryReceipt.role,'donate');
 for(const p of [a,b])api.command(room,p,{action:'ack',id:valid.id},now+83500);
 assert.match(ask(now+123000).message,/dois minutos/);
 const moved=ask(now+204000);
 assert.equal(moved.phase,'pending');
 api.command(room,b,{action:'accept',id:moved.id},now+204000);
 api.frame(b,{battery:'donor',move:true,forward:true,pushing:false},now+204100);
 api.tick(room,now+204100);
 assert.match(events.at(-1).message,/paradas/);
 assert.equal(a.batteryReceipt,undefined);
});

test('two sockets consent to jump and push, cancel on reconnect and keep old clients compatible',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-assist-')), game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),connections=[];
 async function open(){const c=await client(port);connections.push(c.ws);return c}
 t.after(async()=>{for(const ws of connections)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 const a=await open();let b=await open();const old=await open();
 a.send(hello('create','Ana',{trafficEnabled:false,assistVersion:1,vehicleId:'r15'}));
 const w=await a.wait(m=>m.type==='welcome');
 b.send(hello('join','Beto',{code:w.code,assistVersion:1,vehicleId:'r15'}));
 const v=await b.wait(m=>m.type==='welcome');
 old.send(hello('join','Antigo',{code:w.code}));const legacy=await old.wait(m=>m.type==='welcome');
 assert.equal(w.assistanceVersion,1);assert.equal(w.reservationMs,300000);
 const assist=(c,phase)=>c.wait(m=>m.type==='assist'&&m.phase===phase);
 const action=(c,obj)=>c.send({type:'assist',...obj});
 const bike=(x,rpm=0,walker)=>({...state(x),vehicleId:'r15',speed:0,heading:1,rpm,walker});
 const walk=x=>({x,y:12,z:0,heading:1,blend:1,side:1,phase:0,stride:1,hold:1});
 let seq=0,mode='jump',receiverVehicle='r15';
 let donorReady=true;
 const sendFrames=()=>{
  const sequence=++seq;
  if(a.ws.readyState===1)a.send({type:'state',
   state:{...bike(-310,0,mode==='push'?walk(-309.4):undefined),sequence,vehicleId:receiverVehicle,
    mechanical:{crank:.4,roughness:.6,misfire:.8,lightStrength:.25}},
   assistance:{battery:'low',forward:mode==='push',move:false,pushing:mode==='push'}});
  if(donorReady&&b.ws.readyState===1)b.send({type:'state',state:{...bike(-308,mode==='jump'?1500:0,mode==='push'?walk(-311):undefined),sequence},
   assistance:{battery:'donor',forward:mode==='push',move:false,pushing:false}});
 };
 const timer=setInterval(sendFrames,140);t.after(()=>clearInterval(timer));
 sendFrames();
 const snapshots=await old.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===w.id&&p.state.mechanical));
 const remote=snapshots.players.find(p=>p.id===w.id).state;
 assert.deepEqual(remote.mechanical,{crank:.4,roughness:.6,misfire:.8,lightStrength:.25});
 assert.ok(!JSON.stringify(snapshots).includes('"battery"'));
 assert.ok(!validState({...state(0),mechanical:{...remote.mechanical,crank:1.1}}));
 action(a,{action:'request',kind:'jump',peer:legacy.id});await assist(a,'notice');
 action(a,{action:'request',kind:'jump',peer:v.id});
 let request=await assist(b,'pending');await assist(a,'pending');
 action(b,{action:'accept',id:request.id});await assist(a,'active');await assist(b,'active');
 donorReady=false;
 b.ws.terminate();
 assert.match((await assist(a,'end')).message,/saiu/);
 b=await open();
 b.send(hello('resume','Beto',{assistVersion:1,vehicleId:'r15',code:w.code,id:v.id,instance:v.instance,token:v.token}));
 await b.wait(m=>m.type==='resumed');donorReady=true;sendFrames();
 const resumedSequence=seq;
 await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===v.id&&p.connected&&p.state.sequence>=resumedSequence));
 action(a,{action:'request',kind:'jump',peer:v.id});request=await assist(b,'pending');await assist(a,'pending');
 action(b,{action:'accept',id:request.id});await assist(a,'active');await assist(b,'active');
 await new Promise(resolve=>setTimeout(resolve,1500));
 assert.ok(!a.messages.some(m=>m.type==='assist'&&m.phase==='receipt'));
 const result=await a.wait(m=>m.type==='assist'&&m.phase==='receipt'||m.type==='error');
 assert.equal(result.role,'receive');
 const donation=await assist(b,'receipt');
 assert.equal(donation.role,'donate');assert.equal(donation.id,result.id);
 action(a,{action:'ack',id:result.id});action(b,{action:'ack',id:result.id});
 mode='push';receiverVehicle='biz';sendFrames();
 await b.wait(m=>m.type==='snapshot'&&m.players.find(p=>p.id===w.id)?.state.vehicleId==='biz');
 action(b,{action:'request',kind:'push',peer:w.id});assert.match((await assist(b,'notice')).message,/compatível/);
 receiverVehicle='r15';sendFrames();
 await b.wait(m=>m.type==='snapshot'&&m.players.find(p=>p.id===w.id)?.state.vehicleId==='r15');
 action(b,{action:'request',kind:'push',peer:w.id});request=await assist(a,'pending');await assist(b,'pending');
 action(a,{action:'accept',id:request.id});
 const boosted=await a.wait(m=>m.type==='assist'&&m.phase==='active'&&m.power);
 assert.equal(boosted.kind,'push');
});
test('two riders exchange RPM and head angles, including return to neutral',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-rpm-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0);
 const a=await client(port),b=await client(port);
 t.after(async()=>{a.ws.terminate();b.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 a.send(hello('create','Ana',{trafficEnabled:false,vehicleId:'gsx750'}));
 const host=await a.wait(m=>m.type==='welcome');
 b.send(hello('join','Beto',{code:host.code,vehicleId:'cg150'}));
 const guest=await b.wait(m=>m.type==='welcome');
 for(const sequence of [0,1]){
  const rpmA=sequence?0:14500,rpmB=sequence?1600:9500;
  const gazeA=sequence?{yaw:0,pitch:0}:{yaw:-1.14,pitch:.43};
  const gazeB=sequence?undefined:{yaw:1.14,pitch:-.38};
  a.send({type:'state',state:{...state(0,sequence),vehicleId:'gsx750',rpm:rpmA,gaze:gazeA}});
  b.send({type:'state',state:{...state(4,sequence),vehicleId:'cg150',rpm:rpmB,gaze:gazeB}});
  const hears=(id,rpm)=>m=>m.type==='snapshot'&&m.players.some(p=>p.id===id&&p.connected&&p.state.sequence===sequence&&p.state.rpm===rpm);
  const [atA,atB]=await Promise.all([a.wait(hears(guest.id,rpmB)),b.wait(hears(host.id,rpmA))]);
  assert.deepEqual(atA.players.find(p=>p.id===guest.id).state.gaze,gazeB);
  assert.deepEqual(atB.players.find(p=>p.id===host.id).state.gaze,gazeA);
 }
});

test('a DETRAN loan is visible to friends without replacing the saved room bike',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-school-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0);
 const rider=await client(port),friend=await client(port);
 t.after(async()=>{rider.ws.terminate();friend.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 rider.send(hello('create','Ana',{trafficEnabled:false}));
 const w=await rider.wait(m=>m.type==='welcome');
 assert.equal(w.appearanceVersion,2);
 assert.equal(w.customMirrors,true);
 assert.ok(validState({...state(0),femaleRider:true,jetHelmet:true,parts:{top:'redbull',pants:'baggy',shoes:'jordan',hair:'loose'},riderColors:{shoeTrim:456}}));
 friend.send(hello('join','Beto',{code:w.code}));await friend.wait(m=>m.type==='welcome');
 const observe=seq=>friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===w.id&&p.state.sequence===seq));
 const own={...state(-17679),z:-7989,speed:0,registration:'BRA2E19',mirrors:'none'};
 rider.send({type:'state',state:own});await observe(0);
 rider.send({type:'state',state:{...state(-17660,1),z:-7985,vehicleId:'cg150',schoolBike:true,color:'#ffcc00',registration:'DTR1A50'}});
 const frame=await observe(1);
 assert.equal(frame.players.find(p=>p.id===w.id).state.schoolBike,true);
 assert.equal(frame.players.find(p=>p.id===w.id).state.registration,'DTR1A50');
 const member=game.rooms.get(w.code).members.get(w.id);
 assert.equal(member.state.vehicleId,'cub');
 rider.send({type:'state',state:{...own,sequence:2}});
 const restored=await observe(2);
 assert.equal(restored.players.find(p=>p.id===w.id).state.vehicleId,'cub');
 assert.equal(restored.players.find(p=>p.id===w.id).state.registration,'BRA2E19');
 assert.equal(restored.players.find(p=>p.id===w.id).state.mirrors,'none');
 assert.equal(restored.parking.find(p=>p.owner===w.id).active.style.registration,'BRA2E19');
});
test('a reserved rider resumes at the validated frame, at rest, with private freight and a new credential',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-reservation-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),connections=[];
 async function open(auto=true){const c=await client(port,auto);connections.push(c.ws);return c}
 t.after(async()=>{for(const ws of connections)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 const rider=await open(),friend=await open();
 rider.send(hello('create','Ana',{trafficEnabled:false}));
 const w=await rider.wait(m=>m.type==='welcome');
 assert.equal(w.reservationMs,300000);
 friend.send(hello('join','Beto',{code:w.code}));const guest=await friend.wait(m=>m.type==='welcome');
 const walker={x:-305,y:12,z:0,heading:1.1,blend:1,side:1,phase:0,stride:0,hold:0};
 const checkpoint={fuel:2.3,condition:{motor:88,pneus:84,freios:81,forkCondition:90},job:{id:'delivery-1',pickup:false,kg:2}};
 rider.send({type:'state',state:{...state(-306),frontWheelSpeed:9,rearWheelSpeed:9,skinTone:0,clothingDirt:.43,rimColor:"#11aaff",finish:"fosco",boxColor:"#226700",femaleRider:true,trailHelmet:true,parts:{top:'bobojaco',shoes:'cria',pants:'curto',backpack:'medium'},riderColors:{top:0,shell:0x12abcd},outfit:'motoboy'},checkpoint});
 const frame=await friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.state.sequence===0));
 const remote=frame.players.find(p=>p.id===w.id).state;
 assert.equal(remote.skinTone,0);
 assert.equal(remote.clothingDirt,.43);
 assert.equal(remote.rimColor,'#11aaff');
 assert.equal(remote.finish,'fosco');
 assert.equal(remote.boxColor,'#226700');
 assert.equal(remote.femaleRider,true);
 assert.deepEqual(frame.players.find(p=>p.id===w.id).state.riderColors,{top:0,shell:0x12abcd});
 assert.equal(frame.players.find(p=>p.id===w.id).state.trailHelmet,true);
 assert.equal(frame.players.find(p=>p.id===w.id).state.outfit,'motoboy');
 assert.ok(!JSON.stringify(frame).includes('delivery-1'));
 rider.ws.terminate();await friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>!p.connected));
 const reservation={instance:w.instance,id:w.id,code:w.code,token:w.token};
 const room=game.rooms.get(w.code),member=room.members.get(w.id);
 const deadline=member.offlineAt+300000;
 const trial=await open(false);
 trial.send(hello('resume','Ana',reservation));
 const first=await trial.wait(m=>m.type==='reservation');
 assert.equal(first.expiresAt,deadline);
 trial.send({type:'resumeConfirm'});
 await trial.wait(m=>m.type==='welcome');
 trial.ws.terminate();
 await friend.wait(m=>m.type==='snapshot'&&!member.socket);
 const back=await open();
 back.send(hello('resume','Ana',{...reservation,token:first.token}));
 const second=await back.wait(m=>m.type==='reservation');
 assert.equal(second.expiresAt,deadline);
 const welcome=await back.wait(m=>m.type==='welcome');
 await back.wait(m=>m.type==='resumed');
 assert.equal(welcome.instance,w.instance);
 assert.equal(welcome.id,w.id);
 assert.equal(welcome.state.femaleRider,true);
 assert.equal(welcome.state.skinTone,0);
 assert.deepEqual(welcome.state.parts,{top:'bobojaco',shoes:'cria',pants:'curto',backpack:'medium'});
 assert.deepEqual(welcome.state.riderColors,{top:0,shell:0x12abcd});
 assert.equal(welcome.state.trailHelmet,true);
 assert.equal(welcome.state.outfit,'motoboy');
 assert.notEqual(welcome.token,w.token);
 assert.deepEqual(welcome.checkpoint,checkpoint);
 assert.equal(welcome.state.x,-306);assert.equal(welcome.state.walker,undefined);
 assert.equal(welcome.state.speed,0);assert.equal(welcome.state.frontWheelSpeed,0);
 assert.equal(room.members.size,2);
 const stale=await open();stale.send(hello('resume','Ana',reservation));
 assert.equal((await stale.wait(m=>m.type==='error')).reason,'invalid');
 back.send({type:'state',state:{...state(-306),speed:0,walker},checkpoint:{...checkpoint,job:null}});
 await friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===w.id&&p.state.walker));
 back.ws.close();await friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===w.id&&!p.connected)&&!member.socket);
 assert.equal(member.checkpoint.job,null);
 const onFoot=await open();
 onFoot.send(hello('resume','Ana',{...reservation,token:welcome.token}));
 const grounded=await onFoot.wait(m=>m.type==='welcome');
 assert.deepEqual(grounded.state.walker,walker);
 assert.equal(grounded.checkpoint.job,null);
 onFoot.send({type:'leave'});
 await friend.wait(m=>m.type==='snapshot'&&m.players.every(p=>p.id!==w.id));
 const volunteer=await open();
 volunteer.send(hello('join','Clara',{code:w.code}));
 const leaving=await volunteer.wait(m=>m.type==='welcome');
 volunteer.ws.terminate();await friend.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===leaving.id&&!p.connected));
 const expiring=room.members.get(leaving.id);
 expiring.offlineAt=Date.now()-300000;
 const expired=await open();
 expired.send(hello('resume','Clara',{...reservation,id:leaving.id,token:leaving.token}));
 assert.equal((await expired.wait(m=>m.type==='error')).reason,'expired');
 game.closeRoom(w.code);
 assert.equal((await friend.wait(m=>m.type==='error')).reason,'closed');
 const closed=await open();
 closed.send(hello('resume','Beto',{...reservation,id:guest.id,token:guest.token}));
 assert.equal((await closed.wait(m=>m.type==='error')).reason,'closed');
});
for(const pickup of [false,true])
test(pickup?'Saveiro carries one passenger and delivers their bike at the destination':'carpool shares one seat, keeps the parked bike and releases the passenger beside the driver',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-carpool-')),game=createGameServer({dataDir:dir,origins:[origin]}),sockets=[];
 try{
  const {port}=await game.listen(0);
  const driver=await client(port),guest=await client(port),observer=await client(port);
  sockets.push(driver.ws,guest.ws,observer.ws);
  driver.send(hello('create','Motorista',{trafficEnabled:false}));
  const d=await driver.wait(m=>m.type==='welcome');
  guest.send(hello('join','Garupa',{code:d.code}));
  const g=await guest.wait(m=>m.type==='welcome');
  observer.send(hello('join','Amigo',{code:d.code}));
  const o=await observer.wait(m=>m.type==='welcome');
  const sendState=(client,x,sequence,extra)=>client.send({type:'state',state:{...state(x,sequence),heading:0,speed:0,...extra}});
  const driverState=(seq,extra)=>sendState(driver,-310,seq+1,{...extra,vehicleId:pickup?'saveiro':'cub'});
  const walker={x:-308,y:12,z:0,heading:0,blend:1,side:1,phase:0,stride:0,hold:0};
  if(pickup){
   const {lots}=await import('../src/parking.mjs');
   const bay=lots[0][0];
   sendState(driver,bay.x,1,{vehicleId:'saveiro',z:bay.z,walker:{...walker,x:bay.x,z:bay.z}});
   await driver.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===d.id&&p.state.sequence===1));
   driver.send({type:'parking',action:'load',home:0,id:'cub',style:{color:'#123456'}});
   assert.equal((await driver.wait(m=>m.type==='parkingResult')).error,undefined);
  }
  driverState(1,{petUnlocked:true});
  sendState(guest,-307,1,{walker});
  sendState(observer,-309,1,{walker:{...walker,x:-330}});
  await observer.wait(m=>m.type==='snapshot'&&m.players.every(p=>p.state.sequence===(p.id===d.id?2:1)));
  observer.send({type:'carpool',action:'board',driverId:d.id});
  assert.match((await observer.wait(m=>m.type==='carpoolResult')).message,/perto/);
  guest.send({type:'carpool',action:'board',driverId:d.id,carry:pickup});
  const boarded=m=>m.type==='snapshot'&&m.players.some(p=>p.id===g.id&&p.state.passengerOf===d.id);
  const frame=await driver.wait(boarded);
  assert.equal(frame.players.find(p=>p.id===g.id).state.x,-307);
  assert.equal(frame.players.find(p=>p.id===d.id).state.petUnlocked,true);
  if(pickup){
   assert.equal(frame.players.find(p=>p.id===g.id).state.inBed,true);
   const cargo=frame.players.find(p=>p.id===d.id).state.bed;
   assert.deepEqual(cargo.map(b=>b.id),['cub','cub']);
   assert.equal(cargo[1].passenger,true);
  }
  await observer.wait(boarded);
  sendState(observer,-309,2,{walker});
  await observer.wait(m=>boarded(m)&&m.players.some(p=>p.id===o.id&&p.state.sequence===2));
  observer.send({type:'carpool',action:'board',driverId:d.id});
  assert.match((await observer.wait(m=>m.type==='carpoolResult')).message,/ocupada/);
  driverState(2,{z:10,speed:12,petUnlocked:true});
  await guest.wait(m=>boarded(m)&&m.players.some(p=>p.id===d.id&&p.state.sequence===3));
  guest.send({type:'carpool',action:'leave'});
  assert.match((await guest.wait(m=>m.type==='carpoolResult')).message,/parar/);
  driverState(3,{z:14,petUnlocked:true});
  await guest.wait(m=>boarded(m)&&m.players.some(p=>p.id===d.id&&p.state.sequence===4));
  guest.send({type:'carpool',action:'leave'});
  const departed=await observer.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===g.id&&!p.state.passengerOf&&p.state.walker?.z===(pickup?14-.38:14)));
  const passenger=departed.players.find(p=>p.id===g.id).state;
  assert.equal(passenger.x,pickup?-310:-307);
  if(pickup){
   assert.equal(passenger.z,10.3);
   assert.equal(passenger.inBed,false);
   assert.deepEqual(departed.players.find(p=>p.id===d.id).state.bed,[{id:'cub',color:'#123456'}]);
  }
  assert.ok(Math.abs(passenger.walker.x-(-310+(pickup?-1.26:1.15)))<.001);
  guest.send({type:'carpool',action:'board',driverId:d.id});
  await guest.wait(m=>boarded(m)&&m.at>=departed.at);
  driver.ws.terminate();
  await guest.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===d.id&&!p.connected)&&m.players.some(p=>p.id===g.id&&!p.state.passengerOf));
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('only one nearby walker can ride a running bike and both personal bikes survive return and disconnect',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-bike-loan-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:false}),clients=[];
 try{
  const {port}=await game.listen(0);
  async function enter(name,code){
   const c=await client(port);clients.push(c);
   c.send(hello(code?'join':'create',name,{code}));
   return Object.assign(c,await c.wait(m=>m.type==='welcome'));
  }
  const owner=await enter('Dona'),guest=await enter('Piloto',owner.code),other=await enter('Amigo',owner.code);
  const walker=x=>({x,y:12,z:0,heading:0,blend:1,side:1,phase:0,stride:0,hold:0});
  const park=(c,x,seq,walk,rpm=0)=>c.send({type:'state',loanReady:true,state:{
   ...state(x,seq),vehicleId:c===owner?'cg150':'cub',speed:0,walker:walker(walk),rpm}});
  const snapshot=(c,seq)=>other.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===c.id&&p.state.sequence===seq));
  const take=c=>c.send({type:'bikeLoan',action:'take',owner:owner.id});
  const event=(c,action)=>c.wait(m=>m.type==='bikeLoan'&&m.action===action);
  park(owner,-310,1,-312);park(guest,-304,1,-309);park(other,-305,1,-309);
  await snapshot(owner,1);take(guest);await guest.wait(m=>m.type==='carpoolResult');
  park(owner,-310,2,-312,1500);park(guest,-304,2,-304);
  await snapshot(owner,2);take(guest);await guest.wait(m=>m.type==='carpoolResult');
  park(guest,-304,3,-309);take(guest);
  const start=await event(guest,'start');await event(owner,'lent');
  assert.equal(start.state.vehicleId,'cg150');
  take(other);await other.wait(m=>m.type==='carpoolResult');
  const send=(sequence,extra={})=>guest.send({type:'state',loanKey:start.key,loanDone:!!extra.walker,
   state:{...state(-305,sequence),vehicleId:'cg150',rpm:2000,...extra}});
  send(4);
  const live=await snapshot(guest,4);
  assert.equal(live.players.find(p=>p.id===owner.id).state.stored,true);
  assert.equal(live.players.find(p=>p.id===guest.id).state.x,-305);
  assert.equal(live.parking.find(f=>f.owner===guest.id).list.find(v=>v.id==='cub').x,-304);
  send(5,{walker:walker(-306),speed:0});
  const returned=await event(owner,'returned'),end=await event(guest,'end');
  assert.equal(returned.state.x,-305);assert.equal(returned.state.rpm,0);
  assert.equal(end.state.vehicleId,'cub');assert.equal(end.state.x,-304);
  for(const c of [owner,guest])c.send({type:'bikeLoan',action:'ack'});
  send(6); // delayed packets cannot replace the rider's own bike
  park(owner,-305,3,-307,1500);park(guest,-304,7,-306);
  await snapshot(owner,3);take(guest);await event(guest,'start');
  guest.ws.terminate();
  assert.equal((await event(owner,'returned')).state.vehicleId,'cg150');
 }finally{for(const c of clients)c.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('the room starts the wildlife crossing once for both riders',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-animals-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:false}),sockets=[];
 try{
  const {port}=await game.listen(0);
  const a=await client(port),b=await client(port);
  sockets.push(a.ws,b.ws);
  a.send(hello('create','Ana'));
  const {code}=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Bruno',{code}));await b.wait(m=>m.type==='welcome');
  a.send({type:'roadEvent',event:{kind:'animals',x:-110,z:0,angle:0,width:9.6,crossingAt:1}});
  const wildlife=m=>m.type==='snapshot'&&m.roadEvents[0]?.kind==='animals';
  assert.equal((await a.wait(wildlife)).roadEvents[0].crossingAt,undefined);
  b.send({type:'state',state:state(-210,1)});
  const moving=m=>wildlife(m)&&m.roadEvents[0].crossingAt>1;
  const first=await a.wait(moving),second=await b.wait(moving);
  assert.deepEqual(first.roadEvents,second.roadEvents);
  const [event]=first.roadEvents;
  assert.equal(event.until-event.crossingAt,12000);
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('a shared road closure brakes the same NPC for both players and expires for both',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-closure-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:true}),sockets=[];
 try{
  const {port}=await game.listen(0);
  const a=await client(port),b=await client(port);
  sockets.push(a.ws,b.ws);
  a.send(hello('create','Ana'));
  const {code}=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Bruno',{code}));await b.wait(m=>m.type==='welcome');
  const room=game.rooms.get(code);
  const lane=[[-312,12,0],[-312,12,450],[-308,12,450],[-308,12,0]];
  const simulation=new TrafficSimulation(buildTrafficRoute({lane,sections:[]}),1);
  const car={x:-312,y:12,z:110,heading:0,pitch:0,segment:0,offset:110,id:99,type:0,
   preference:1,speed:15,braking:2.5,acceleration:1.2,headway:1.3,seen:Date.now()};
  simulation.cars=[car];room.traffic=simulation;
  a.send({type:'roadEvent',event:{kind:'closure',x:-310,z:250,angle:0,width:9.6}});
  const closed=m=>m.type==='snapshot'&&m.roadEvents.some(event=>event.kind==='closure');
  const first=await a.wait(closed),second=await b.wait(closed);
  assert.deepEqual(first.roadEvents,second.roadEvents);
  assert.equal(first.roadEvents[0].width,9.6);
  car.offset=car.z=220;
  const braking=m=>m.type==='traffic'&&m.cars[0]?.[0]===99&&m.brakes[0]===true;
  const brakingFrame=await a.wait(braking);
  assert.deepEqual(await b.wait(m=>braking(m)&&m.at===brakingFrame.at),brakingFrame);
  room.roadEvents[0].until=0;
  const open=m=>m.type==='snapshot'&&m.at>first.at&&m.roadEvents.length===0;
  await a.wait(open);await b.wait(open);
  const resumed=await a.wait(m=>m.type==='traffic'&&m.at>brakingFrame.at&&m.cars[0]?.[0]===99&&m.brakes[0]===false);
  assert.deepEqual(await b.wait(m=>m.type==='traffic'&&m.at===resumed.at),resumed);
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('real separate WebSocket sessions: rooms, movement, bikes, capacity, leave and restart resume',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-online-'));let game=createGameServer({dataDir:dir,origins:[origin]});const sockets=[];
 try{
  let address=await game.listen(0);const a=await client(address.port);sockets.push(a.ws);a.send(hello('create','Ana'));const welcome=await a.wait(m=>m.type==='welcome');
  const b=await client(address.port);sockets.push(b.ws);b.send(hello('join','Bruno',{code:welcome.code}));const wb=await b.wait(m=>m.type==='welcome');assert.notEqual(wb.id,welcome.id);
  a.send({type:'roadEvent',event:{kind:'sand',x:-310,z:0,angle:0}});
  a.send({type:'roadEvent',event:{kind:'log',x:-110,z:0,angle:.5}});
  const roadSnapshot=m=>m.type==='snapshot'&&m.roadEvents?.length===1;
  const first=(await a.wait(roadSnapshot)).roadEvents,second=(await b.wait(roadSnapshot)).roadEvents;
  assert.deepEqual(first,second);assert.equal(first[0].kind,'log');
  const walker={x:-299,y:12,z:.2,heading:1,side:1,phase:.3,stride:1,blend:1,hold:1};
  a.send({type:'state',state:{...state(-300),walker}});const received=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===welcome.id&&p.state.x===-300));assert.equal(received.players.find(p=>p.id===welcome.id).state.vehicleId,'cub');assert.equal(received.players.find(p=>p.id===welcome.id).state.braking,false);assert.deepEqual(received.players.find(p=>p.id===welcome.id).state.walker,walker);
  b.send({type:'state',state:{...state(-290),vehicleId:'cg150',color:'#4167ab',bodyLean:-1,wheelie:Math.PI/2+.1,fallen:true,braking:true,speed:36.7}});await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wb.id&&p.state.vehicleId==='cg150'&&p.state.color==='#4167ab'&&p.state.wheelie===Math.PI/2+.1&&p.state.fallen===true&&p.state.bodyLean===-1&&p.state.braking===true&&p.state.speed===36.7));
  b.send({type:'state',state:{...state(-288,1),vehicleId:'sahara',color:'#c91e2c',speed:40}});await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wb.id&&p.state.vehicleId==='sahara'&&p.state.speed===40));
  const other=await client(address.port);sockets.push(other.ws);other.send(hello('create','Outra sala'));await other.wait(m=>m.type==='welcome');const isolated=await other.wait(m=>m.type==='snapshot');assert.equal(isolated.players.length,1);
  for(const name of ['C','D']){const c=await client(address.port);sockets.push(c.ws);c.send(hello('join',name,{code:welcome.code}));await c.wait(m=>m.type==='welcome')}
  const fifth=await client(address.port);sockets.push(fifth.ws);fifth.send(hello('join','E',{code:welcome.code}));assert.match((await fifth.wait(m=>m.type==='error')).message,/quatro/);
  b.send({type:'leave'});await a.wait(m=>m.type==='snapshot'&&m.players.length===3&&!m.players.some(p=>p.id===wb.id));
  const bad=await client(address.port);sockets.push(bad.ws);bad.send(hello('join','Invalid',{code:welcome.code}));await bad.wait(m=>m.type==='welcome');bad.send({type:'state',state:{...state(-200),speed:99999}});assert.match((await bad.wait(m=>m.type==='error')).message,/inválido/);
  // Same persistent session on a brand-new server instance, no shared room memory.
  await game.close();game=createGameServer({dataDir:dir,origins:[origin]});address=await game.listen(0);
  const resumed=await client(address.port);sockets.push(resumed.ws);resumed.send(hello('resume','Ana',{code:welcome.code,instance:welcome.instance,id:welcome.id,token:welcome.token}));const wr=await resumed.wait(m=>m.type==='welcome');assert.equal(wr.id,welcome.id);assert.equal(wr.state.x,-300);
  resumed.send({type:'state',state:state(-299,0)});await resumed.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===welcome.id&&p.state.x===-299));
 }finally{for(const socket of sockets)socket.terminate();await game.close();if(dir.startsWith(join(tmpdir(),'mototrail-online-')))rmSync(dir,{recursive:true,force:true});}
});
test('protocol accepts loop-out and airborne states and rejects malformed state fields',()=>{const airborne={airborne:true,verticalVelocity:-14,landingImpact:4,frontWheelSpeed:21,rearWheelSpeed:25};assert.equal(validState(state(0)),true);assert.equal(validState({...state(-31950),z:-17000,y:650}),true);assert.equal(validState({...state(0),braking:true,fallen:true,petUnlocked:true,revMatchSequence:2,wheelie:Math.PI/2+.1}),true);assert.equal(validState({...state(0),brake:.5}),true);assert.equal(validState({...state(0),...airborne}),true);for(const patch of [{wheelie:101},{wheelie:-1},{fallen:'yes'},{bodyLean:1.01},{bodyLean:NaN},{braking:'yes'},{drifting:'yes'},{petUnlocked:'yes'},{revMatchSequence:-1},{revMatchSequence:1.5},{brake:-.01},{brake:1.01},{brake:NaN},{speed:39},{color:'invalid'},{color:'#123456<script>'},{x:Infinity},{speed:NaN},{vehicleId:'hacked'},{sequence:1.5},{z:40000},{airborne:'yes'},{verticalVelocity:101},{verticalVelocity:NaN},{landingImpact:-1},{landingImpact:101},{frontWheelSpeed:201},{rearWheelSpeed:-201}])assert.equal(validState({...state(0),...patch}),false)});

test('braking state changes replicate, persist when omitted, and reach late joiners',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-braking-')),game=createGameServer({dataDir:dir,origins:[origin]}),sockets=[];
 try{
  const {port}=await game.listen(0),a=await client(port),b=await client(port);sockets.push(a.ws,b.ws);
  a.send(hello('create','Ana'));const wa=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Bruno',{code:wa.code}));await b.wait(m=>m.type==='welcome');
  const pose={stand:.95,rise:.14,sideLean:-.08,brace:-.3,absorption:.02};
  a.send({type:'state',state:{...state(-300),headlightOn:true,highBeam:true,braking:true,clutchLever:.4,frontBrake:.8,drifting:true,petUnlocked:true,revMatchSequence:2,pose,airborne:true,verticalVelocity:-14,landingImpact:4,frontWheelSpeed:21,rearWheelSpeed:25}});
  const moving=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.braking===true&&p.state.drifting===true&&p.state.petUnlocked===true&&p.state.revMatchSequence===2&&p.state.airborne===true));
  assert.deepEqual(moving.players.find(p=>p.id===wa.id).state.pose,pose);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.clutchLever,.4);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.frontBrake,.8);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.verticalVelocity,-14);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.landingImpact,4);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.frontWheelSpeed,21);
  assert.equal(moving.players.find(p=>p.id===wa.id).state.rearWheelSpeed,25);
  a.send({type:'state',state:state(-299,1)});
  const retained=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.sequence===1));
  assert.equal(retained.players.find(p=>p.id===wa.id).state.highBeam,true);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.headlightOn,true);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.braking,true);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.clutchLever,undefined);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.frontBrake,undefined);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.drifting,false);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.petUnlocked,true);
  assert.equal(retained.players.find(p=>p.id===wa.id).state.revMatchSequence,2);
  const late=await client(port);sockets.push(late.ws);late.send(hello('join','Clara',{code:wa.code}));
  const joined=await late.wait(m=>m.type==='welcome');assert.equal(joined.state.braking,false);
  const snapshot=await late.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.braking===true&&p.state.petUnlocked===true&&p.state.revMatchSequence===2));
  a.send({type:'state',state:{...state(-298,2),headlightOn:false,highBeam:false,braking:false,revMatchSequence:3}});
  const released=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.sequence===2));
  assert.equal(released.players.find(p=>p.id===wa.id).state.braking,false);
  assert.equal(released.players.find(p=>p.id===wa.id).state.headlightOn,false);
  assert.equal(released.players.find(p=>p.id===wa.id).state.revMatchSequence,3);
 }finally{for(const ws of sockets)ws.terminate();await game.close();if(dir.startsWith(join(tmpdir(),'mototrail-braking-')))rmSync(dir,{recursive:true,force:true});}
});
test('rate limit terminates flooding sessions',async()=>{const dir=mkdtempSync(join(tmpdir(),'mototrail-online-'));const game=createGameServer({dataDir:dir,origins:[origin]});let c;try{const address=await game.listen(0);c=await client(address.port);c.send(hello('create','Fast'));await c.wait(m=>m.type==='welcome');for(let i=0;i<40;i++)c.send({type:'state',state:state(0,i)});assert.match((await c.wait(m=>m.type==='error')).message,/Muitas/)}finally{c?.ws.terminate();await game.close();if(dir.startsWith(join(tmpdir(),'mototrail-online-')))rmSync(dir,{recursive:true,force:true});}});

test('extra-long gearing and isolated bad poses do not force a new session',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-pose-')),game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),a=await client(port),b=await client(port);
 t.after(async()=>{a.ws.terminate();b.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 a.send(hello('create','Ana'));const host=await a.wait(m=>m.type==='welcome');
 assert.equal(host.speedVersion,3);
 b.send(hello('join','Beto',{code:host.code}));await b.wait(m=>m.type==='welcome');
 let sequence=0;
 for(const [vehicleId,kmh] of [['cg150',155],['xt660r',192],['ktm450',190]]){
  const frame={...state(-310,sequence++),vehicleId,speed:kmh/3.6};
  a.send({type:'state',state:frame});
  await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===host.id&&p.state.sequence===frame.sequence&&p.state.speed===frame.speed));
 }
 const reverse={...state(-310,sequence++),vehicleId:'saveiro',gear:-1,speed:-5};
 a.send({type:'state',state:reverse});
 await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===host.id&&p.state.gear===-1&&p.state.speed===-5));
 a.send({type:'state',state:{...state(-310,sequence++),speed:999}});
 assert.equal((await a.wait(m=>m.type==='error')).fatal,false);
 a.send({type:'state',state:state(-309,sequence)});
 await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===host.id&&p.state.sequence===sequence&&p.connected));
 assert.equal(a.ws.readyState,WebSocket.OPEN);
});

test('large map positions, 100 km/h and horns reach only other riders in the same room, with cooldown',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-online-')),game=createGameServer({dataDir:dir,origins:[origin]}),sockets=[];
 try{
  const {port}=await game.listen(0),a=await client(port),b=await client(port),other=await client(port);sockets.push(a.ws,b.ws,other.ws);
  a.send(hello('create','Ana'));const wa=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Bruno',{code:wa.code}));await b.wait(m=>m.type==='welcome');
  other.send(hello('create','Outra'));await other.wait(m=>m.type==='welcome');
  a.send({type:'state',state:{...state(6200),z:-2500,speed:100/3.6}});
  const snapshot=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.x===6200));
  assert.equal(snapshot.players.find(p=>p.id===wa.id).state.speed,100/3.6);
  a.send({type:'horn',id:'spoof'});a.send({type:'horn'});
  assert.equal((await b.wait(m=>m.type==='horn')).id,wa.id);
  await new Promise(r=>setTimeout(r,180));
  for(const c of [a,b,other])assert.equal(c.messages.filter(m=>m.type==='horn').length,0);
  await new Promise(r=>setTimeout(r,250));a.send({type:'horn'});await b.wait(m=>m.type==='horn');
  a.send({type:'horn',active:true});
  await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.hornHeld===true));
  a.send({type:'horn',active:false});
  a.send({type:'state',state:state(-300,1)});
  await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.id&&p.state.sequence===1&&p.state.hornHeld===false));
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('shared traffic survives late joins and reconnects with identical room frames',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-traffic-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:true,trafficLimit:5});
 const {port}=await game.listen(0);const sockets=[];
 async function connect(type,name,params={}){
  const c=await client(port);sockets.push(c.ws);c.send(hello(type,name,params));
  const welcome=await c.wait(m=>m.type==='welcome');return {c,welcome};
 }
 try{
  const {c:a,welcome}=await connect('create','Ana');
  const traffic=m=>m.type==='traffic'&&m.cars.length>0;
  const first=await a.wait(traffic);
  const {c:b,welcome:second}=await connect('join','Bruno',{code:welcome.code});
  const shared=await b.wait(traffic);
  assert.equal(shared.brakes.length,shared.cars.length);
  assert.ok(shared.brakes.every(value=>typeof value==='boolean'));
  assert.deepEqual(first.at===shared.at?first:await a.wait(m=>traffic(m)&&m.at===shared.at),shared);
  const following=await b.wait(m=>traffic(m)&&m.at>shared.at);
  assert.deepEqual(await a.wait(m=>traffic(m)&&m.at===following.at),following);
  assert.notDeepEqual(following.cars[0].slice(2,5),shared.cars[0].slice(2,5));
  assert.ok(shared.cars.some(c=>c[0]===first.cars[0][0]));
  b.ws.terminate();await new Promise(r=>setTimeout(r,50));
  const {c:resumed}=await connect('resume','Bruno',{code:welcome.code,instance:second.instance,id:second.id,token:second.token});
  const next=await resumed.wait(traffic);
  assert.ok(next.cars.some(c=>c[0]===first.cars[0][0]));
  assert.ok(next.cars.length<=5);
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});

test('traffic impacts use closing speed, oriented bodies and the swept path', async()=>{
 const {trafficContact}=await import('../server/traffic-contacts.mjs');
 for(const [kind,nx,nz,heading] of [['front',0,1,Math.PI],['rear',0,-1,0],['side',1,0,-Math.PI/2]]){
  for(const speed of [3,35]){
   const car={x:0,y:2,z:0,heading:0};
   const edge=kind==='side'?1.92:3.02;
   const start={x:nx*(edge+.15),z:nz*(edge+.15),y:2,heading,speed};
   const end={...start,x:start.x-nx*speed*.1,z:start.z-nz*speed*.1};
   const hit=trafficContact(start,end,car,car,.1);
   assert.ok(hit);assert.equal(hit.kind,kind);assert.equal(hit.fallen,speed===35);
   assert.ok(hit.x*nx+hit.z*nz>=edge);
   assert.equal(trafficContact({...start,y:5},{...end,y:5},car,car,.1),undefined);
  }
 }
 const car={x:0,y:0,z:0,heading:Math.PI/2};
 const start={x:0,y:0,z:-5,heading:0,speed:80};
 assert.ok(trafficContact(start,{...start,z:3},car,car,.1)?.fallen);
});

test('a moving traffic car hits a stopped rider once and both sockets receive the same accident',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-impact-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:true,trafficLimit:1});
 const sockets=[];
 try{
  const {port}=await game.listen(0),a=await client(port),b=await client(port);sockets.push(a.ws,b.ws);
  a.send(hello('create','Ana'));const welcome=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Beto',{code:welcome.code}));await b.wait(m=>m.type==='welcome');
  const frame=await a.wait(m=>m.type==='traffic'&&m.cars.length===1);
  const [id,,x,y,z,h,,speed]=frame.cars[0];
  const rider={...state(x),x:x+Math.sin(h)*speed*.62,y,z:z+Math.cos(h)*speed*.62,heading:h,speed:0};
  let seq=0;
  a.send({type:'state',state:{...rider,sequence:seq++}});
  const timer=setInterval(()=>a.send({type:'state',state:{...rider,sequence:seq++}}),90);
  try{
   const event=await a.wait(m=>m.type==='trafficImpact');
   assert.equal(event.carId,id);assert.equal(event.playerId,welcome.id);assert.ok(event.fallen);
   assert.deepEqual(await b.wait(m=>m.type==='trafficImpact'),event);
   const after=await b.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===welcome.id&&p.state.fallen));
   assert.ok(after.players.find(p=>p.id===welcome.id).state.fallen);
   await new Promise(r=>setTimeout(r,220));
   assert.equal(b.messages.filter(m=>m.type==='trafficImpact').length,0);
   assert.ok((await b.wait(m=>m.type==='traffic'&&m.at>frame.at+300)).cars.some(c=>c[0]===id));
  }finally{clearInterval(timer)}
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});

test('distant riders share one traffic population on the original and expanded roads',async()=>{
 const {RoomTraffic}=await import('../server/traffic.mjs');
 const {sections,lane}=new RoomTraffic(0).route;
 const section=sections.find(s=>s.road==='serra-cobre');
 const [x,y,z]=lane[Math.floor((section.start+section.end)/2)];
 const dir=mkdtempSync(join(tmpdir(),'mototrail-regions-'));
 const game=createGameServer({dataDir:dir,origins:[origin],trafficEnabled:true,trafficLimit:6});
 const sockets=[];
 try{
  const {port}=await game.listen(0),a=await client(port),b=await client(port);sockets.push(a.ws,b.ws);
  a.send(hello('create','Vila'));const welcome=await a.wait(m=>m.type==='welcome');
  b.send(hello('join','Serra',{code:welcome.code}));await b.wait(m=>m.type==='welcome');
  b.send({type:'state',state:{...state(x),y,z,speed:0}});
  const frame=await b.wait(m=>m.type==='traffic'&&m.cars.some(c=>Math.hypot(c[2]-x,c[4]-z)<1150)&&
   m.cars.some(c=>Math.hypot(c[2]+310,c[4])<1150));
  assert.deepEqual(await a.wait(m=>m.type==='traffic'&&m.at===frame.at),frame);
  assert.equal(new Set(frame.cars.map(c=>c[0])).size,frame.cars.length);
  const rider={bike:'biz',name:'Vale',vest:'#00ff00',color:'#abcdef',kit:{guards:'on'}};
  assert.equal(welcome.carrierVersion,2);
  const pose={rider,id:'r1:test',x:2000,y:6,z:-2000,heading:1,speed:22};
  a.send({type:'couriers',list:[pose]});
  const delivery=await b.wait(m=>m.type==='traffic'&&m.deliveries?.length);
  assert.deepEqual(delivery.deliveries,[{owner:welcome.id,delivery:pose}]);
  assert.deepEqual(await a.wait(m=>m.type==='traffic'&&m.at===delivery.at),delivery);
  a.send({type:'couriers',list:[{...pose,x:2002}]});
  const moved=await b.wait(m=>m.type==='traffic'&&m.deliveries?.[0].delivery.x===2002);
  assert.equal(moved.deliveries[0].delivery.id,pose.id);
  a.send({type:'couriers',list:[]});
  await b.wait(m=>m.type==='traffic'&&m.at>moved.at&&!m.deliveries);
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});

test('room traffic choice is immutable, isolated and survives server restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-room-settings-'));
 let game=createGameServer({dataDir:dir,trafficEnabled:true,origins:[origin]});
 const sockets=[];
 async function enter(port,type,name,extra){
  const c=await client(port);sockets.push(c.ws);c.send(hello(type,name,extra));
  return [c,await c.wait(m=>m.type==='welcome')];
 }
 try{
  const {port}=await game.listen(0);
  const [off,wo]=await enter(port,'create','Solo',{trafficEnabled:false});
  const [on,wi]=await enter(port,'create','Carros',{trafficEnabled:true,trafficDensity:'high'});
  assert.equal(wo.trafficEnabled,false);assert.equal(wi.trafficEnabled,true);
  assert.equal(wo.trafficDensity,'medium');assert.equal(wi.trafficDensity,'high');
  const [visitor,joined]=await enter(port,'join','Convidado',{code:wi.code,trafficDensity:'low'});
  assert.equal(joined.trafficDensity,'high');
  const crowded=await visitor.wait(m=>m.type==='traffic'&&m.cars.length>=10);
  assert.deepEqual(await on.wait(m=>m.type==='traffic'&&m.at===crowded.at),crowded);
  const [guest,wg]=await enter(port,'join','Visita',{code:wo.code,trafficEnabled:true});
  assert.equal(wg.trafficEnabled,false);
  guest.send({type:'state',state:{...state(0),trafficEnabled:true}});
  await on.wait(m=>m.type==='traffic'&&m.cars.length);
  await off.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.state.sequence===0));
  for(const c of [off,guest])assert.ok(!c.messages.some(m=>m.type.startsWith('traffic')));
  for(const ws of sockets)ws.terminate();
  await game.close();
  game=createGameServer({dataDir:dir,trafficEnabled:true,origins:[origin]});
  const address=await game.listen(0);
  for(const w of [wi,wo]){
   const [c,resumed]=await enter(address.port,'resume','Volta',{code:w.code,instance:w.instance,id:w.id,token:w.token,trafficEnabled:!w.trafficEnabled});
   assert.equal(resumed.trafficEnabled,w.trafficEnabled);
   assert.equal(resumed.trafficDensity,w.trafficDensity);
   if(w.trafficEnabled)await c.wait(m=>m.type==='traffic');
  }
 }finally{for(const ws of sockets)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})}
});
test('server rejects invalid traffic choices and honors the operator switch',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-disabled-')),game=createGameServer({dataDir:dir,trafficEnabled:false,origins:[origin]});
 try{
  const {port}=await game.listen(0);
  for(const value of [true,'false']){
   const c=await client(port);try{c.send(hello('create','Teste',{trafficEnabled:value}));assert.ok((await c.wait(m=>m.type==='error')).fatal)}finally{c.ws.terminate()}
  }
  const invalid=await client(port);
  try{invalid.send(hello('create','Teste',{trafficDensity:'turbo'}));assert.ok((await invalid.wait(m=>m.type==='error')).fatal)}
  finally{invalid.ws.terminate()}
 }finally{await game.close();rmSync(dir,{recursive:true,force:true})}
});

test('a fast near miss and a fast parallel scrape do not throw the rider',async()=>{
 const {trafficContact}=await import('../server/traffic-contacts.mjs');
 const car={x:0,y:0,z:0,heading:0};
 const start={x:1.22,y:0,z:-5,heading:0,speed:80};
 assert.equal(trafficContact(start,{...start,z:3},car,car,.1),undefined);
 const brush={...start,z:-1};
 const hit=trafficContact(brush,{...brush,x:1.16,z:1},car,car,.1);
 assert.ok(hit && !hit.fallen && hit.intensity<1);
 assert.ok(hit.x>=1.195 && Math.abs(hit.z-1)<.001);
 // Resolving an initial intersection after a correction cannot prove a second impact.
 assert.equal(trafficContact({...start,x:1.1,z:0},{...start,x:-1,z:0},car,car,.1)?.fallen,false);
});

test('a connected owner can host guests only while inside with doors open',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-visit-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),owner=await client(port),guest=await client(port);
 t.after(async()=>{owner.ws.terminate();guest.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 owner.send(hello('create','Ana',{trafficEnabled:false}));
 const a=await owner.wait(m=>m.type==='welcome');
 guest.send(hello('join','Beto',{code:a.code}));
 const b=await guest.wait(m=>m.type==='welcome');
 const {lots}=await import('../src/parking.mjs');
 const spot=lots[6][0];
 const pose=(sequence,keys,openHome,x=spot.x)=>({...state(spot.x-15,sequence),vehicleId:'pop',speed:0,z:spot.z,
  homeKeys:keys,openHome,walker:{x,y:12,z:spot.z-1,heading:1,blend:1,side:1,phase:0,stride:0,hold:0}});
 const step=async (socket,id,value)=>{
  socket.send({type:'state',state:value});
  return guest.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===id&&p.state.sequence===value.sequence));
 };
 const draw=async()=>{
  guest.send({type:'parking',action:'draw',home:6,id:'ktm450',request:crypto.randomUUID()});
  return guest.wait(m=>m.type==='parkingResult');
 };
 await step(guest,b.id,pose(1,1,6));
 assert.match((await draw()).error,/fechada/);
 await step(owner,a.id,pose(1,65,undefined));
 assert.match((await draw()).error,/fechada/);
 const visit=await step(owner,a.id,pose(2,65,6));
 assert.equal(visit.parking.find(p=>p.owner===a.id).openHome,6);
 assert.equal(visit.players.find(p=>p.id===a.id).state.homeKeys,undefined);
 assert.equal((await draw()).error,undefined);
 const left=await step(owner,a.id,pose(3,65,6,spot.x-16));
 assert.equal(left.parking.find(p=>p.owner===b.id).list.length,0);
 assert.match((await draw()).error,/fechada/);
 await step(owner,a.id,pose(4,65,6));
 assert.equal((await draw()).error,undefined);
 owner.ws.terminate();
 await guest.wait(m=>m.type==='snapshot'&&!m.parking.some(p=>p.owner===a.id));
 assert.match((await draw()).error,/fechada/);
});

test('impound removes the active motorcycle from the room and leaves the rider walking',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-impound-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),c=await client(port);
 t.after(async()=>{c.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 c.send(hello('create','Ana',{trafficEnabled:false}));
 const w=await c.wait(m=>m.type==='welcome');
 c.send({type:'impound',ids:['pop']});
 const snapshot=await c.wait(m=>m.type==='snapshot'&&m.parking.some(p=>p.owner===w.id&&p.active===null));
 assert.ok(snapshot.players.find(p=>p.id===w.id).state.walker);
});

test('shared parking serializes requests and releases disconnected riders without overwriting a new owner',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-garage-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0),connections=[];
 async function open(){const c=await client(port);connections.push(c.ws);return c}
 t.after(async()=>{for(const ws of connections)ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 const a=await open(),b=await open();
 a.send(hello('create','Ana',{trafficEnabled:false}));
 const wa=await a.wait(m=>m.type==='welcome');
 b.send(hello('join','Beto',{code:wa.code}));
 const wb=await b.wait(m=>m.type==='welcome');
 const {lots,full}=await import('../src/parking.mjs');
 const spot=lots[0][0];
 for(const [c,w] of [[a,wa],[b,wb]]){
  c.send({type:'state',state:{...state(spot.x-8,1),vehicleId:'pop',speed:0,z:spot.z,
   walker:{x:spot.x,y:12,z:spot.z-1,heading:1,blend:1,side:1,phase:0,stride:0,hold:0}}});
  await c.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.id===w.id&&p.state.walker));
 }
 const request={type:'parking',action:'draw',home:0,id:'ktm450',request:'x'};
 a.send(request);b.send(request);
 const [ra,rb]=await Promise.all([a,b].map(c=>c.wait(m=>m.type==='parkingResult')));
 assert.equal([ra,rb].filter(m=>m.error===full).length,1);
 const [winner,loser,w]=ra.error?[b,a,wb]:[a,b,wa];
 loser.send({...request,action:'store',owner:w.id});
 assert.ok((await loser.wait(m=>m.type==='parkingResult')).error);
 const swap={...request,action:'swap',replace:'ktm450',id:'cg150'};
 loser.send({...swap,owner:w.id});
 assert.ok((await loser.wait(m=>m.type==='parkingResult')).error);
 winner.send(swap);
 const changed=await winner.wait(m=>m.type==='parkingResult');
 assert.equal(changed.error,undefined);
 assert.deepEqual(changed.parking.find(p=>p.owner===w.id).list.map(v=>v.id),['cg150']);
 winner.ws.terminate();
 await loser.wait(m=>m.type==='snapshot'&&!m.parking.some(p=>p.owner===w.id));
 loser.send(request);
 assert.equal((await loser.wait(m=>m.type==='parkingResult')).error,undefined);
 const back=await open();
 back.send(hello('resume',w===wa?'Ana':'Beto',{code:w.code,id:w.id,instance:w.instance,token:w.token}));
 const resumed=await back.wait(m=>m.type==='resumed');
 assert.equal(resumed.parking.find(p=>p.owner===w.id).list.length,0);
 assert.equal(resumed.parking.flatMap(p=>p.list).length,1);
});

test('beach double garage and a transport receipt survive room restart without duplicating a bike',async t=>{
 const {lots,fee}=await import('../src/parking.mjs');
 const dir=mkdtempSync(join(tmpdir(),'mototrail-haul-'));
 const start=()=>createGameServer({dataDir:dir,origins:[origin]});
 let game=start();
 t.after(async()=>{await game.close();rmSync(dir,{recursive:true,force:true})});
 const {port}=await game.listen(0),a=await client(port);
 a.send(hello('create','Eva',{trafficEnabled:false}));
 const w=await a.wait(m=>m.type==='welcome');
 const walk=async (spot,sequence)=>{
  a.send({type:'state',state:{...state(spot.x-8,sequence),homeKeys:65,vehicleId:'pop',speed:0,z:spot.z,
   walker:{x:spot.x,y:12,z:spot.z-1,heading:1,blend:1,side:1,phase:0,stride:0,hold:0}}});
  await a.wait(m=>m.type==='snapshot'&&m.players.some(p=>p.state.sequence===sequence));
 };
 const act=async (id,action,home,extra={})=>{
  a.send({type:'parking',action,id,home,request:crypto.randomUUID(),...extra});
  return a.wait(m=>m.type==='parkingResult');
 };
 await walk(lots[6][0],1);
 assert.equal((await act('ktm450','draw',6,{style:{color:'#ff9200'}})).error,undefined);
 assert.equal((await act('cg150','draw',6)).parking[0].list.length,2);
 assert.ok((await act('twister','draw',6)).error);
 await walk(lots[0][0],2);
 assert.ok((await act('ktm450','transport',0,{fee:1})).error);
 const cost=fee(lots[6][0],lots[0][0]);
 const result=await act('ktm450','transport',0,{fee:cost});
 assert.equal(result.haul.amount,cost);
 await game.close();game=start();
 const back=await client((await game.listen(0)).port);
 back.send(hello('resume','Eva',{code:w.code,id:w.id,instance:w.instance,token:w.token}));
 const resumed=await back.wait(m=>m.type==='resumed');
 assert.deepEqual(resumed.haul,result.haul);
 assert.equal(resumed.parking[0].list.length,2);
 const bike=resumed.parking[0].list.find(v=>v.id==='ktm450');
 assert.equal(bike.home,0);assert.equal(bike.style.color,'#ff9200');
 back.send({type:'parkingAck',key:resumed.haul.key});
 back.send({type:'parking',action:'store',id:'ktm450',home:0,request:crypto.randomUUID()});
 const stored=await back.wait(m=>m.type==='parkingResult');
 assert.equal(stored.haul,undefined);assert.equal(stored.parking[0].list.length,1);
 back.ws.terminate();
});

test('slow riders receive fewer periodic frames without delaying their peers or losing their connection',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mototrail-pace-'));
 const game=createGameServer({dataDir:dir,origins:[origin]});
 const {port}=await game.listen(0);
 const fast=await client(port);
 const slow=new WebSocket(`ws://127.0.0.1:${port}/ws`,{origin,autoPong:false});
 t.after(async()=>{slow.terminate();fast.ws.terminate();await game.close();rmSync(dir,{recursive:true,force:true})});
 await new Promise((resolve,reject)=>{slow.once('open',resolve);slow.once('error',reject)});
 fast.send(hello('create','Ana'));
 const {code}=await fast.wait(m=>m.type==='welcome');
 let count=0;
 slow.on('message',data=>{if(JSON.parse(data).type==='snapshot')count++});
 const ping=new Promise(resolve=>slow.once('ping',resolve));
 slow.send(JSON.stringify(hello('join','Bia',{code})));
 const probe=await ping;
 await new Promise(r=>setTimeout(r,900));
 count=0;fast.messages.length=0;
 await new Promise(r=>setTimeout(r,1200));
 assert.ok(count<=2);
 assert.ok(fast.messages.filter(m=>m.type==='snapshot').length>=5);
 slow.pong(probe);
 count=0;
 await new Promise(r=>setTimeout(r,750));
 assert.ok(count>=3);
 assert.equal(slow.readyState,WebSocket.OPEN);
});
