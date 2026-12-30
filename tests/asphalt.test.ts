import test from 'node:test';
import assert from 'node:assert/strict';
import {distances,markRibbon,stripeStyle} from '../src/asphalt';
import {routes,ribbon} from '../src/terrain';

test('paint follows surveyed metres across adjacent static road sections',()=>{
 const road=routes.find(t=>t.id==='main')!;
 const meshes=[0,100].map(i=>{
  const mesh=ribbon(road.points.slice(i,i+101),road.width,0x555d59,.075);
  const before=mesh.geometry.attributes.position.array.slice();
  markRibbon(mesh,road,i);
  assert.deepEqual(mesh.geometry.attributes.position.array,before);
  return mesh.geometry.attributes.paving;
 });
 const [a,b]=meshes;
 assert.equal(a.getY(a.count-1),b.getY(0));
 assert.equal(a.getY(a.count-1),distances(road)[100]);
 assert.ok(Math.abs(a.getX(0)+road.width/2)<.0001);
 assert.ok(Math.abs(a.getX(a.count-1)-road.width/2)<.0001);
});

test('mountains and viaducts use continuous centre lines',()=>{
 for(const id of ['serra-cobre','aguias-serra','viaduto-da-brisa']){
  const track=routes.find(r=>r.id===id)!;
  assert.equal(stripeStyle(track,12),id==='viaduto-da-brisa'?4:2);
 }
});
