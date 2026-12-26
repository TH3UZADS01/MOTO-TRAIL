import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cornerWeight,seatedCornerLean,sportBankRelief,RiderPosture} from '../src/rider-posture';
import {SimcadeHandling,leanLimit} from '../src/simcade';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';
import {applyBikePose} from '../src/bike-pose';
import {Ride} from '../src/riding';
import {Box3} from 'three';

test('seated tuck deepens across the fleet except on the GSX and Harley',()=>{
 for(const {id} of vehicles){
  const bike=createBike(id),rig=bike.riderRig;
  try{
   const settle=(input:number)=>{
    for(let i=0;i<180;i++)rig.update(20,0,1/60,false,input);
    return rig.torso.rotation.x;
   };
   const upright=settle(0);
   const expected=id==='gsx750'||id==='harley'?.5:.79;
   assert.ok(Math.abs(settle(1)-upright-expected)<.001,id);
   assert.ok(Math.abs(settle(0)-upright)<.001,id);
  }finally{disposeBike(bike)}
 }
});

test('only a high-speed tank tuck tightens a paved turn and increases bank',()=>{
 for(const spec of vehicles)for(const side of [-1,1]){
  function turn(speed:number,tuck:number){
   const ride=new Ride(()=>0);
   ride.spec=spec;ride.gear=spec.gears;ride.sampleContact=()=> 'asfalto';
   for(let i=0;i<150;i++){
    ride.speed=speed;ride.x=-310;ride.z=0;ride.heading=0;
    ride.step(1/60,0,0,side,[],false,tuck,false);
   }
   assert.ok(!ride.fallen&&Math.abs(ride.visualLean)<=.8,spec.id);
   return {yaw:ride.heading*side,bank:-ride.lean*side,lock:ride.handlebarAngle*side};
  }
  const normal=turn(34,0),sport=turn(34,1);
  // Cruisers and commuters hit their own lean limit before the global one.
  const headroom=leanLimit(spec)-normal.bank;
  assert.ok(headroom>0&&sport.bank<=leanLimit(spec),spec.id);
  assert.ok(sport.yaw>normal.yaw*1.05&&sport.bank>normal.bank+headroom*.5,spec.id);
  assert.ok(Math.abs(turn(12,1).lock-turn(12,0).lock)<.001,spec.id);
  assert.ok(Math.abs(turn(34,.5).lock-normal.lock)<.001,spec.id);
 }
});

test('inside leg and boot clear the road on compressed suspension on both sides',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id);
  try{
   for(const side of [-1,1])for(const angle of [.6,.7,.76,.8]){
    const bank=-side*angle;
    for(let i=0;i<120;i++)bike.riderRig.update(34,side,1/60,false,1,0,false,0,bank);
    applyBikePose(bike,0,bank,0,0,.055,.035,spec.wheelbase);
    bike.root.updateMatrixWorld(true);
    const inner=bike.riderRig.limbs.find(l=>l.side===side)!;
    const bounds=new Box3().setFromObject(inner.leg.upper,true);
    assert.ok(bounds.min.y>=0,`${spec.id} at ${bank}: ${bounds.min.y}`);
   }
  }finally{disposeBike(bike)}
 }
});

