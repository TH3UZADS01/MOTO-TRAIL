import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {createRider} from '../src/rider';

test('remote gaze reproduces the local head transform on foot, riding and as passenger',()=>{
 const local=createRider(new T.Group()),remote=createRider(new T.Group()),seat=new T.Group();
 for(const mode of ['riding','walking','passenger']){
  for(const yaw of [1,-1,0]){
   for(const rig of [local,remote]){
    rig.update(0,0,1/60);
    if(mode==='walking')rig.onFoot(3,0,0,0,1,1,0,0,0,()=>0);
    if(mode==='passenger')rig.onPassenger(seat);
   }
   local.followCamera(.1,yaw,.6,yaw!==0);
   remote.applyGaze(local.gaze.yaw,local.gaze.pitch);
   assert.ok(remote.anatomy.head.quaternion.equals(local.anatomy.head.quaternion));
   assert.ok(remote.anatomy.head.position.equals(local.anatomy.head.position));
   if(!yaw)assert.deepEqual(local.gaze,{yaw:0,pitch:0});
  }
 }
});

test('looking down clears the collar without moving the first-person anchor',()=>{
 const rig=createRider(new T.Group());
 rig.setFemale(true);
 rig.setFullFace(false,false,true);
 rig.setOutfit({top:'moletom'});
 const skull=rig.anatomy.head;
 const rest=skull.position.clone();
 for(const yaw of [0,1.6,-1.6]){
  for(let i=0;i<60;i++){
   rig.update(0,0,1/60);
   rig.onFoot(0,0,0,0,1,1,0,0,0,()=>0);
   const pivot=rig.neckPivot.clone();
   rig.followCamera(1/60,yaw,.65,true);
   assert.deepEqual(rig.neckPivot,pivot);
  }
  const jaw=skull.localToWorld(new T.Vector3(0,-.115,.068));
  assert.ok(rig.anatomy.chest.worldToLocal(jaw).y>.187);
 }
 rig.update(0,0,1/60,true);
 assert.deepEqual(skull.position,rest);
});

test('GSX tuck keeps the helmet above the tank and limits orbit tracking',()=>{
 const bike=createBike('gsx750'),rig=bike.riderRig;
 try{
  for(const female of [false,true]){
   rig.setFemale(female);
   for(let i=0;i<90;i++)rig.update(35,0,1/60,false,1);
   const offset=rig.head.position.clone().sub(rig.torso.position).applyQuaternion(rig.torso.quaternion.clone().invert());
   assert.ok(offset.z<-.015);
   const neutral=rig.anatomy.head.quaternion.clone();
   for(let i=0;i<90;i++){
    rig.update(35,0,1/60,false,1);
    rig.followCamera(1/60,1.8,.6,true);
   }
   assert.ok(neutral.angleTo(rig.anatomy.head.quaternion)<.36);
   for(let i=0;i<90;i++)rig.update(20,0,1/60,false,0);
   assert.ok(rig.anatomy.head.position.z>0);
  }
 }finally{disposeBike(bike)}
});

test('third-person gaze follows the orbit independently of the camera anchor and grips',()=>{
 const bike=createBike('cg150'),rig=bike.riderRig;
 for(const walking of [false,true]){
  function frame(yaw:number,pitch=0,enabled=true){
   rig.update(0,0,1/60);
   if(walking)rig.onFoot(3,0,0,0,1,1,0,0,0,()=>0);
   const base=rig.anatomy.head.quaternion.clone().invert();
   const anchor=rig.head.quaternion.clone(),hand=rig.limbs[0].hand.position.clone();
   rig.followCamera(1/60,yaw,pitch,enabled);
   assert.ok(hand.equals(rig.limbs[0].hand.position)&&anchor.equals(rig.head.quaternion));
   return new T.Euler().setFromQuaternion(base.multiply(rig.anatomy.head.quaternion),'YXZ');
  }
  const first=frame(1);
  assert.ok(first.y>0&&first.y<.3);
  for(let i=0;i<80;i++)frame(2,.65);
  const side=frame(2,.65);
  assert.ok(side.y>1&&side.y<1.15&&side.x>.3&&side.x<.44);
  for(let i=0;i<80;i++)frame(-Math.PI);
  assert.ok(Math.abs(frame(Math.PI).y)<.001);
  for(let i=0;i<80;i++)frame(-1,-.65);
  const left=frame(-1,-.65);
  assert.ok(left.y<-.8&&left.x<-.3);
  assert.ok(Math.abs(frame(1,0,false).y)<1e-6);
  assert.ok(Math.abs(frame(0).y)<1e-6);
 }
 disposeBike(bike);
});
