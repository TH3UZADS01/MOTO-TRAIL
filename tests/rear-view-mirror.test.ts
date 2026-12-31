import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {assignLocalBikeLayer,createMirroredQuadGeometry,enableLocalBikeLayer,LOCAL_BIKE_LAYER,REAR_MIRROR_DEFAULTS,rearMirrorCaptureDue,RearViewMirror,updateRearViewCamera} from '../src/rear-view-mirror';
import {Ride} from '../src/riding';

test('physical mirrors can capture without a HUD and share one pass with the overlay',()=>{
 let renders=0;
 const renderer={
  shadowMap:{autoUpdate:true},autoClear:true,
  getViewport(){return new T.Vector4()},getScissor(){return new T.Vector4()},
  getScissorTest(){return false},getRenderTarget(){return null},
  setRenderTarget(){},setViewport(){},setScissor(){},setScissorTest(){},
  render(){renders++}
 };
 const slot={classList:{toggle(){}}} as unknown as HTMLElement;
 const mirror=new RearViewMirror(renderer as unknown as T.WebGLRenderer,slot,{enabled:false});
 const scene=new T.Scene(),ride=new Ride();
 mirror.setActive(true);
 mirror.setPhysical(true);
 assert.equal(mirror.showing,false);
 mirror.capture(scene,ride,100);
 mirror.renderOverlay();
 assert.equal(renders,1);
 const low=mirror.texture;
 mirror.setConfiguration({width:768});
 assert.notEqual(mirror.texture,low);
 mirror.setEnabled(true);
 mirror.capture(scene,ride,200);
 mirror.capture(scene,ride,201);
 assert.equal(renders,2);
 mirror.setPhysical(false);
 assert.equal(mirror.showing,true);
 mirror.setEnabled(false);
 mirror.capture(scene,ride,300);
 assert.equal(renders,2);
 mirror.dispose();
});

test('overlay uses CSS measurements from the observer, including after a resize',t=>{
 let notify=()=>{},reads=0,top=14,detached=false;
 const viewport=new EventTarget();
 Object.assign(globalThis,{window:Object.assign(viewport,{innerHeight:720}),ResizeObserver:class {
  constructor(fn:()=>void){notify=fn}
  observe(){} unobserve(){} disconnect(){detached=true}
 }});
 t.after(()=>{Reflect.deleteProperty(globalThis,'window');Reflect.deleteProperty(globalThis,'ResizeObserver')});
 const y:number[]=[];
 const renderer={
  autoClear:true,getViewport(){return new T.Vector4()},getScissor(){return new T.Vector4()},
  getScissorTest(){return false},setViewport(_x:unknown,bottom?:number){if(bottom!==undefined)y.push(bottom)},
  setScissor(){},setScissorTest(){},render(){}
 };
 const slot={classList:{toggle(){}},getBoundingClientRect(){reads++;return {left:10,bottom:top+128,width:256,height:128}}};
 const mirror=new RearViewMirror(renderer as unknown as T.WebGLRenderer,slot as unknown as HTMLElement);
 mirror.setActive(true);mirror.renderOverlay();
 assert.equal(reads,0);
 notify();mirror.renderOverlay();mirror.renderOverlay();
 assert.equal(reads,1);
 top=58;viewport.dispatchEvent(new Event('resize'));notify();mirror.renderOverlay();
 assert.deepEqual(y,[578,578,534]);
 mirror.dispose();assert.equal(detached,true);
});

test('mirror reuses main world transforms and restores automatic updates even on draw failure',()=>{
 const scene=new T.Scene(),ride=new Ride();
 const renderer={
  shadowMap:{autoUpdate:true},autoClear:true,
  getViewport(){return new T.Vector4()},getScissor(){return new T.Vector4()},
  getScissorTest(){return false},getRenderTarget(){return null},
  setRenderTarget(){},setViewport(){},setScissor(){},setScissorTest(){},
  render(){assert.equal(scene.matrixWorldAutoUpdate,false);throw Error('draw')}
 };
 const element={classList:{toggle(){}}} as unknown as HTMLElement;
 const mirror=new RearViewMirror(renderer as unknown as T.WebGLRenderer,element);
 mirror.setActive(true);
 assert.throws(()=>mirror.capture(scene,ride,100,undefined,()=>{}),/draw/);
 assert.equal(scene.matrixWorldAutoUpdate,true);
 assert.equal(renderer.shadowMap.autoUpdate,true);
 mirror.dispose();
});

test('rear camera follows the bike and points opposite its heading',()=>{
 const ride=new Ride(),camera=new T.PerspectiveCamera(REAR_MIRROR_DEFAULTS.fov,2,.1,REAR_MIRROR_DEFAULTS.far);
 ride.x=12;ride.y=3;ride.z=-8;ride.heading=0;updateRearViewCamera(camera,ride);
 assert.deepEqual(camera.position.toArray(),[12,3+REAR_MIRROR_DEFAULTS.mountHeight,-8]);
 const direction=camera.getWorldDirection(new T.Vector3());
 assert.ok(direction.z<-.999);
 ride.heading=Math.PI/2;updateRearViewCamera(camera,ride);
 assert.ok(camera.getWorldDirection(new T.Vector3()).x<-.999);
});

test('rear camera projects lateral positions as a mirror would',()=>{
 const ride=new Ride(),camera=new T.PerspectiveCamera(REAR_MIRROR_DEFAULTS.fov,2,.1,REAR_MIRROR_DEFAULTS.far);
 ride.heading=0;updateRearViewCamera(camera,ride);
 const pointInRearView=new T.Vector3(1,ride.y+REAR_MIRROR_DEFAULTS.mountHeight,-10).project(camera);
 assert.ok(pointInRearView.x>0,'a point to the bike right is captured on the camera right');
 const uv=createMirroredQuadGeometry().getAttribute('uv');
 assert.equal(uv.getX(0),1,'the display reverses horizontal image coordinates');
});

test('rear capture cadence defaults to 20 FPS and can be reduced',()=>{
 assert.equal(REAR_MIRROR_DEFAULTS.width,512);
 assert.equal(REAR_MIRROR_DEFAULTS.height,256);
 assert.equal(REAR_MIRROR_DEFAULTS.fps,20);
 assert.equal(rearMirrorCaptureDue(1000,1049,20),false);
 assert.equal(rearMirrorCaptureDue(1000,1050,20),true);
 assert.equal(rearMirrorCaptureDue(1000,1067,15),true);
});

test('local bike layer is visible to the main camera but excluded from rear view',()=>{
 const bike=new T.Group(),rider=new T.Group(),remoteBike=new T.Group(),camera=new T.PerspectiveCamera(),mirrorCamera=new T.PerspectiveCamera();
 bike.add(rider);assignLocalBikeLayer(bike);enableLocalBikeLayer(camera);mirrorCamera.layers.disable(LOCAL_BIKE_LAYER);
 assert.equal(bike.layers.test(camera.layers),true);
 assert.equal(rider.layers.test(camera.layers),true);
 assert.equal(bike.layers.test(mirrorCamera.layers),false);
 assert.equal(remoteBike.layers.test(mirrorCamera.layers),true);
});
