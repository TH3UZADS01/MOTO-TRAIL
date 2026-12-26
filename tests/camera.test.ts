import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FollowCamera,CAMERA_TUNING} from '../src/camera';
import {Ride} from '../src/riding';
import {FIRST_PERSON_CAMERA_HEIGHT_OFFSET} from '../src/rider';
import {Group,Vector3} from 'three';
import {cameraControlNames,cameraControls,type CameraPreferences} from '../src/camera-preferences';
import {load,save} from '../src/persistence';
import {interior} from '../src/map-layout';

test('forest bumps move the bike more than the first-person horizon',()=>{
 const ride=new Ride(),view=new FollowCamera(),dir=new Vector3(),path=interior.forest.points;
 view.toggle();
 ride.x=path[180].x;ride.z=path[180].z;
 ride.heading=Math.atan2(path[181].x-ride.x,path[181].z-ride.z);ride.contact();
 let bikeMotion=0,gazeMotion=0,lastPitch=ride.pitch,lastGaze=ride.pitch;
 for(const p of path.slice(181,221)){
  for(let i=0;Math.hypot(p.x-ride.x,p.z-ride.z)>.25;i++){
   assert.ok(i<75);
   ride.heading=Math.atan2(p.x-ride.x,p.z-ride.z);ride.speed=8;
   ride.step(1/60,0,0,0,[]);view.update(ride,1/60);
   const gaze=Math.asin(view.camera.getWorldDirection(dir).y)+CAMERA_TUNING.lookDown;
   bikeMotion+=Math.abs(ride.pitch-lastPitch);gazeMotion+=Math.abs(gaze-lastGaze);
   lastPitch=ride.pitch;lastGaze=gaze;
  }
 }
 assert.ok(bikeMotion>1&&gazeMotion<bikeMotion*.4,JSON.stringify({bikeMotion,gazeMotion}));
});

test('stabilization follows long hills and responds immediately to manual look and resets',()=>{
 for(const fps of [30,60,120]){
  const ride=new Ride(),view=new FollowCamera(),dir=new Vector3();
  const gaze=()=>Math.asin(view.camera.getWorldDirection(dir).y)+CAMERA_TUNING.lookDown;
  view.toggle();view.update(ride,1/fps);
  ride.pitch=.17;
  for(let i=0;i<fps;i++)view.update(ride,1/fps);
  assert.ok(Math.abs(gaze()-.17)<.002);
  view.pitch=.3;view.update(ride,1/fps);
  assert.ok(Math.abs(gaze()-.47)<.002);
  view.initialized=false;ride.pitch=-.1;view.update(ride,1/fps);
  assert.ok(Math.abs(gaze()-.2)<1e-6);
 }
});

test('mount and dismount meet the riding camera at the saddle without a jump',()=>{
 const view=new FollowCamera(),ride=new Ride(),head=new Group();
 view.orbit=.55;view.pitch=.24;
 view.update(ride,1/60);
 for(const direction of [1,-1]){
  for(let i=0;i<=81;i++){
   const progress=direction===1?i/81:1-i/81;
   const blend=progress*progress*(3-2*progress);
   const previous=view.camera.position.clone();
   view.followWalker(ride.x+.72*blend,ride.y,ride.z,ride.heading,1/60,head,blend);
   assert.ok(previous.distanceTo(view.camera.position)<.12);
  }
 }
 const end=view.camera.position.clone();
 view.update(ride,1/60);
 assert.ok(end.distanceTo(view.camera.position)<1e-6);
});

test('vertical input follows screen direction on foot and on the bike in both views',()=>{
 for(const firstPerson of [false,true])for(const walking of [false,true]){
  const gazeY=(deltaY:number)=>{
   const view=new FollowCamera(),ride=new Ride();
   if(firstPerson)view.toggle();
   view.lookVertical(deltaY);
   if(walking)view.followWalker(ride.x,ride.y,ride.z,0,1/60,new Group());
   else view.update(ride,1/60);
   return view.camera.getWorldDirection(new Vector3()).y;
  };
  const neutral=gazeY(0);
  assert.ok(gazeY(-.2)>neutral);
  assert.ok(gazeY(.2)<neutral);
 }
});

