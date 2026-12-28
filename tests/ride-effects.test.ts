import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {motionAmount,visibleBlur,shaftAmount,RideEffects} from '../src/ride-effects';
import {normalizeSettings} from '../src/settings';
import {configureShadows,shadowPresets} from '../src/graphics';

test('speed blur is opt-out and smooth above city speeds',()=>{
 assert.equal(motionAmount(60,false),0);
 assert.equal(motionAmount(9,true),0);
 assert.ok(motionAmount(18,true)<motionAmount(32,true));
 assert.equal(motionAmount(60,true),1);
 const slow=motionAmount(13,true),fast=motionAmount(34,true);
 assert.equal(visibleBlur(slow,1280,720),0);
 assert.equal(visibleBlur(fast,1280,720),fast);
 assert.ok(visibleBlur(slow,3840,2160)>0);
});
test('live quality changes preserve blur radius, scale sampling and keep shafts high only',()=>{
 const fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 sun.shadow.map=new T.WebGLRenderTarget(32,32);
 const draws:number[][]=[];
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:640,height:360},
  copyFramebufferToTexture(){},
  render(mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>){
   const {blur,pairs,shafts}=mesh.material.uniforms;
   draws.push([blur.value,pairs.value,shafts.value]);
  }};
 for(const [q,count] of [['alto',3],['ultra-baixo',1],['baixo',1],['medio',2],['personalizado',2]] as const){
  const draw=(enabled:boolean,shafts:number)=>fx.render(renderer as unknown as T.WebGLRenderer,camera,sun,new T.Vector3(),motionAmount(42,enabled),shafts,q);
  draw(normalizeSettings({quality:q},'medio').motionBlur,1);
  assert.deepEqual(draws.pop(),[1,count,q==='alto'?1:0]);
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
test('inactive pass costs no copy or draw and active pass preserves renderer state',()=>{
 let copies=0,draws=0;
 const renderer={autoClear:true,info:{autoReset:true},domElement:{width:640,height:360},
  copyFramebufferToTexture(){copies++},render(){draws++;assert.equal(this.autoClear,false)}};
 const fx=new RideEffects(),camera=new T.PerspectiveCamera(),sun=new T.DirectionalLight();
 sun.shadow.map=new T.WebGLRenderTarget(32,32);
 const draw=(b:number,s:number)=>fx.render(renderer as unknown as T.WebGLRenderer,camera,sun,new T.Vector3(),b,s,'alto');
 draw(0,0);assert.deepEqual([copies,draws],[0,0]);
 draw(.01,0);assert.deepEqual([copies,draws],[0,0]);
 draw(0,1);assert.deepEqual([copies,draws],[0,1]);
 fx.render(renderer as unknown as T.WebGLRenderer,camera,sun,null,0,1,'alto');
 assert.deepEqual([copies,draws],[0,2]);
 draw(1,1);assert.deepEqual([copies,draws],[1,3]);
 assert.ok(renderer.autoClear&&renderer.info.autoReset);
 fx.release();sun.shadow.map.dispose();
});
