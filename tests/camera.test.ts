import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FollowCamera,CAMERA_TUNING} from '../src/camera';
import {Ride} from '../src/riding';
import {FIRST_PERSON_CAMERA_HEIGHT_OFFSET} from '../src/rider';
import {Group,Vector3} from 'three';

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
