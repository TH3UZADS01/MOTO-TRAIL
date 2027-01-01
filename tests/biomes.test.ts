import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PalmBatch} from '../src/palm';
import {BroadleafBatch} from '../src/broadleaf';
import {InstancedMesh,Matrix4} from 'three';
import {biomeAt,biomeColor,plantAt,keepTree,keepWildDetail,wildDetailArea,wildVerge} from '../src/biomes';
import {tracks,riverX,riverEnd,creekX,horizons} from '../src/map-layout';
import {vegetationFactory} from '../src/vegetation';
test('tree thinning is stable and removes 15 to 20 percent of candidates',()=>{
 let removed=0;
 for(let x=-50;x<50;x++)for(let z=-50;z<50;z++){
  const keep=keepTree(x,z);
  assert.equal(keepTree(x,z),keep);
  if(!keep)removed++;
 }
 assert.ok(removed>=1500&&removed<=2000);
});
test('biomes form a continuous normalized blend with deterministic vegetation',()=>{
 for(let x=-500;x<7000;x+=120)for(let z=-4000;z<1500;z+=120){const a=biomeAt(x,z),b=biomeAt(x+.1,z);assert.ok(Math.abs(Object.values(a).reduce((s,n)=>s+n,0)-1)<1e-8);for(const k of Object.keys(a) as (keyof typeof a)[]){assert.ok(a[k]>=0&&a[k]<=1);assert.ok(Math.abs(a[k]-b[k])<.01)}assert.ok(biomeColor(x,z).toArray().every(Number.isFinite));assert.equal(plantAt(x,z,.25),plantAt(x,z,.25))}
});
test('vegetation instance bounds are finite and trunk colliders match placements',()=>{
 const make=vegetationFactory(),sample={x:100,y:10,z:-3000,s:1,r:.6,rotation:1,tint:.4},a=make([sample]),b=make([sample]);assert.deepEqual(a.hits,b.hits);assert.equal(a.hits.length,1);a.group.traverse((o:any)=>{if(o.isInstancedMesh&&o.count)assert.ok(Number.isFinite(o.boundingSphere.radius))});
});

test('wild plants and rocks stop outside the verge even when route searches hit their radius limit',()=>{
 for(const kind of ['broadleaf','palm','grass','shrub','cactus',undefined] as const){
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
test('retained broadleaves combine crown and trunk with one collider and no unused slots',()=>{
 const make=vegetationFactory();
 const sample={y:2,z:-3000,s:1,r:.55,rotation:1,tint:.3};
 const trees=Array.from({length:120},(_,i)=>({...sample,x:i*5})).filter(p=>keepWildDetail(p.x,p.z,p.x/5));
 const {group,hits}=make(trees);
 assert.ok(trees.length>0&&trees.length<=wildVerge);
 assert.deepEqual(hits,trees.map(({x,z})=>({x,z,r:.45})));
 let instances=0;
 group.traverse(o=>{
  if(!(o instanceof InstancedMesh))return;
  assert.ok(o instanceof BroadleafBatch);
  assert.equal(o.instanceMatrix.count,o.count);
  assert.ok(o.count>0);
  instances+=o.count;
 });
 assert.equal(instances,trees.length);
 const empty=make([]);
 assert.equal(empty.hits.length,0);
 empty.group.traverse(o=>assert.ok(!(o instanceof InstancedMesh)));
});

test('green trees keep transforms and colliders across LOD changes alongside palms',()=>{
 const make=vegetationFactory();
 const trees=(['broadleaf','palm'] as const).map((kind,i)=>({kind,x:10+i,y:3,z:20,r:.5,s:2,tint:.5,rotation:1}));
 const {group,hits}=make(trees);
 const palm=group.children.find(o=>o instanceof PalmBatch);
 assert.ok(palm instanceof PalmBatch);
 assert.equal(palm.count,1);
 const batch=group.children.find(o=>o instanceof BroadleafBatch);
 assert.ok(batch instanceof BroadleafBatch);
 assert.equal(batch.count,1);
 const pose=new Matrix4();
 for(const [distance,triangles,palmTriangles] of [[0,1298,376],[45,438,136],[145,4,4],[12,1298,376]]){
  palm.selectLevel(distance);
  assert.equal(palm.geometry.index!.count/3,palmTriangles);
  assert.equal(palm.castShadow,distance<145);
  palm.getMatrixAt(0,pose);
  assert.deepEqual(pose.elements.slice(12,15),[11,3,20]);
  batch.selectLevel(distance);
  assert.equal(batch.geometry.index!.count/3,triangles);
  assert.equal(batch.castShadow,distance<145);
  batch.getMatrixAt(0,pose);
  assert.deepEqual(pose.elements.slice(12,15),[10,3,20]);
  assert.deepEqual(hits,trees.map(({x,z})=>({x,z,r:.9})));
 }
 assert.equal(group.children.filter(o=>o instanceof InstancedMesh).reduce((n,o)=>n+o.count,0),2);
});

test('former pine samples leave no mesh or obstacle without moving adjacent trees',()=>{
 const make=vegetationFactory();
 const p={x:100,y:2,z:-3000,s:1,r:.25,rotation:1,tint:.35};
 assert.equal(plantAt(p.x,p.z,p.r),undefined);
 const {group,hits}=make([p]);
 assert.deepEqual(hits,[]);
 group.traverse(o=>assert.ok(!(o instanceof InstancedMesh)));
 const mixed=make([p,{...p,x:102,r:.75}]);
 assert.deepEqual(mixed.hits,[{x:102,z:p.z,r:.45}]);
});
