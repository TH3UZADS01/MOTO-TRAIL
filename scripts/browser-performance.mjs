import WebSocket from 'ws';
import {writeFileSync} from 'node:fs';
const targets=await (await fetch('http://127.0.0.1:'+(process.env.CDP_PORT??'9223')+'/json/list')).json();
const socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>socket.once('open',r));
let id=0;const pending=new Map(),errors=[];
socket.on('message',data=>{const msg=JSON.parse(data);if(msg.id){const entry=pending.get(msg.id);pending.delete(msg.id);msg.error?entry.reject(msg.error):entry.resolve(msg.result)}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails)});
const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))});
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value};
await send('Runtime.enable');await send('Page.enable');
await send('Page.navigate',{url:(process.env.GAME_URL??'http://127.0.0.1:5174/')+'?debug-performance=1'});
for(let i=0;i<120;i++){if(await evaluate('!!window.__motoTrail'))break;await new Promise(r=>setTimeout(r,500))}
console.log('ready',await evaluate('!!window.__motoTrail'));
if(!await evaluate('!!window.__motoTrail')){console.log(JSON.stringify(errors));socket.close();process.exit(1)}
const result=await evaluate(`(async()=>{
 const {world,ride,camera,renderer,scene,npc,stations,villages,performancePanel}=window.__motoTrail;
 const results=[],longFrames=[];
 const observer=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?new PerformanceObserver(list=>{for(const e of list.getEntries())longFrames.push({...e.toJSON(),scripts:e.scripts.map(s=>({duration:s.duration,sourceURL:s.sourceURL,sourceFunctionName:s.sourceFunctionName,invoker:s.invoker,executionStart:s.executionStart}))})}):null;
 observer?.observe({type:'long-animation-frame',buffered:false});
 for(const [name,site] of [['posto',stations[0]],['vila',villages[0]],['serra',{x:-5000,z:1000}]]){
  for(let visit=0;visit<2;visit++){
   ride.x=site.x;ride.z=site.z-400;ride.heading=0;ride.speed=0;ride.contact();camera.initialized=false;
   world.update(ride.x,ride.z,performance.now());
   const prepareStart=performance.now();
   for(let i=0;i<600&&!world.ready;i++)await new Promise(requestAnimationFrame);
   const prepareMs=performance.now()-prepareStart;
   const times=[],cpu=[];let last=performance.now(),missing=0;
   for(let i=0;i<360;i++){
    await new Promise(requestAnimationFrame);const now=performance.now();times.push(now-last);last=now;
    ride.z=site.z-400+i*83.06/60;ride.contact();ride.speed=83.06;
    if(!world.ready)missing++;
    cpu.push(performancePanel.worldMs);
    camera.orbit=Math.sin(i/30)*Math.PI;camera.update(ride,1/60);
   }
   times.sort((a,b)=>a-b);cpu.sort((a,b)=>a-b);
   results.push({name,visit,prepareMs,frameP95:times[Math.floor(times.length*.95)],frameMax:times.at(-1),over50:times.filter(t=>t>50).length,cpuMax:cpu.at(-1),missing,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,chunks:world.chunkCount,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures});
  }
 }
 const spawn=[];for(let i=0;i<10;i++){await new Promise(requestAnimationFrame);npc.clear();const start=performance.now();const site={x:ride.x,z:ride.z,name:'test'};npc.update(site,camera.camera,[],site,false,[]);spawn.push(performance.now()-start)}
 observer?.disconnect();
 return {results,spawn,longFrames,renderer:renderer.getContext().getParameter(renderer.getContext().RENDERER),memory:performance.memory?.usedJSHeapSize};
})()`);
writeFileSync(process.env.PERF_OUTPUT??'reports/browser-performance-after.json',JSON.stringify({result,errors},null,2));console.log(JSON.stringify({result,errors},null,2));socket.close();
