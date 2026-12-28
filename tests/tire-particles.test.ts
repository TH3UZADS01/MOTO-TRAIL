import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {routes,surface} from '../src/terrain';
import {TireParticles,tireParticleEmissionRate,tireParticleScale,TIRE_PARTICLE_CONFIG} from '../src/tire-particles';

test('tyre sprites keep compact screens unchanged and scale with the rendered short edge',()=>{
 assert.equal(tireParticleScale(844*1.5,390*1.5),1);
 assert.equal(tireParticleScale(390,844),1);
 assert.equal(tireParticleScale(1920,1080),1.8);
 assert.equal(tireParticleScale(2560,1080),1.8);
 assert.equal(tireParticleScale(2560,1440),2.4);
});

test('resizing and switching render targets refresh sprite scale without changing the plume',()=>{
 const fx=new TireParticles(new T.Scene(),()=>.5);
 try{
  fx.update('terra',20,new T.Object3D(),0,.1);
  const count=fx.count;
  assert.ok(count>0);
  const material=fx.points.material as T.ShaderMaterial;
  for(const [w,h,scale] of [[1920,1080,1.8],[512,192,1],[1280,720,1.2]]){
   const renderer={getCurrentViewport:(v:T.Vector4)=>v.set(0,0,w,h)} as T.WebGLRenderer;
   fx.points.onBeforeRender(renderer,new T.Scene(),new T.Camera(),fx.points.geometry,material,new T.Group());
   assert.equal(material.uniforms.viewportScale.value,scale);
   assert.equal(fx.count,count);
  }
 }finally{fx.dispose()}
});

test('emission rate follows speed and stops on asphalt or at rest',()=>{
 assert.equal(tireParticleEmissionRate('asfalto',20),0);
 assert.equal(tireParticleEmissionRate('terra',0),0);
 assert.equal(tireParticleEmissionRate('grama',TIRE_PARTICLE_CONFIG.minimumSpeed-.01),0);
 assert.ok(tireParticleEmissionRate('terra',20)>tireParticleEmissionRate('terra',5));
 assert.ok(tireParticleEmissionRate('grama',20)>tireParticleEmissionRate('grama',5));
});

test('an unloaded rear tyre cannot emit even with throttle, slip or smoke, and old plumes fade',()=>{
 const wheel=new T.Object3D(),fx=new TireParticles(new T.Scene(),()=>.5);
 try{
  for(const surface of ['terra','cascalho','lama','grama','areia','asfalto']){
   const tick=(grounded:boolean)=>fx.update(surface,35,wheel,0,.1,true,1,6,0,grounded);
   tick(false);
   assert.equal(fx.count,0,surface);
   tick(true);
   const count=fx.count;
   assert.ok(count>0,surface);
   wheel.position.y=4;
   tick(false);
   assert.equal(fx.count,count,surface);
   for(let i=0;i<28;i++)tick(false);
   assert.equal(fx.count,0,surface);
   wheel.position.y=0;
  }
 }finally{fx.dispose()}
});

test('terrain detection selects only matching dirt or grass particles near the rear wheel',()=>{
 const dirt=routes.find(route=>route.id==='ridge')!.points[180],grass={x:-5000,z:-5000};
 assert.equal(surface(dirt.x,dirt.z),'terra');
 assert.equal(surface(grass.x,grass.z),'grama');
 const scene=new T.Scene(),wheel=new T.Object3D();wheel.position.set(0,.28,-1);scene.add(wheel);
 const effects=new TireParticles(scene,()=>.5);
 try{
  effects.update(surface(dirt.x,dirt.z),20,wheel,0,.1);
  assert.equal(effects.surface,'terra');
  assert.ok(effects.count>0);
  const firstPosition=effects.points.geometry.getAttribute('position');
  assert.ok(firstPosition.getZ(0)<wheel.position.z,'particles trail the rear tire');
  const dirtLeaf=effects.points.geometry.getAttribute('particleLeaf');
  assert.equal(dirtLeaf.getX(0),0);
  const dirtColor=effects.points.geometry.getAttribute('particleColor');
  assert.ok(dirtColor.getX(0)>dirtColor.getY(0),'dirt particles are brown');
  effects.update(surface(grass.x,grass.z),20,wheel,0,.1);
  assert.equal(effects.surface,'grama');
  assert.ok(effects.count>0);
  const grassLeaf=effects.points.geometry.getAttribute('particleLeaf');
  const leaf=Array.from({length:effects.count},(_,i)=>i).find(i=>grassLeaf.getX(i)===1)!;assert.ok(leaf>=0);
  const grassColor=effects.points.geometry.getAttribute('particleColor');
  assert.ok(grassColor.getY(leaf)>grassColor.getX(leaf),'grass fragments are green');
  effects.update('asfalto',20,wheel,0,.1);
  for(let i=0;i<32;i++)effects.update('asfalto',20,wheel,0,.1);
  assert.equal(effects.count,0,'the old trail dissipates and asphalt emits no dust');
 }finally{effects.dispose()}
});

test('stopped bike emits no new particles and active particles fade out',()=>{
 const scene=new T.Scene(),wheel=new T.Object3D();wheel.position.y=.28;scene.add(wheel);
 const effects=new TireParticles(scene,()=>.5);
 try{
  effects.update('terra',25,wheel,0,.1);
  const spawned=effects.count;
  assert.ok(spawned>0&&spawned<=TIRE_PARTICLE_CONFIG.capacity);
  effects.update('terra',0,wheel,0,.1);
  assert.equal(effects.count,spawned);
  for(let i=0;i<30;i++)effects.update('terra',0,wheel,0,.1);
  assert.equal(effects.count,0);
 }finally{effects.dispose()}
});
