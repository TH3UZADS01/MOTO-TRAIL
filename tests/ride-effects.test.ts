import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wheelArc,motionAmount,MotionHistory,shaftAmount,RideEffects} from '../src/ride-effects';
import {normalizeSettings} from '../src/settings';
import {configureShadows,shadowPresets} from '../src/graphics';

test('speed blur is opt-out and smooth above city speeds',()=>{
 assert.equal(motionAmount(60,false),0);
 assert.equal(motionAmount(9,true),0);
 assert.ok(motionAmount(18,true)<motionAmount(32,true));
 assert.equal(motionAmount(60,true),1);
 assert.equal(motionAmount(-32,true),motionAmount(32,true));
});
test('reprojection tracks lateral motion at screen center, depth, turns and frame time',()=>{
 const c=new T.PerspectiveCamera(90,1,.04,900),h=new MotionHistory();
 c.position.set(-18000,2,7500);
 const step=(t:number)=>{c.updateMatrixWorld();return h.advance(c,t)};
 const x=(distance:number)=>new T.Vector3(0,0,-distance).applyMatrix4(h.reprojection).x;
 assert.equal(step(0),0);
 c.position.x+=.5;
 const fast=step(1000/60)*x(5);
 assert.ok(Math.abs(fast-.05)<1e-8);
 assert.ok(Math.abs(x(50)/x(5)-.1)<1e-8);
 c.position.x+=1;
 assert.ok(Math.abs(step(1000/20)*x(5)-fast)<1e-8);
 step(65);assert.ok(Math.abs(x(5))<1e-8);
 c.rotation.y=.1;step(81);assert.ok(x(5)<-.09);
 assert.equal(step(300),0);
 c.position.z+=20;assert.equal(step(316),0);
 c.rotation.y+=Math.PI;assert.equal(step(332),0);
 h.reset();assert.equal(step(348),0);
});
test('live quality changes scale blur sampling but preserve sunlight intensity',()=>{
 const fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 sun.shadow.map=new T.WebGLRenderTarget(32,32);
 const draws:number[][]=[];
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:640,height:360},
  copyFramebufferToTexture(){},
  render(mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   const {blur,pairs,shafts}=mesh.material.uniforms;
   draws.push([blur.value,pairs.value,shafts.value]);
  }};
 for(const [q,count] of [['alto',6],['ultra-baixo',2],['baixo',3],['medio',4],['personalizado',4]] as const){
  const draw=(enabled:boolean,shafts:number)=>fx.render(renderer as unknown as T.WebGLRenderer,camera,sun,new T.Vector3(),motionAmount(42,enabled)||null,shafts,q);
  draw(normalizeSettings({quality:q},'medio').motionBlur,.63);
  assert.deepEqual(draws.pop(),[1,count,.63]);
  draw(normalizeSettings({quality:q,motionBlur:false},'medio').motionBlur,0);
  assert.equal(draws.length,0);
 }
 fx.release();sun.shadow.map.dispose();
});
test('scattering follows the sun, canopy and cloud cover',()=>{
 assert.equal(shaftAmount(-.2,1,0,0),0);
 assert.ok(shaftAmount(1,0,0,0)>0);
 assert.ok(shaftAmount(.16,0,0,0)>shaftAmount(1,0,0,0));
 assert.ok(shaftAmount(.8,1,0,0)>shaftAmount(.8,0,0,0));
 assert.ok(shaftAmount(.8,1,0,0)>0);
 assert.ok(shaftAmount(.16,0,0,0)>shaftAmount(.16,0,.4,0));
 assert.equal(shaftAmount(.16,1,1,0),0);
});
test('sunlight reads the current scene depth at rest and follows the camera and shadow map',()=>{
 const scene=new T.Scene(),fx=new RideEffects(),camera=new T.PerspectiveCamera(60,2,.1,600);
 const sun=new T.DirectionalLight();
 sun.shadow.map=new T.WebGLRenderTarget(32,32);
 sun.position.set(0,.15,-1);
 let target:T.WebGLRenderTarget|null=null,depth:T.Texture|null=null,scenes=0;
 const sizes:number[]=[],projected:number[]=[];
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:1200,height:600},
  getContext:()=>({getContextAttributes:()=>({antialias:false})}),
  getRenderTarget:()=>target,setRenderTarget:(t:T.WebGLRenderTarget|null)=>{target=t},
  render(obj:T.Scene|T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   if(obj instanceof T.Scene){scenes++;depth=target?.depthTexture??null;return}
   const u=obj.material.uniforms;
   if(target){
    if(u.extract)return;
    assert.ok(depth);
    assert.equal(u.sceneDepth.value,depth);
    if(u.samplesAO)return;
    assert.equal(u.sunMap.value,sun.shadow.map!.texture);
    sizes.push(target.width);
    projected.push(u.sunUV.value.x);
   }else{
    assert.equal(u.beams.value.image.width,sizes.at(-1));
    assert.equal(u.shafts.value,.7);
    assert.equal(u.blur.value,0);
   }
  }};
 const gl=renderer as unknown as T.WebGLRenderer;
 for(const q of ['alto','medio','baixo','ultra-baixo','personalizado'] as const){
  const exposure=fx.renderScene(gl,scene,camera,0,100,.7);
  fx.render(gl,camera,sun,null,exposure,.7,q);
  assert.equal(target,null);
  assert.ok(renderer.autoClear&&renderer.info.autoReset);
  camera.rotation.y=.25;
 }
 assert.equal(scenes,5);
 assert.deepEqual(sizes,[400,400,240,240,240,240,240,240,240,240]);
 assert.equal(projected[0],.5);
 assert.ok(projected[2]>.5);
 assert.equal(fx.visibleShafts(camera,sun,.7),.7);
 camera.rotation.y=Math.PI;
 assert.equal(fx.visibleShafts(camera,sun,.7),0);
 fx.release();sun.shadow.map.dispose();
});
test('shadow maps follow preset and device limits on a live quality change',()=>{
 const sun=new T.DirectionalLight();
 const renderer={shadowMap:{},capabilities:{maxTextureSize:4096,getMaxAnisotropy:()=>8}};
 for(const q of Object.keys(shadowPresets) as (keyof typeof shadowPresets)[]){
  configureShadows(renderer as T.WebGLRenderer,sun,q);
  assert.equal(sun.shadow.mapSize.x,shadowPresets[q].size);
  assert.equal(sun.shadow.camera.right,shadowPresets[q].range);
 }
 renderer.capabilities.maxTextureSize=1024;
 configureShadows(renderer as T.WebGLRenderer,sun,'alto');
 assert.equal(sun.shadow.mapSize.x,1024);
});
test('SSAO shares depth at rest on every preset, resizes and restores the render target',()=>{
 const scene=new T.Scene(),fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 fx.bloom=false;
 let bound:T.WebGLRenderTarget|null=null,depth:T.Texture|null=null,output:T.Texture|null=null;
 let scenes=0,passes=0,composites=0;
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:960,height:540},
  getContext:()=>({getContextAttributes:()=>({antialias:false})}),
  getRenderTarget:()=>bound,setRenderTarget:(t:T.WebGLRenderTarget|null)=>{bound=t},
  render(obj:T.Scene|T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   if(obj instanceof T.Scene){scenes++;depth=bound?.depthTexture??null;return}
   const u=obj.material.uniforms;
   if(bound){
    passes++;
    assert.ok(depth);
    assert.equal(u.sceneDepth.value,depth);
    assert.ok(u.samplesAO.value>=8);
    assert.ok(bound.width<=Math.ceil(this.domElement.width/2));
    output=bound.texture;
   }else{
    composites++;
    assert.equal(u.occlusion.value,output);
    assert.equal(u.useAO.value,true);
    assert.equal(u.aoSize.value.x,output!.image.width);
    assert.equal(u.blur.value,0);
    assert.equal(u.shafts.value,0);
   }
  }};
 const gl=renderer as unknown as T.WebGLRenderer;
 for(const quality of ['ultra-baixo','baixo','medio','alto','personalizado'] as const){
  const settings=normalizeSettings({quality,motionBlur:false},'medio');
  assert.equal(settings.ambientOcclusion,true);
  renderer.domElement.width+=17;
  const blur=fx.renderScene(gl,scene,camera,0,100);
  fx.render(gl,camera,sun,null,blur,0,quality);
  assert.equal(bound,null);
 }
 assert.deepEqual([scenes,passes,composites],[5,5,5]);
 assert.equal(normalizeSettings({ambientOcclusion:false},'medio').ambientOcclusion,false);
 fx.release();
});
test('bloom filters the scene once per scale on all presets without AO, sun or motion',()=>{
 const scene=new T.Scene(),fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 fx.ambientOcclusion=false;
 let bound:T.WebGLRenderTarget|null=null;
 const chain:T.WebGLRenderTarget[]=[];
 let composites=0;
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:961,height:541},
  getContext:()=>({getContextAttributes:()=>({antialias:false})}),
  getRenderTarget:()=>bound,setRenderTarget:(t:T.WebGLRenderTarget|null)=>{bound=t},
  render(obj:T.Scene|T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   if(obj instanceof T.Scene){assert.ok(bound);chain.push(bound);return}
   const u=obj.material.uniforms;
   if(bound){
    assert.equal(u.source.value,chain.at(-1)!.texture);
    assert.equal(u.extract.value,chain.length===1);
    assert.ok(bound.width<chain.at(-1)!.width);
    chain.push(bound);
   }else{
    assert.equal(chain.length,4);
    assert.equal(u.bloomInner.value,chain[1].texture);
    assert.equal(u.bloomOuter.value,chain[3].texture);
    assert.equal(u.useBloom.value,true);
    assert.equal(u.useAO.value,false);
    composites++;
   }
  }};
 const gl=renderer as unknown as T.WebGLRenderer;
 for(const quality of ['ultra-baixo','baixo','medio','alto','personalizado'] as const){
  chain.length=0;
  renderer.domElement.width+=17;
  assert.equal(normalizeSettings({quality},'medio').bloom,true);
  const exposure=fx.renderScene(gl,scene,camera,0,100);
  fx.render(gl,camera,sun,null,exposure,0,quality);
  assert.equal(bound,null);
  assert.equal(chain[1].width,Math.ceil(renderer.domElement.width/(quality==='ultra-baixo'?6:4)));
 }
 assert.equal(composites,5);
 assert.equal(normalizeSettings({bloom:false},'medio').bloom,false);
 fx.release();
});
test('depth is captured in a single scene draw, restored after cuts and skipped when disabled',()=>{
 let bound:T.WebGLRenderTarget|null=null,scenes=0,draws=0;
 const scene=new T.Scene(),fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 fx.ambientOcclusion=false;
 fx.bloom=false;
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:640,height:360},
  getContext:()=>({getContextAttributes:()=>({antialias:true})}),
  getRenderTarget:()=>bound,setRenderTarget:(t:T.WebGLRenderTarget|null)=>{bound=t},
  render(obj:T.Scene|T.Mesh){
   if(obj===scene){scenes++;return}
   draws++;assert.equal(this.autoClear,false);
  }};
 const gl=renderer as unknown as T.WebGLRenderer;
 const draw=(b:number,t:number)=>{
  const exposure=fx.renderScene(gl,scene,camera,b,t);
  assert.equal(bound,null);
  fx.render(gl,camera,sun,new T.Vector3(),exposure,0,'alto');
  return exposure;
 };
 assert.equal(draw(0,0),null);
 assert.equal(draws,0);
 assert.equal(draw(1,16),0);
 assert.ok(renderer.autoClear&&renderer.info.autoReset);
 assert.ok(draw(1,32)!>0);
 assert.equal(draw(0,48),null);
 assert.equal(draw(1,64),0);
 assert.deepEqual([scenes,draws],[5,3]);
 renderer.render=()=>{assert.ok(bound?.depthTexture);throw Error('interrupted')};
 assert.throws(()=>draw(1,80),/interrupted/);
 assert.equal(bound,null);
 fx.release();
});

