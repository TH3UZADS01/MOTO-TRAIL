import * as T from 'three';
import {writeFileSync,mkdirSync} from 'node:fs';
import {makeWorld} from '../src/world';
import {Roadside} from '../src/roadside';
import {stations,villages,ground} from '../src/terrain';
const context={fillStyle:'',strokeStyle:'',lineWidth:0,font:'',textAlign:'',fillRect(){},strokeRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},quadraticCurveTo(){},translate(){},rotate(){}};
(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};
const scene=new T.Scene(),start=performance.now(),world=makeWorld(scene);
const setupMs=performance.now()-start;
const results:any[]=[];
for(const [name,site] of [['posto',stations[0]],['vila',villages[0]],['serra',{x:-5000,z:1000}],['São Bento',{x:-17800,z:-8000}],['barragem',{x:-13500,z:-11950}]] as const){
 for(let visit=0;visit<2;visit++){
  const times:number[]=[];let maxChunks=0;
  for(let i=0;i<360;i++){
   const z=site.z-600+i*83.06/60,t=performance.now();
   world.update(site.x,z,i*1000/60,83.06,0);
   times.push(performance.now()-t);maxChunks=Math.max(maxChunks,world.chunkCount);
  }
  times.sort((a,b)=>a-b);
  results.push({name,visit,maxMs:times.at(-1),p95Ms:times[Math.floor(times.length*.95)],over50:times.filter(t=>t>50).length,maxChunks});
 }
}
const npc=new Roadside(scene),camera=new T.PerspectiveCamera(),spawn:number[]=[];
for(let i=0;i<8;i++){
 const p={x:stations[0].x,z:stations[0].z,name:'benchmark'};
 camera.position.set(p.x,ground(p.x,p.z)+2,p.z);
 npc.clear();const t=performance.now();npc.update(p,camera,[],p,false,[]);spawn.push(performance.now()-t);
}
const result={kind:'CPU only; Node, no GPU or browser rendering',setupMs,results,npcSpawnMs:spawn,heapMiB:process.memoryUsage().heapUsed/1048576};
mkdirSync('reports',{recursive:true});writeFileSync(process.argv[2]??'reports/streaming.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