test('camera recenters by the shortest arc and external return takes three seconds',()=>{
 for(const fps of [30,60,120])for(const sign of [-1,1]){
  const c=new FollowCamera();c.orbit=sign*(10*Math.PI+1);c.pitch=.5;
  c.recenter(1/fps,true);
  assert.ok(Math.abs(c.orbit-sign)<1e-10);
  for(let i=0;i<fps*1.5;i++)c.recenter(1/fps,false);
  assert.ok(Math.abs(c.orbit-sign*.5)<1e-8);
  for(let i=0;i<fps*1.5;i++)c.recenter(1/fps,false);
  assert.ok(Math.abs(c.orbit)<1e-8&&Math.abs(c.pitch)<1e-8);
  c.orbit=2;c.recenter(1/fps,true);c.recenter(1,false);
  c.orbit=-1;c.recenter(1/fps,true);assert.equal(c.orbit,-1);
  c.recenter(3,false);assert.ok(Math.abs(c.orbit)<1e-10);
  c.toggle();c.orbit=10*Math.PI+.8;c.recenter(.1,false);
  assert.ok(c.orbit>0&&c.orbit<.8);
 }
});

test('third person orbit keeps its radius at high speed and isolates chassis motion',()=>{
 for(const speed of [0,15,75]){
  const r=new Ride(),c=new FollowCamera();r.heading=0;r.speed=speed;
  for(let i=0;i<120;i++){
   r.z+=speed/60;r.lean=Math.sin(i)*.5;r.pitch=Math.sin(i)*.2;r.wheelie=.5;
   c.orbit=i/119*Math.PI/2;c.update(r,1/60);
   const dx=c.camera.position.x-r.x,dz=c.camera.position.z-r.z;
   assert.ok(Math.abs(Math.hypot(dx,dz)-6)<1e-8);
   assert.ok(Math.abs(Math.atan2(-dx,-dz)-c.orbit)<1e-8);
  }
  const before=c.camera.position.clone();
  r.lean=-.7;r.pitch=.4;r.brakeInput=1;c.update(r,1/60);
  assert.ok(c.camera.position.distanceTo(before)<1e-8);
 }
});