test('wheel exposure follows rolling speed and radius, including reverse and lockup',()=>{
 assert.equal(wheelArc(0,.3),0);
 assert.equal(wheelArc(.5,.3),0);
 assert.ok(wheelArc(3,.3)<wheelArc(8,.3));
 assert.ok(wheelArc(8,.3)>wheelArc(8,.4));
 assert.equal(wheelArc(-12,.32),wheelArc(12,.32));
 assert.equal(wheelArc(50,.3),wheelArc(100,.3));
});

test('burnout blurs only the rear wheel and clearing the rig skips the pass',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),fx=new RideEffects();
 fx.bloom=fx.ambientOcclusion=false;
 const rig={wheels:[new T.Group(),new T.Group()],radii:[.3,.32]};
 scene.add(...rig.wheels);
 rig.wheels[0].position.set(1,2,-4);
 rig.wheels[0].rotation.y=Math.PI/2;
 const gl={domElement:{width:640,height:360},getContext:()=>({getContextAttributes:()=>null}),
  getRenderTarget:()=>null,setRenderTarget:()=>{},autoClear:true,info:{autoReset:true},
  render(obj:T.Scene|T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   if(obj instanceof T.Scene){obj.updateMatrixWorld();return}
   const {spins,hubs}=obj.material.uniforms;
   assert.equal(spins.value[0].w,wheelArc(12,.3));
   assert.ok(Math.abs(spins.value[0].z+1)<1e-6);
   assert.equal(spins.value[1].w,0);
   assert.deepEqual(hubs.value[0].toArray(),[1,2,-4,.3]);
  }} as unknown as T.WebGLRenderer;
 const blur=fx.renderScene(gl,scene,camera,0,0,0,rig,12,0);
 assert.equal(blur,0);
 fx.render(gl,camera,new T.DirectionalLight(),rig.wheels[0].position,blur,0,'medio');
 assert.equal(fx.renderScene(gl,scene,camera,0,16),null);
 fx.release();
});
