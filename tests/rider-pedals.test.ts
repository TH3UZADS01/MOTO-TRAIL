import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {createRider} from '../src/rider';

function rider(){
 const rig=createRider(new Group());
 const left=rig.limbs.find(l=>l.side===1)!,right=rig.limbs.find(l=>l.side===-1)!;
 function ride(frames:number,gear:number|undefined,brake=0,speed=12,kick=0){
  for(let i=0;i<frames;i++){
   rig.update(speed,0,1/60,false,0,0,false,0,0,false,undefined,0,false,0,0,kick,gear,brake);
   rig.alignSupportFoot(0,0,0);
  }
 }
 return {rig,left,right,ride};
}

test('the left toe lifts on upshift and presses on downshift without moving the ankle',()=>{
 const {left,right,ride}=rider();
 const toe=()=>left.leg.tip.localToWorld(new Vector3(0,-.035,.13)).y;
 ride(100,2);
 const rest=toe(),peg=left.ankleTarget.clone();
 ride(8,3);
 assert.ok(toe()>rest+.03);
 assert.ok(left.ankleTarget.distanceTo(peg)<1e-6);
 assert.ok(Math.abs(right.foot.rotation.x)<1e-6);
 ride(30,3);
 assert.ok(Math.abs(toe()-rest)<1e-5);
 ride(8,2);
 assert.ok(toe()<rest-.03);
 ride(30,1);
 ride(8,0);
 assert.ok(toe()>rest+.01);
 ride(30,0);
 ride(8,1);
 assert.ok(toe()<rest-.03);
});

test('right brake follows pressure independently, yields to kick start and resets on dismount',()=>{
 const {left,right,ride}=rider();
 ride(100,3);
 ride(20,3,.5);
 assert.ok(Math.abs(right.foot.rotation.x-.13)<.005);
 assert.ok(Math.abs(left.foot.rotation.x)<1e-6);
 ride(8,4,1);
 assert.ok(right.foot.rotation.x>.23&&left.foot.rotation.x<-.25);
 ride(30,4,0);
 assert.ok(Math.abs(right.foot.rotation.x)<.001);
 ride(20,4,1,0,1);
 assert.ok(Math.abs(right.foot.rotation.x)<1e-6);
 ride(1,undefined);
 ride(1,1);
 for(const foot of [right.foot,left.foot])assert.ok(Math.abs(foot.rotation.x)<1e-6);
});

test('a supporting boot stays planted while the other foot brakes',()=>{
 const {left,right,ride}=rider();
 ride(120,0,0,0);
 ride(8,1,1,0);
 assert.ok(Math.abs(left.foot.rotation.x)<1e-5);
 assert.ok(right.foot.rotation.x>.2);
});
