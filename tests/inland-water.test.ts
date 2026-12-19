import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {dam} from '../src/alem-da-rodovia';
import {height,deepWater} from '../src/terrain';
import {reservoir,tailwater,shoreline} from '../src/interior-terrain';
import {interiorWaters} from '../src/interior-scenery';
import {inlandWater,channelGeometry} from '../src/inland-water';

test('dam crest stays dry and level between the two shorelines',()=>{
 assert.ok(shoreline(reservoir).every(p=>p.z<=dam.z-12));
 assert.ok(shoreline(tailwater).every(p=>p.z>=dam.z+20));
 for(let dx=-300;dx<=300;dx+=10){
  assert.equal(height(dam.x+dx,dam.z),dam.level+5);
  assert.equal(deepWater(dam.x+dx,dam.z),false);
 }
 assert.equal(deepWater(dam.x+208,dam.z+110),false);
});

test('spillway moves and lands in deep water below the dam',()=>{
 const scene=new T.Scene(),update=interiorWaters(scene,inlandWater().lake);
 const curtain=scene.getObjectByName('Cascatas') as T.Mesh;
 const pos=curtain.geometry.attributes.position;
 const point=(i:number)=>curtain.localToWorld(new T.Vector3().fromBufferAttribute(pos,i));
 update(dam.x,dam.z,1000);
 const lip=point(0),end=point(pos.count-1);
 assert.ok(Math.abs(lip.y-reservoir.level)<1);
 assert.ok(Math.abs(end.y-tailwater.level)<1);
 assert.ok(deepWater(end.x,end.z));
 update(dam.x,dam.z,1500);
 assert.ok(point(0).distanceTo(lip)>0);
 update(dam.x+1200,dam.z,2000);
 assert.equal(curtain.parent!.visible,false);
});

test('river sections share their banks and water animation clock',()=>{
 const a=new T.Vector3(0,2,0),b=new T.Vector3(2,1,10),c=new T.Vector3(3,0,20);
 const left=channelGeometry([a,b],20),right=channelGeometry([b,c],20);
 for(const key of ['position','color']){
  const data=left.attributes[key].array;
  assert.deepEqual(data.slice(data.length/2),right.attributes[key].array.slice(0,data.length/2));
 }
 assert.ok(left.attributes.normal.getY(0)>0);
 const water=inlandWater();
 const shaders=[water.lake,water.river].map(mat=>{
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.match(shader.fragmentShader,/normal=normalize\(normal\+ripple\)/);
  return shader;
 });
 water.update(1500);
 for(const shader of shaders)assert.equal(shader.uniforms.waterTime.value,1.5);
});