test('walking camera follows the eyes and keeps the movement heading while strafing',()=>{
 const view=new FollowCamera(),head=new Group();
 head.position.set(3,2,4);head.rotation.y=Math.PI;
 view.toggle();view.orbit=Math.PI/2;view.pitch=.2;
 view.followWalker(3,0,4,0,1/60,head);
 assert.ok(view.camera.position.distanceTo(head.localToWorld(new Vector3(0,0,.10)))<1e-6);
 assert.ok(view.camera.getWorldDirection(new Vector3()).distanceTo(new Vector3(Math.cos(.2),Math.sin(.2),0))<1e-6);
 view.toggle();view.followWalker(3,0,4,0,1/60,head);
 assert.ok(view.camera.position.distanceTo(head.position)>4);
});
test('first person FOV is smooth, speed dependent and contracts under braking',()=>{const r=new Ride(),c=new FollowCamera();c.toggle();r.speed=r.spec.maxSpeed;c.update(r,1/60);assert.ok(c.camera.fov>70&&c.camera.fov<75);for(let i=0;i<180;i++)c.update(r,1/60);assert.ok(c.camera.fov>94);r.brakeInput=1;for(let i=0;i<90;i++)c.update(r,1/60);assert.ok(c.camera.fov<92);r.speed=0;r.brakeInput=0;for(let i=0;i<180;i++)c.update(r,1/60);assert.ok(Math.abs(c.camera.fov-CAMERA_TUNING.baseFov)<.1)});
test('first person camera pivots at the dynamic neck without an orbital offset',()=>{
 const r=new Ride(),c=new FollowCamera(),body=new Group(),neck=new Vector3(0,1.55,-.18);
 c.toggle();r.heading=0;r.speed=20;r.y=0;
 body.position.set(r.x,r.y,r.z);
 c.update(r,1/60,1.48,body,neck);
 const pivot=c.camera.position.clone();
 const expected=neck.clone();body.localToWorld(expected);expected.z-=.0;
 assert.ok(pivot.distanceTo(expected)<1e-6);
 c.orbit=Math.PI/2;c.update(r,1/60,1.48,body,neck);
 assert.ok(c.camera.position.distanceTo(expected)<1e-6);
 c.orbit=-Math.PI;c.update(r,1/60,1.48,body,neck);
 assert.ok(c.camera.position.distanceTo(expected)<1e-6);
});
test('first person neck pivot is raised without changing its horizontal position',()=>{
 assert.equal(FIRST_PERSON_CAMERA_HEIGHT_OFFSET,.15);
});
test('collision emits its lost speed once, small contacts cannot repeatedly shake camera',()=>{const r=new Ride();r.speed=15;r.step(1/60,0,0,0,[{x:r.x+Math.sin(r.heading),z:r.z+Math.cos(r.heading),r:2}]);assert.ok(r.takeImpact()>14);assert.equal(r.takeImpact(),0);r.step(1/60,1,0,0,[{x:r.x+Math.sin(r.heading),z:r.z+Math.cos(r.heading),r:2}]);assert.ok(r.takeImpact()<1)});

test('impact recoil decays and braking advances the first-person camera',()=>{const r=new Ride(),c=new FollowCamera();c.toggle();r.speed=12;c.update(r,1/60);r.brakeInput=1;for(let i=0;i<90;i++)c.update(r,1/60);const forward=(c.camera.position.x-r.x)*Math.sin(r.heading)+(c.camera.position.z-r.z)*Math.cos(r.heading);assert.ok(forward>.06);r.brakeInput=0;for(let i=0;i<120;i++)c.update(r,1/60);r.speed=18;r.step(1/60,0,0,0,[{x:r.x+Math.sin(r.heading),z:r.z+Math.cos(r.heading),r:2}]);c.update(r,1/60);assert.ok(Math.hypot(c.camera.position.x-r.x,c.camera.position.z-r.z)>.03);for(let i=0;i<120;i++)c.update(r,1/60);assert.ok(Math.hypot(c.camera.position.x-r.x,c.camera.position.z-r.z)<.001)});

test('wheelie raises and advances the first-person pivot along the bike heading until touchdown',()=>{
 const ride=new Ride(),view=new FollowCamera(),body=new Group(),neck=new Vector3(0,1.5,0);
 ride.heading=Math.PI/2;view.toggle();view.orbit=-Math.PI/2;
 const position=(angle:number)=>{
  ride.wheelie=angle;view.update(ride,1/60,1.48,body,neck);
  return view.camera.position.clone().sub(neck);
 };
 assert.equal(position(0).length(),0);
 const partial=position(.4),full=position(.9);
 assert.ok(partial.y>0 && partial.y<full.y && partial.x>0 && partial.x<full.x);
 assert.ok(Math.abs(full.z)<1e-8);
 assert.equal(position(0).length(),0);
 ride.fallen=true;assert.equal(position(.9).length(),0);
});

const defaultView=Object.fromEntries(cameraControlNames.map(name=>[name,cameraControls[name].initial])) as CameraPreferences;

