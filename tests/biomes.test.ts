import {test} from 'node:test';
import assert from 'node:assert/strict';
import {InstancedMesh} from 'three';
import {biomeAt,biomeColor,plantAt,keepWildDetail,wildDetailArea,wildVerge} from '../src/biomes';
import {tracks,riverX,riverEnd,creekX,horizons} from '../src/map-layout';
import {vegetationFactory} from '../src/vegetation';
test('biomes form a continuous normalized blend with deterministic vegetation',()=>{
 for(let x=-500;x<7000;x+=120)for(let z=-4000;z<1500;z+=120){const a=biomeAt(x,z),b=biomeAt(x+.1,z);assert.ok(Math.abs(Object.values(a).reduce((s,n)=>s+n,0)-1)<1e-8);for(const k of Object.keys(a) as (keyof typeof a)[]){assert.ok(a[k]>=0&&a[k]<=1);assert.ok(Math.abs(a[k]-b[k])<.01)}assert.ok(biomeColor(x,z).toArray().every(Number.isFinite));assert.equal(plantAt(x,z,.25),plantAt(x,z,.25))}
});
test('vegetation instance bounds are finite and trunk colliders match placements',()=>{
 const make=vegetationFactory(),sample={x:100,y:10,z:-3000,s:1,r:.6,rotation:1,tint:.4},a=make([sample]),b=make([sample]);assert.deepEqual(a.hits,b.hits);assert.equal(a.hits.length,1);a.group.traverse((o:any)=>{if(o.isInstancedMesh&&o.count)assert.ok(Number.isFinite(o.boundingSphere.radius))});
});

test('wild plants and rocks stop outside the verge even when route searches hit their radius limit',()=>{
 for(const kind of ['pine','broadleaf','palm','grass','shrub','cactus',undefined] as const){
  for(let x=-800;x<=800;x+=13){
   assert.ok(keepWildDetail(x,0,28,kind));
   for(const d of [wildVerge,56,Infinity])assert.equal(keepWildDetail(x,0,d,kind),false);
  }
 }
});
test('riverbanks and mountain views retain scenery beyond the road verge',()=>{
 assert.ok(wildDetailArea(riverX(0)+55,0,Infinity));
 assert.ok(!wildDetailArea(riverX(0)+80,0,Infinity));
 assert.ok(!wildDetailArea(riverX(riverEnd)+55,riverEnd+1,Infinity));
 const z=horizons.creek.z;
 assert.ok(wildDetailArea(creekX(z)+45,z,Infinity));
 for(const id of ['ridge','serra-cobre','aguias-serra','pe-da-serra']){
  const points=tracks.find(t=>t.id===id)!.points;
  const p=points[Math.floor(points.length/2)];
  assert.ok(wildDetailArea(p.x+250,p.z,Infinity));
 }
});
test('only retained trees have trunk instances and colliders, with no unused slots',()=>{
 const make=vegetationFactory();
 const sample={y:2,z:-3000,s:1,r:.55,rotation:1,tint:.3};
 const trees=Array.from({length:120},(_,i)=>({...sample,x:i*5})).filter(p=>keepWildDetail(p.x,p.z,p.x/5));
 const {group,hits}=make(trees);
 assert.ok(trees.length>0&&trees.length<=wildVerge);
 assert.deepEqual(hits,trees.map(({x,z})=>({x,z,r:.45})));
 let instances=0;
 group.traverse(o=>{
  if(!(o instanceof InstancedMesh))return;
  assert.equal(o.instanceMatrix.count,o.count);
  assert.ok(o.count>0);
  instances+=o.count;
 });
 assert.equal(instances,trees.length*2);
 const empty=make([]);
 assert.equal(empty.hits.length,0);
 empty.group.traverse(o=>assert.ok(!(o instanceof InstancedMesh)));
});
