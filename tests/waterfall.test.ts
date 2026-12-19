import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {waterfall} from '../src/waterfall';
import {specials,height} from '../src/terrain';
import {blocked,type Obstacle} from '../src/obstacle';

test('the trail leads to a level, open deck with a guardrail and moving falls',()=>{
 const site=specials.find(p=>p.kind==='waterfall')!,y=height(site.x,site.z);
 const hits:Obstacle[]=[],lights:T.Vector3[]=[];
 const spot=waterfall(site,y,hits,lights);
 const point=(x:number,z:number)=>spot.group.localToWorld(new T.Vector3(x,0,z));
 const obstructed=(p:T.Vector3)=>hits.some(o=>blocked(o,p.x,p.z,.4));
 assert.equal(lights.length,4);
 for(let z=12.4;z<33;z+=.5)for(const x of [-1,0,1]){
  const p=point(x,z);
  assert.ok(!obstructed(p));
  assert.ok(Math.abs(height(p.x,p.z)-y)<.01);
 }
 assert.ok(obstructed(point(0,11.6)));
 for(const name of ['Cascatas','Respingos','Poço']){
  const mesh=spot.group.getObjectByName(name) as T.Mesh;
  const pos=mesh.geometry.attributes.position;
  const before=pos.array.slice();
  spot.update(site.x,site.z,1720);
  assert.notDeepEqual(pos.array,before);
  assert.ok(pos.array.every(Number.isFinite));
  spot.update(site.x,site.z,0);
 }
 spot.update(site.x+1000,site.z,2000);
 assert.equal(spot.group.visible,false);
});
