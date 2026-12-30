import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {regionalScenery} from '../src/regional-scenery';
import {tailwater} from '../src/interior-terrain';
import {tracks,villages,interior} from '../src/map-layout';
import {contactSurface} from '../src/terrain';
import {makeLandscapeLife} from '../src/landscape-life';

test('dirt roads have no alternating sand, mud or gravel sections',()=>{
 for(const t of tracks)if(t.surface==='terra'){
  for(const p of t.points){
   const floor=contactSurface(p.x,p.z);
   assert.ok(['terra','asfalto','paralelepipedo'].includes(floor),t.id+' '+floor);
  }
 }
});

test('leaves fall near the player, respond to wind and disappear away from the grove',()=>{
 const scene=new T.Scene();
 const update=makeLandscapeLife(scene,new Map([['0,0',[{x:8,y:0,z:8,color:0xffcc11,scale:1,dx:0,dz:0}]]]));
 const leaves=scene.children[0].children[0] as T.InstancedMesh;
 update(8,0,8,12,1,0,0);
 assert.ok(leaves.visible&&leaves.count>0);
 const m=new T.Matrix4();leaves.getMatrixAt(0,m);
 const y=m.elements[13],x=m.elements[12];
 update(8,0,8,12,1,2,0);leaves.getMatrixAt(0,m);
 assert.ok(m.elements[12]>x);
 update(8,0,8,12,2,2,0);leaves.getMatrixAt(0,m);
 assert.ok(m.elements[13]<y);
 update(50,0,8,12,3,2,0);
 assert.equal(leaves.visible,false);
});

test('Vila do Ipê has all three blossom colours beside its cobbled street',()=>{
 const grove=regionalScenery(()=>{},()=>true),v=villages[0];
 const trees=[...grove.values()].flat().filter(t=>Math.abs(t.x-v.x-10)<9&&Math.abs(t.z-v.z)<47);
 assert.equal(new Set(trees.map(t=>t.color)).size,3);
 assert.ok(trees.every(t=>Math.abs(t.x-v.x-10)>4));
});

test('balloon, marsh flock and forest lights respect time and location',()=>{
 const scene=new T.Scene(),update=makeLandscapeLife(scene,new Map());
 const [,lights,balloon,wings,bodies]=scene.children[0].children;
 const trail=interior.forest.points[120];
 update(0,0,0,7,0,0,0);
 assert.ok(balloon.visible&&!lights.visible&&!wings.visible);
 update(tailwater.x,10,tailwater.z,17,0,0,0);
 assert.ok(!balloon.visible&&wings.visible&&bodies.visible);
 update(trail.x,0,trail.z,22,0,0,0);
 assert.ok(lights.visible&&!wings.visible&&!bodies.visible);
 update(0,0,0,22,0,0,0);
 assert.ok(!lights.visible);
});
