import WebSocket from 'ws';
import {writeFileSync} from 'node:fs';
const tabs=await(await fetch('http://127.0.0.1:9224/json/list')).json();const s=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>s.once('open',r));let id=0;const pending=new Map();
s.on('message',data=>{const m=JSON.parse(data);if(m.id){pending.get(m.id)(m.result);pending.delete(m.id)}});
const send=(method,params)=>new Promise(r=>{pending.set(++id,r);s.send(JSON.stringify({id,method,params}))});
await send('Runtime.evaluate',{expression:`(async()=>{const {ride,camera,world,villages,npc}=window.__motoTrail;const v=villages[0];ride.x=v.x;ride.z=v.z-65;ride.heading=0;ride.speed=0;ride.contact();camera.orbit=.5;camera.pitch=-.1;camera.initialized=false;npc.clear();document.getElementById('intro').classList.add('hidden');document.getElementById('hud').classList.remove('hidden');for(let i=0;i<120;i++)await new Promise(requestAnimationFrame);})()`,awaitPromise:true});
const image=await send('Page.captureScreenshot',{format:'png'});writeFileSync('reports/performance-village.png',Buffer.from(image.data,'base64'));s.close();
