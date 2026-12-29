import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {createRider} from '../src/rider';
import {applyBikePose} from '../src/bike-pose';
import {createBike,disposeBike} from '../src/vehicle-models';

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

test('high tops follow both shins independently of the sole during shifts and walking',()=>{
 const {rig,ride}=rider();
 new Group().add(rig.root);
 function check(){
  for(const {leg} of rig.limbs){
   const cuff=leg.tip.getObjectByName('Cano Air Jordan')!;
   assert.ok(cuff.parent!.visible);
   const axis=cuff.localToWorld(new Vector3(0,1,0)).sub(cuff.getWorldPosition(new Vector3())).normalize();
   const shin=leg.lower.getWorldPosition(new Vector3()).sub(leg.tip.getWorldPosition(new Vector3())).normalize();
   assert.ok(axis.dot(shin)>.99999);
   const sole=leg.tip.children[0];
   assert.ok(sole.quaternion.angleTo(new Group().quaternion)<1e-6);
  }
 }
 for(const female of [false,true]){
  rig.setFemale(female);
  rig.setOutfit({shoes:'jordan'});
  ride(60,2);check();
  ride(8,3,1);check();
  rig.onFoot(0,0,0,0,1,1,1,.8,0);check();
  rig.setOutfit({shoes:'airforce'});
  for(const {leg} of rig.limbs)assert.equal(leg.tip.getObjectByName('Cano Air Jordan')!.parent!.visible,false);
 }
});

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
 ride(8,0,1,0);
 assert.ok(Math.abs(left.foot.rotation.x)<1e-5);
 assert.ok(right.foot.rotation.x>.2);
});

test('stopped shifts plant the right boot, work the left pedal and restore the original lean',()=>{
 for(const id of ['pop','africaTwin'] as const)for(const fps of [30,60,120]){
  const bike=createBike(id),rig=bike.riderRig;
  try{
   const left=rig.limbs.find(l=>l.side===1)!,right=rig.limbs.find(l=>l.side===-1)!;
   const sole=(l:typeof left)=>new Box3().setFromObject(l.leg.tip,true).min.y;
   const tick=(gear:number)=>{
    rig.update(0,0,1/fps,false,0,0,false,0,0,false,undefined,0,false,0,0,0,gear,1);
    applyBikePose(bike,0,0,0,rig.restPose);
    bike.root.updateMatrixWorld(true);
   };
   for(let i=0;i<fps*2;i++)tick(0);
   for(const gear of [1,2,1,0]){
    let stroke=false,both=false;
    for(let i=0;i<fps*1.1;i++){
     tick(gear);
     const l=sole(left),r=sole(right);
     assert.ok(Math.min(Math.abs(l),Math.abs(r))<.003,id+' lost support '+i+' '+l+' '+r);
     if(l<.003&&r<.003)both=true;
     if(Math.abs(left.foot.rotation.x)>.12){
      assert.ok(both&&l>.10&&Math.abs(r)<.003);
      assert.ok(bike.body.rotation.z>.07);
      assert.equal(Math.sign(left.foot.rotation.x),gear===1?1:-1);
      stroke=true;
     }
    }
    assert.ok(stroke&&sole(left)<.003&&sole(right)>.1&&bike.body.rotation.z<-.07);
   }
  }finally{disposeBike(bike)}
 }
});

test('quick shifts reuse the supporting foot and dismount cancels the transfer',()=>{
 const {rig,left,right,ride}=rider();
 ride(120,1,0,0);
 ride(29,2,0,0);
 ride(8,3,0,0);
 assert.ok(right.plantWeight>.99&&left.foot.rotation.x<-.25);
 ride(1,undefined,0,0);
 assert.equal(rig.restSide,1);
 assert.ok(left.plantWeight>.99);
});

test('the kick starter and reverse take priority over a stationary shift',()=>{
 for(const [speed,kick] of [[0,1],[-1,0]]){
  const {rig,ride}=rider();
  ride(120,1,0,0);
  ride(26,2,0,0);
  assert.equal(rig.restSide,-1);
  ride(1,2,0,speed,kick);
  assert.equal(rig.restSide,1);
 }
});
