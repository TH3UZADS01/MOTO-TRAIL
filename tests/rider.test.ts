import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRider,RIDER_TUNING} from '../src/rider';
test('tucked rider leans inward smoothly, opens inside knee and keeps hands on grips',()=>{const steering=new T.Group();steering.position.z=.48;steering.rotation.y=.25;const rig=createRider(steering);rig.update(15,1,1/60,false,1);assert.ok(Math.abs(rig.lean)<.1);for(let i=0;i<120;i++)rig.update(15,1,1/60,false,1);assert.ok(rig.lean<0&&Math.abs(rig.lean)<=RIDER_TUNING.maxLean);assert.ok(rig.limbs[1].knee.x>Math.abs(rig.limbs[0].knee.x));for(const l of rig.limbs){const target=new T.Vector3(l.side*.31,1.02,-.12).applyQuaternion(steering.quaternion).add(steering.position);assert.ok(l.hand.position.distanceTo(target)<1e-6)}for(let i=0;i<180;i++)rig.update(0,0,1/60);assert.ok(Math.abs(rig.lean)<1e-6)});
test('head counters effective torso roll symmetrically with the configured dead zone and cap',()=>{
 const deadZone=createRider(new T.Group());
 for(let i=0;i<120;i++)deadZone.update(0,0,1/60,false,0,0,false,0,3*Math.PI/180);
 assert.ok(Math.abs(deadZone.headRollPivot.rotation.z)<1e-6);
 for(const degrees of [15,30,45,60])for(const direction of [-1,1]){
  const rig=createRider(new T.Group()),angle=degrees*Math.PI/180*direction;
  for(let i=0;i<120;i++)rig.update(0,0,1/60,false,0,0,false,0,angle);
  const expected=-direction*Math.min(RIDER_TUNING.headRollMax,degrees*Math.PI/180*RIDER_TUNING.headRollFactor);
  assert.ok(Math.abs(rig.headRollPivot.rotation.z-expected)<.004,`${direction*degrees} degrees`);
  assert.ok(Math.abs(rig.head.rotation.x)<1e-9&&Math.abs(rig.head.rotation.y)<1e-9);
 }
 const torsoLean=createRider(new T.Group()),bank=.5;
 for(let i=0;i<120;i++)torsoLean.update(10,1,1/60,false,0,0,false,0,bank);
 const effective=bank+torsoLean.torso.rotation.z;
 const expected=-Math.sign(effective)*Math.min(RIDER_TUNING.headRollMax,Math.abs(effective)*RIDER_TUNING.headRollFactor);
 assert.ok(Math.abs(torsoLean.headRollPivot.rotation.z-expected)<.004);
});
test('head compensation is time-smoothed, preserves position and fades out for wheelies and falls',()=>{
 const oneStep=createRider(new T.Group()),fixedSteps=createRider(new T.Group()),bank=30*Math.PI/180;
 oneStep.update(0,0,.15,false,0,0,false,0,bank);
 for(let i=0;i<9;i++)fixedSteps.update(0,0,1/60,false,0,0,false,0,bank);
 assert.ok(Math.abs(oneStep.head.rotation.z-fixedSteps.head.rotation.z)<1e-6);
 const position=fixedSteps.head.position.clone(),previous=fixedSteps.headRollPivot.rotation.z;
 fixedSteps.update(0,0,1/60,false,0,0,false,0,-bank);
 assert.ok(Math.abs(fixedSteps.headRollPivot.rotation.z-previous)<.06);
 assert.ok(fixedSteps.head.position.distanceTo(position)<1e-9);
 for(let i=0;i<120;i++)fixedSteps.update(0,0,1/60,false,0,0,false,0,0);
 assert.ok(Math.abs(fixedSteps.headRollPivot.rotation.z)<1e-5);
 const reverse=createRider(new T.Group());
 for(let i=0;i<120;i++)reverse.update(-1,0,1/60,false,0,0,false,.1,bank);
 const yaw=reverse.head.rotation.y,pitch=reverse.head.rotation.x;
 for(let i=0;i<60;i++)reverse.update(-1,0,1/60,false,0,0,false,.1,-bank);
 assert.ok(Math.abs(reverse.head.rotation.y-yaw)<1e-6&&Math.abs(reverse.head.rotation.x-pitch)<1e-9);
 const wheelie=createRider(new T.Group());
 for(let i=0;i<180;i++)wheelie.update(0,0,1/60,false,0,0,false,.65,bank);
 assert.ok(Math.abs(wheelie.headRollPivot.rotation.z)<1e-6);
 const fallen=createRider(new T.Group());
 for(let i=0;i<180;i++)fallen.update(0,0,1/60,false,0,0,true,0,bank);
 assert.ok(Math.abs(fallen.headRollPivot.rotation.z)<1e-6);
 const standingPose={stand:1,rise:.15,sideLean:.2,brace:0,absorption:0},standing=createRider(new T.Group());
 for(let i=0;i<120;i++)standing.update(10,.5,1/60,false,0,0,false,0,bank,false,standingPose);
 const standingRoll=bank+standing.torso.rotation.z;
 const standingComp=-Math.sign(standingRoll)*Math.min(RIDER_TUNING.headRollMax,Math.abs(standingRoll)*RIDER_TUNING.headRollFactor);
 assert.ok(Math.abs(standing.headRollPivot.rotation.z-standingComp)<.004);
 const walkingParent=new T.Group(),walking=createRider(new T.Group());
 walkingParent.add(walking.root);
 for(let i=0;i<120;i++)walking.update(0,0,1/60,false,0,0,false,0,bank);
 walking.onFoot(0,0,0,0,1,1,0,0,0);
 assert.ok(Math.abs(walking.headRollPivot.rotation.z)<1e-6);
 const accident=createRider(new T.Group());
 for(let i=0;i<120;i++)accident.update(0,0,1/60,false,0,0,false,0,bank);
 accident.accident(1/60,true);
 assert.ok(Math.abs(accident.headRollPivot.rotation.z)<1e-6);
});
test('neck-axis roll keeps the curve-facing direction and partially levels the helmet in both directions',()=>{
 for(const direction of [-1,1]){
  const parent=new T.Group(),steering=new T.Group(),rig=createRider(steering),bank=direction*40*Math.PI/180;
  parent.rotation.z=bank;parent.add(rig.root);
  for(let i=0;i<120;i++)rig.update(0,0,1/60,false,0,0,false,0,bank);
  assert.ok(Math.abs(rig.headRollPivot.rotation.z+direction*16*Math.PI/180)<.004);
  const forward=new T.Vector3(0,0,1).applyQuaternion(rig.head.getWorldQuaternion(new T.Quaternion()));
  const afterRoll=new T.Vector3(0,0,1).applyQuaternion(rig.headRollPivot.getWorldQuaternion(new T.Quaternion()));
  assert.ok(forward.distanceTo(afterRoll)<1e-8,'roll must not change the head gaze direction');
  const headUp=new T.Vector3(0,1,0).applyQuaternion(rig.headRollPivot.getWorldQuaternion(new T.Quaternion()));
  assert.ok(Math.abs(Math.atan2(headUp.x,headUp.y))<Math.abs(bank),'helmet should be closer to world upright than the torso');
 }
});
