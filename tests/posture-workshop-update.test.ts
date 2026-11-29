import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seatedCornerLean,sportBankRelief,RiderPosture} from '../src/rider-posture';
import {SimcadeHandling} from '../src/simcade';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';

test('normal counterweight is outboard, subtle at road speed, and sport movement requires tuck',()=>{
 for(const side of [-1,1]){
  const slow=seatedCornerLean(2.5,side,-side*.15);
  const normal=seatedCornerLean(14,side,-side*.48);
  assert.ok(slow*side>0&&normal*side>0);
  assert.ok(Math.abs(normal/slow-.5)<1e-9);
  assert.ok(Math.abs(seatedCornerLean(45,side,-side*.48))<Math.abs(normal));
  assert.ok(seatedCornerLean(0,side,-side*.48)===0);
  assert.ok(seatedCornerLean(20,0,0)===0);
  assert.ok(seatedCornerLean(20,side,-side*.4,1)*side<0);
  assert.ok(seatedCornerLean(20,side,-side*.4,1,1)*side>=0);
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