test('camera preferences offset the chase camera and reset to its original pose',()=>{
 const ride=new Ride(),view=new FollowCamera();
 ride.heading=0;
 view.update(ride,1/60);
 const stock=view.camera.position.clone();
 const direction=view.camera.getWorldDirection(new Vector3());
 view.setPreferences({...defaultView,cameraDistance:5,cameraHeight:2,cameraTilt:30});
 view.update(ride,1/60);
 assert.ok(view.camera.position.distanceTo(stock.clone().add(new Vector3(0,.8,1)))<1e-8);
 const aim=view.look.clone().sub(view.camera.position).normalize();
 assert.ok(Math.abs(view.camera.getWorldDirection(new Vector3()).angleTo(aim)-Math.PI/15)<1e-8);
 view.setPreferences(defaultView);
 view.update(ride,1/60);
 assert.deepEqual(view.camera.position,stock);
 assert.deepEqual(view.camera.getWorldDirection(new Vector3()),direction);
});

test('camera offsets respect obstacles and first-person eye anchors',()=>{
 const ride=new Ride();
 ride.heading=0;
 const obstacle={x:ride.x,z:ride.z-5.5,r:.1};
 const view=new FollowCamera([obstacle]);
 view.setPreferences({...defaultView,cameraDistance:1,cameraHeight:-.5,cameraTilt:-12});
 view.update(ride,1/60);
 assert.equal(view.camera.position.z,ride.z-6);
 view.toggle();
 view.pitch=CAMERA_TUNING.minLookPitch;
 view.update(ride,1/60);
 assert.deepEqual(view.camera.position,new Vector3(ride.x,ride.y+1.48,ride.z));
 const head=new Group();
 view.followWalker(0,0,0,0,1/60,head);
 assert.deepEqual(view.camera.position,new Vector3(0,0,.1));
 assert.ok(Math.abs(Math.asin(view.camera.getWorldDirection(new Vector3()).y)-view.pitch)<1e-8);
});

test('first-person position and tilt use their own limits and stay relative to the pilot',()=>{
 const ride=new Ride(),view=new FollowCamera(),head=new Group();
 ride.heading=Math.PI/2;
 view.toggle();
 view.update(ride,1/60);
 const stock=view.camera.position.clone();
 view.setPreferences({...defaultView,firstPersonDistance:2,firstPersonHeight:-2,firstPersonTilt:12});
 view.update(ride,1/60);
 assert.ok(view.camera.position.distanceTo(stock.add(new Vector3(.25,-.08,0)))<1e-8);
 assert.ok(Math.abs(Math.asin(view.camera.getWorldDirection(new Vector3()).y)
  - (ride.pitch-CAMERA_TUNING.lookDown+Math.PI/15))<1e-8);
 view.followWalker(0,0,0,0,1/60,head);
 assert.ok(view.camera.position.distanceTo(new Vector3(0,-.03,.35))<1e-8);
 view.toggle();
 view.update(ride,1/60);
 const chase=new FollowCamera();
 chase.update(ride,1/60);
 assert.deepEqual(view.camera.position,chase.camera.position);
});

test('camera preferences load sane limits and persist alongside other settings',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 let stored='{"motor":0.25,"cameraHeight":999,"cameraTilt":"12","firstPersonFov":85}';
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:()=>stored,setItem:(_key:string,value:string)=>{stored=value},
 }});
 try{
  const settings=load();
  assert.equal(settings.cameraHeight,.8);
  assert.equal(settings.cameraTilt,0);
  assert.equal(settings.cameraDistance,0);
  assert.equal(settings.firstPersonFov,85);
  save({...settings,cameraDistance:-.75,cameraTilt:7});
  assert.equal(load().cameraDistance,-.75);
  assert.equal(load().cameraTilt,7);
  assert.equal(load().firstPersonTilt,0);
  assert.equal(load().motor,.25);
  stored='{"cameraTilt":7,"firstPersonHeight":999}';
  assert.equal(load().firstPersonTilt,7);
  assert.equal(load().firstPersonHeight,.25);
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else Reflect.deleteProperty(globalThis,'localStorage');
 }
});
