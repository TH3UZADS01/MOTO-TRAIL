import WebSocket from 'ws';
import {writeFileSync} from 'node:fs';
// Only run against a dedicated disposable browser profile with an about:blank tab.
if(!process.env.CDP_PORT||!['before','after','smoke'].includes(process.argv[2]))throw Error('Set CDP_PORT and choose before, after or smoke');
const targets=await (await fetch('http://127.0.0.1:'+process.env.CDP_PORT+'/json/list')).json();
const socket=new WebSocket(targets.find(t=>t.type==='page'&&t.url==='about:blank').webSocketDebuggerUrl);
await new Promise(r=>socket.once('open',r));
let id=0;const pending=new Map(),errors=[];
socket.on('message',data=>{const msg=JSON.parse(data);if(msg.id){const entry=pending.get(msg.id);pending.delete(msg.id);msg.error?entry.reject(msg.error):entry.resolve(msg.result)}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails)});
const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))});
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value};
await send('Runtime.enable');await send('Page.enable');
import {createGameServer,WORLD} from '../server/app.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const game=createGameServer({dataDir:mkdtempSync(join(tmpdir(),'trail-bench-'))});
await game.listen(18788,'127.0.0.1');
const origin='http://127.0.0.1:5173', report={errors},file='reports/stutter-'+process.argv[2]+'.json';
const save=()=>writeFileSync(file,JSON.stringify(report,null,2));
async function until(expr){
 for(let i=0;i<240;i++){
  if(await evaluate(expr))return;
  if(i%20===19)console.log(await evaluate('document.body.innerText.slice(-180)'),errors.at(-1)?.exception?.description);
  await sleep(500);
 }
 throw Error(expr);
}
await send('Page.navigate',{url:'about:blank'});
await sleep(300);
await send('Storage.clearDataForOrigin',{origin,storageTypes:'all'});
await send('Network.setCacheDisabled',{cacheDisabled:true});
await send('Page.navigate',{url:origin+'/?debug-performance'});
await sleep(1000);
await until('!!document.getElementById("start")?.onclick');
await evaluate('document.getElementById("start").click()');
await until('!!window.__motoTrail');
await evaluate('window.g=window.__motoTrail;window.p=g.performancePanel;true');
report.gpu=await evaluate('(()=>{const gl=g.renderer.getContext();return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL)})()');
console.log(report.gpu);
async function finish(name,ms=5000){
 await sleep(ms);
 const row=await evaluate('({...p.interval(),worst:p.worst,asset:p.assetMs,steps:g.world.queue.maxStepMs,completed:g.world.queue.completed,peers:g.remoteRiders.peers.size,gear:g.ride.gear,ready:g.sound.ready,cells:window.cells?.size,falls:window.falls,programs:g.renderer.info.programs.length,heapMiB:performance.memory?.usedJSHeapSize/1048576})');
 report[name]=row;save();console.log(name,row.samples,row.maxMs,row.p99Ms,row.worst[0],row.peers,row.gear,row.ready);
 await evaluate('p.resetInterval()');
}
await finish('entry');
report.prepareOnlineMs=await evaluate('(async()=>{const t=performance.now();await g.prepareOnline?.();return performance.now()-t})()');console.log('pool',report.prepareOnlineMs);await evaluate('g.network.connect("create","Teste A",g.ride.spec.id)');
await until('g.network.connected');
const {code,x,y,z}=await evaluate('({code:g.network.session.code,x:g.ride.x,y:g.ride.y,z:g.ride.z})');
const peer=new WebSocket('ws://127.0.0.1:18788/ws',{origin});
await new Promise(r=>peer.once('open',r));
await evaluate('p.resetInterval()');
peer.send(JSON.stringify({type:'join',world:WORLD,vehicleId:'cg150',name:'Teste B',code}));
let sequence=0,distance=200;
const tick=setInterval(()=>peer.send(JSON.stringify({type:'state',state:{sequence:sequence++,vehicleId:'cg150',x,y,z:z+distance,heading:0,speed:0,lean:0,steer:0,pitch:0,rpm:1600}})),60);
await until('g.remoteRiders.peers.size===1');
await finish('join');
const t=Date.now(),approach=setInterval(()=>distance=Math.max(5,200-(Date.now()-t)*.04),50);
await finish('approach',7000);clearInterval(approach);
console.log('shift',await evaluate('(()=>{const r=g.ride;r.engine.ignition="running";r.engine.rpm=r.spec.idleRpm;r.gear=0;return r.engine.requestShift(1,r.speed,r.spec,r.topSpeed)})()'));
await finish('gear');
await evaluate('(()=>{const r=g.ride,x=r.x,z=r.z,t=performance.now();window.cells=new Set();window.falls=0;function move(now){if(r.fallen||!g.foot.riding){falls++;g.crashView.reset();g.foot.reset();r.liftHere()}const s=(now-t)/'+(process.env.FAST?150:1000)+';r.x=x+300*Math.sin(s/40);r.z=z+3000*Math.sin(s/100);r.speed=12;r.heading=Math.cos(s/100)>0?0:Math.PI;r.contact();cells.add(Math.round(r.x/256)+","+Math.round(r.z/256));if(s<600)requestAnimationFrame(move)}p.resetInterval();requestAnimationFrame(move)})()');
await finish('route',process.env.FAST?92000:600000);if(report.route.completed-report.gear.completed<100)throw Error('Insufficient streaming');
clearInterval(tick);peer.close();await evaluate('g.network.leave()');await send('Page.navigate',{url:'about:blank'});socket.close();await game.close();save();
