import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WorkQueue,STREAMING_TUNING} from '../src/streaming';
import {makeWorld,obstacles} from '../src/world';
import {Roadside} from '../src/roadside';
import {stations} from '../src/terrain';
const context={fillStyle:'',strokeStyle:'',lineWidth:0,font:'',textAlign:'',fillRect(){},strokeRect(){},fillText(){}};
(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};
test('queue prioritizes, deduplicates, bounds work and cleans cancelled tasks',()=>{
 const q=new WorkQueue(),calls:string[]=[];
 function* work(name:string){try{for(let i=0;i<50;i++){calls.push(name);yield}}finally{calls.push('cleanup '+name)}}
 assert.ok(q.add('far',work('far'),100));assert.ok(q.add('near',work('near'),1));
 assert.equal(q.add('near',work('duplicate')),false);
 q.run(16,100);assert.ok(calls.length<=STREAMING_TUNING.maxSteps);assert.equal(calls[0],'near');
 q.cancel('near');assert.ok(calls.includes('cleanup near'));
 while(q.pending)q.run(16,100);assert.ok(calls.includes('cleanup far'));assert.ok(!calls.includes('duplicate'));
});
test('streaming keeps collision data ready ahead of high-speed travel and bounds its cache',()=>{
 const world=makeWorld(new T.Scene()),site=stations[0];let time=0;
 function tick(x:number,z:number,speed=0){world.update(x,z,time+=1000/60,speed,0)}
 tick(site.x,site.z);assert.equal(world.ready,false);
 for(let i=0;i<2000&&world.queue.pending;i++)tick(site.x,site.z);
 assert.ok(world.ready);assert.equal(world.queue.pending,0);
 const initial=obstacles.map(o=>({...o}));const shops=JSON.stringify(world.shops);
 for(let i=0;i<2400;i++){
  tick(site.x,site.z+i*83.06/60,83.06);
  assert.ok(world.ready,`missing essential collision chunk at step ${i}`);
  assert.ok(world.chunkCount<=STREAMING_TUNING.maxCached+3);
 }
 tick(site.x,site.z);
 for(let i=0;i<2000&&world.queue.pending;i++)tick(site.x,site.z);
 assert.ok(world.ready);assert.equal(JSON.stringify(world.shops),shops);
 const sorted=(items:typeof initial)=>items.sort((a,b)=>a.x-b.x||a.z-b.z);
 assert.deepEqual(sorted([...obstacles]),sorted(initial));
});
test('roadside encounters reuse one rig without accumulating scene nodes or markers',()=>{
 const scene=new T.Scene(),npc=new Roadside(scene),camera=new T.PerspectiveCamera(),site={...stations[0]};
 const root=scene.children[0],count=scene.children.length;let initialNodes=0;root.traverse(()=>initialNodes++);
 for(let i=0;i<20;i++){
  npc.update(site,camera,[],site,false,[]);assert.equal(npc.activeCount,1);
  assert.equal(scene.children[0],root);assert.ok(root.visible);
  npc.clear();assert.equal(npc.activeCount,0);assert.equal(root.visible,false);assert.equal(scene.children.length,count);
 }
 let nodes=0;root.traverse(()=>nodes++);assert.equal(nodes,initialNodes);
 npc.dispose();assert.equal(scene.children.length,0);
});
