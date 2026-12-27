import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerformancePanel} from '../src/performance-panel';

test('interval keeps outliers outside the FPS window and associates the preceding work',()=>{
 const values={location:{search:'?debug-performance'},document:{createElement:()=>({style:{}}),body:{append(){}}}};
 const previous=Object.getOwnPropertyDescriptors(globalThis);
 try{
  Object.assign(globalThis,values);
  const p=new PerformancePanel();
  const renderer={info:{render:{calls:0,triangles:0},memory:{geometries:0,textures:0}},getPixelRatio:()=>1};
  const world={chunkCount:0,activeChunks:0,colliderMs:0,queue:{lastMs:1,pending:0,maxStepMs:0}};
  const end=(ms:number)=>p.end(renderer as never,ms,world,{preparationMs:0,activeCount:0,preparingCount:0});
  p.begin();p.mark('join');end(0);
  end(2100);
  for(let i=0;i<3;i++)end(1400);
  for(let i=0;i<296;i++)end(16.7);
  assert.deepEqual(p.interval(),{samples:300,maxMs:2100,p99Ms:1400,over50:4});
  assert.match(p.worst[0].events,/join/);
  assert.equal(p.worst.length,8);
  p.resetInterval();
  assert.deepEqual(p.interval(),{samples:0,maxMs:0,p99Ms:0,over50:0});
 }finally{
  for(const key of ['location','document']){
   if(previous[key])Object.defineProperty(globalThis,key,previous[key]);
   else Reflect.deleteProperty(globalThis,key);
  }
 }
});
