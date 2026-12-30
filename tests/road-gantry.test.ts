import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {Batch} from '../src/interior-scenery';
import {gantry,roadTitle} from '../src/road-gantry';
import {road,roadBed} from '../src/terrain';
import {context} from './canvas-stub';

(globalThis as any).document={createElement:()=>({getContext:()=>context})};

test('gantries face approaching traffic and only the shoulder posts collide',()=>{
 for(const full of [true,false]){
  const p=road[500],dir=road[501].clone().sub(p),yaw=Math.atan2(dir.x,dir.z);
  const mast={x:p.x+8*Math.cos(yaw),z:p.z-8*Math.sin(yaw)};
  const b=new Batch(new Group(),[]);
  gantry(b,mast,yaw,8,roadTitle('Estrada das Araucárias'),'Porto do Sol',full);
  assert.equal(b.hits.length,full?2:1);
  for(const h of b.hits)assert.ok(Math.hypot(h.x-p.x,h.z-p.z)-h.r>6);
  assert.equal(b.group.children.length,full?2:1);
  for(const face of b.group.children){
   assert.equal(face.rotation.y,yaw);
   assert.ok(face.position.y-face.scale.y/2-roadBed(p.x,p.z)>5);
  }
  assert.ok(b.group.children[0].userData.label.endsWith('Porto do Sol'));
 }
});
