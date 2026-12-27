import {test} from 'node:test';
import assert from 'node:assert/strict';
import {InstancedMesh} from 'three';
import {biomeAt,biomeColor,plantAt,keepWildDetail,detailVerge} from '../src/biomes';
import {vegetationFactory} from '../src/vegetation';
test('biomes form a continuous normalized blend with deterministic vegetation',()=>{
 for(let x=-500;x<7000;x+=120)for(let z=-4000;z<1500;z+=120){const a=biomeAt(x,z),b=biomeAt(x+.1,z);assert.ok(Math.abs(Object.values(a).reduce((s,n)=>s+n,0)-1)<1e-8);for(const k of Object.keys(a) as (keyof typeof a)[]){assert.ok(a[k]>=0&&a[k]<=1);assert.ok(Math.abs(a[k]-b[k])<.01)}assert.ok(biomeColor(x,z).toArray().every(Number.isFinite));assert.equal(plantAt(x,z,.25),plantAt(x,z,.25))}
});
test('vegetation instance bounds are finite and trunk colliders match placements',()=>{
 const make=vegetationFactory(),sample={x:100,y:10,z:-3000,s:1,r:.6,rotation:1,tint:.4},a=make([sample]),b=make([sample]);assert.deepEqual(a.hits,b.hits);assert.equal(a.hits.length,1);a.group.traverse((o:any)=>{if(o.isInstancedMesh&&o.count)assert.ok(Number.isFinite(o.boundingSphere.radius))});
});

test('trees, grass and rocks keep the verge, thin out in patches and survive reloads deterministically',()=>{
 let retained=0,all=0;
 for(let x=-800;x<=800;x+=13)for(let z=-800;z<=800;z+=13){
  const far=keepWildDetail(x,z,Infinity);
  assert.equal(keepWildDetail(x,z,28),true);
  assert.equal(keepWildDetail(x,z,detailVerge),far);
  if(far){
   assert.ok(keepWildDetail(x,z,40));
   retained++;
  }
  all++;
 }
 assert.ok(retained/all>.20&&retained/all<.26);
});
test('only retained trees have trunk instances and colliders, with no unused slots',()=>{
 const make=vegetationFactory();
 const sample={y:2,z:-3000,s:1,r:.55,rotation:1,tint:.3};
 const trees=Array.from({length:120},(_,i)=>({...sample,x:i*5})).filter(p=>keepWildDetail(p.x,p.z,100));
 const {group,hits}=make(trees);
 assert.ok(trees.length>0&&trees.length<60);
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
