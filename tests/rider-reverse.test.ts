import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {createRider} from '../src/rider';

test('reverse gait turns the rider, rests the left hand on the thigh and releases smoothly',()=>{
 const steering=new Group(),rig=createRider(steering);
 const left=rig.limbs.find(l=>l.side===1)!,right=rig.limbs.find(l=>l.side===-1)!;
 for(let i=0;i<120;i++)rig.update(-1,0,1/60);
 assert.ok(Math.abs(rig.torso.rotation.y-Math.PI/4)<1e-5);
 assert.ok(Math.abs(rig.head.rotation.y-Math.PI*.75)<1e-5);
 assert.ok(right.hand.position.distanceTo(new Vector3(-.31,1.02,-.12))<1e-8);
 assert.ok(left.hand.position.distanceTo(left.knee)<.3);
 const start=left.foot.position.clone();
 for(let i=0;i<20;i++){
  rig.update(-1,0,1/60);
  for(const limb of rig.limbs)assert.ok(limb.foot.position.y>=.039);
 }
 assert.ok(start.distanceTo(left.foot.position)>.05);
 assert.ok(Math.abs(left.foot.position.z-right.foot.position.z)>.05);
 const before=rig.torso.rotation.y;rig.update(0,0,1/60);
 assert.ok(rig.torso.rotation.y>0&&rig.torso.rotation.y<before);
 for(let i=0;i<180;i++)rig.update(0,0,1/60);
 assert.ok(Math.abs(rig.torso.rotation.y)<1e-8);
 assert.ok(Math.abs(rig.head.rotation.y)<1e-8);
 assert.ok(left.hand.position.distanceTo(new Vector3(.31,1.02,-.12))<1e-8);
});
