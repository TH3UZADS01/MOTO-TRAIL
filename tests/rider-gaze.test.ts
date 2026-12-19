import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';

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
