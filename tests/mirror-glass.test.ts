import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {mirrorDonors} from '../src/custom-kit.mjs';
import {assignLocalBikeLayer,LOCAL_BIKE_LAYER} from '../src/rear-view-mirror';
import {normalizeSettings} from '../src/settings';
import {createBike,disposeBike} from '../src/vehicle-models';

const texture=new T.Texture();
test('Twister replaces both broken shells and uses the recessed panes for reflections',()=>{
 const bike=createBike('twister');
 try{
  const mounts=bike.steering.children.filter(m=>m.name==='FactoryMirror');
  assert.equal(mounts.length,2);
  assert.equal(bike.steering.getObjectByName('Steering_espelho.002')!.visible,false);
  const plastic=bike.steering.getObjectByName('Steering_plastico_fosco.002') as T.Mesh;
  const {index,attributes:{position}}=plastic.geometry;
  for(let i=0;i<index!.count;i++){
   const v=index!.getX(i);
   if(Math.abs(position.getX(v))>.19&&position.getZ(v)<-.03)assert.ok(position.getY(v)<0);
  }
  for(const mount of mounts){
   for(const part of ['housing','stem','seal','glass']){
    const mesh=mount.getObjectByName('Twister '+part) as T.Mesh;
    mesh.geometry.computeBoundingBox();
    assert.ok(!mesh.geometry.boundingBox!.isEmpty());
   }
  }
  bike.reflectMirrors(texture);
  for(const pane of lenses(bike))assert.equal(pane.position.z,0);
  bike.applyStyle({mirrors:'none'});
  assert.ok(mounts.every(m=>!m.visible));
  bike.applyStyle({});
  assert.ok(mounts.every(m=>m.visible));
  bike.reflectMirrors(texture);
  assert.equal(lenses(bike).length,2);
 }finally{disposeBike(bike)}
});

function lenses(bike:ReturnType<typeof createBike>){
 const result:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[];
 bike.root.traverseVisible(o=>{
  if(o instanceof T.Mesh&&o.parent?.name==='Mirror reflections')result.push(o);
 });
 return result;
}

test('factory reflections follow the glass, not the whole mirror assembly',()=>{
 for(const id of mirrorDonors){
  const bike=createBike(id);
  try{
   assignLocalBikeLayer(bike.root);
   bike.setSteering(.35);
   assert.ok(bike.reflectMirrors(texture),id);
   const panes=lenses(bike);
   assert.equal(panes.length,id==='cub'||id==='caloi'?1:2,id);
   for(const pane of panes){
    assert.equal(pane.layers.mask,1<<LOCAL_BIKE_LAYER);
    assert.equal(pane.material.map,texture);
    const size=pane.geometry.boundingBox!.getSize(new T.Vector3());
    assert.ok(size.x>.035&&size.x<.22&&size.y>.035&&size.y<.16,id+': '+size.toArray());
    const uv=pane.geometry.attributes.uv;
    let sum=0;
    for(let i=0;i<uv.count;i++){
     assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1);
     sum+=uv.getX(i);
    }
    assert.equal(sum/uv.count>.5,pane.name==='Left reflection');
   }
   bike.reflectMirrors(null);
   assert.equal(lenses(bike).length,0);
   const replacement=new T.Texture();
   bike.reflectMirrors(replacement);
   assert.equal(lenses(bike)[0].material.map,replacement);
   bike.applyStyle({mirrors:'none'});
   assert.equal(bike.reflectMirrors(texture),false);
   assert.equal(lenses(bike).length,0);
   bike.applyStyle({});
   bike.reflectMirrors(texture);
   assert.equal(lenses(bike)[0],panes[0]);
  }finally{disposeBike(bike)}
 }
});

test('each workshop pair provides two live lenses, including reflected donors',()=>{
 const bike=createBike('cg150');
 try{
  assignLocalBikeLayer(bike.root);
  assert.equal(bike.reflectMirrors(texture),false);
  for(const mirrors of mirrorDonors){
   bike.applyStyle({mirrors});
   assert.ok(bike.reflectMirrors(texture),mirrors);
   assert.equal(lenses(bike).length,2,mirrors);
  }
 }finally{disposeBike(bike)}
});

test('physical and virtual mirror preferences persist independently',()=>{
 for(const bikeMirrors of [false,true]){
  const settings=normalizeSettings({bikeMirrors,rearMirror:!bikeMirrors},'alto');
  assert.equal(settings.bikeMirrors,bikeMirrors);
  assert.equal(settings.rearMirror,!bikeMirrors);
 }
});