test('inward lean in fast bends requires a tank tuck',()=>{
 for(const side of [-1,1]){
  const slow=seatedCornerLean(2.5,side,-side*.15);
  const normal=seatedCornerLean(50/3.6,side,-side*.48);
  assert.ok(seatedCornerLean(10,side,-side*.48)*side>normal*side);
  assert.ok(slow*side>0&&normal*side>0);
  assert.ok(Math.abs(normal/slow-.5)<1e-9);
  assert.ok(seatedCornerLean(45,side,-side*.48)*side>0);
  assert.ok(seatedCornerLean(45,side,-side*.7,.5)*side>0);
  assert.ok(seatedCornerLean(45,side,-side*.7,1)*side<0);
  assert.ok(seatedCornerLean(45,side,-side*.65,0,0,.16,true)*side>0);
  assert.ok(seatedCornerLean(0,side,-side*.48)===0);
  assert.ok(seatedCornerLean(20,0,0)===0);
  assert.ok(seatedCornerLean(20,side,-side*.4,1)*side<0);
  assert.ok(seatedCornerLean(20,side,-side*.4,1,1)*side>=0);
 }
});
test('fast turns progressively bank the bike and shift the inside hip and knee while keeping the pegs and grips',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  for(const side of [-1,1]){
   const handling=new SimcadeHandling(),pose=new RiderPosture();
   let bank=0;
   for(let i=0;i<120;i++)rig.update(12,0,1/60);
   const anchors=rig.limbs.map(l=>[l.hand.position.clone(),l.foot.position.clone()]);
   for(const speed of [10,18,25,32]){
    const previous=bank;
    for(let i=0;i<150;i++){
     bank=handling.bank(1/60,bank,side*13,speed,side,spec);
     pose.step(1/60,spec.id,speed,bank,side*13,0,false,0,0,0,0,side);
     rig.update(speed,side,1/60,false,0,0,false,0,bank,false,pose);
    }
    assert.ok(-bank*side>Math.abs(previous)&&Math.abs(bank)<=.8,spec.id);
   }
   const inner=rig.limbs.find(l=>l.side===side)!,outer=rig.limbs.find(l=>l.side!==side)!;
   const upright=()=>{
    assert.ok(Math.abs(rig.hips.position.x)<.001&&rig.torso.rotation.z*side>0,spec.id);
    assert.ok(Math.abs(inner.knee.x+outer.knee.x)<.001,spec.id);
   };
   const holdTurn=(tuck:number)=>{
    for(let i=0;i<150;i++){
     pose.step(1/60,spec.id,32,bank,side*13,0,false,0,0,0,tuck,side);
     rig.update(32,side,1/60,false,tuck,0,false,0,bank,false,pose);
    }
   };
   upright();
   holdTurn(1);
   const follow=Math.min(1,Math.abs(rig.torso.rotation.z)/.2);
   const weight=cornerWeight(32,bank,1)*follow*follow*(3-2*follow);
   assert.ok(weight>0&&Math.abs(rig.hips.position.x*side-.105*weight)<.001&&rig.torso.rotation.z*side<-.2*weight,spec.id);
   assert.ok(inner.knee.y<outer.knee.y-.07*weight&&Math.abs(inner.knee.x)>Math.abs(outer.knee.x)+.15*weight,spec.id);
   rig.limbs.forEach((l,i)=>{
    assert.ok(l.hand.position.distanceTo(anchors[i][0])<1e-6,spec.id);
    assert.ok(l.foot.position.distanceTo(anchors[i][1])<1e-6,spec.id);
   });
   holdTurn(0);
   upright();
  }
  disposeBike(bike);
 }
});
test('all rigs transition between normal, tucked and standing with anchored hands and feet',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig,p=new RiderPosture();bike.setSteering(.2);
  for(const speed of [3,14,35])for(const side of [-1,1]){
   p.reset();let previous=rig.torso.position.clone();
   let anchors:typeof previous[]|undefined;
   for(const [tuck,standing] of [[0,false],[1,false],[1,true],[0,false]] as const){
    p.standing=standing;
    for(let i=0;i<150;i++){
     p.step(1/60,spec.id,speed,-side*.35,side*5,0,false,0,0,0,tuck,side);
     rig.update(speed,side,1/60,false,tuck,0,false,0,-side*.35,false,p);
     assert.ok(rig.torso.position.distanceTo(previous)<.08,spec.id+' transition');previous.copy(rig.torso.position);
     const points=rig.limbs.flatMap(l=>[l.hand.position,l.foot.position]);
     if(anchors)points.forEach((point,j)=>assert.ok(point.distanceTo(anchors![j])<1e-6,spec.id+' anchors'));
     else anchors=points.map(point=>point.clone());
    }
    assert.ok(p.sideLean*side*(tuck&&!standing?-1:1)>0,spec.id+' pose direction');
   }
  }
  disposeBike(bike);
 }
});
test('sport mass displacement reduces chassis bank moderately without changing tyre grip or steering',()=>{
 for(const spec of vehicles)for(const side of [-1,1]){
  const p=new RiderPosture();for(let i=0;i<180;i++)p.step(1/60,spec.id,22,-side*.35,side*5,0,false,0,0,0,1,side);
  const relief=sportBankRelief(spec,p.sideLean,1,0,22,side*5);
  assert.ok(relief*side>0&&Math.abs(relief)<.09);
  assert.ok(sportBankRelief(spec,p.sideLean,0,0,22,side*5)===0);
  assert.ok(sportBankRelief(spec,p.sideLean,1,1,22,side*5)===0);
  const normal=new SimcadeHandling(),sport=new SimcadeHandling();let a=0,b=0;
  for(let i=0;i<180;i++){a=normal.bank(1/60,a,side*5,22,side*.5,spec);b=sport.bank(1/60,b,side*5,22,side*.5,spec,relief)}
  assert.ok(Math.abs(b)<Math.abs(a)&&Math.abs(b)>.8*Math.abs(a));
 }
});
