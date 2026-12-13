import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';
import {Vector3} from 'three';
import {applyBikePose} from '../src/bike-pose';
import {createBike,disposeBike} from '../src/vehicle-models';

test('a stationary burnout spins the rear wheel and pivots around the inside boot',()=>{
 for(const spec of vehicles)for(const turn of [-1,0,1]){
  const ride=new Ride();ride.spec=spec;
  const boot=()=>({
   x:ride.x+(turn||1)*.48*Math.cos(ride.heading)+.05*Math.sin(ride.heading),
   z:ride.z-(turn||1)*.48*Math.sin(ride.heading)+.05*Math.cos(ride.heading)
  });
  const initial=boot(),heading=ride.heading;
  for(let i=0;i<120;i++)ride.step(1/60,1,1,turn,[],false,0,true,true);
  assert.ok(ride.burnoutSpeed>1);
  assert.equal(ride.speed,0);
  assert.equal(ride.distance,0);
  assert.ok(Math.hypot(boot().x-initial.x,boot().z-initial.z)<1e-8);
  if(turn){
   assert.ok(turn*(ride.heading-heading)>1.5*Math.PI,spec.id);
   assert.ok(Math.abs(turn*ride.lean*180/Math.PI+25)<.1,spec.id);
  }else{
   assert.equal(ride.heading,heading);
   assert.equal(ride.lean,0);
  }
  const beforeRelease=ride.heading;
  ride.step(1/60,1,0,turn,[]);
  assert.equal(ride.burnoutSpeed,0);
  assert.ok(ride.speed>0);
  assert.ok(Math.abs(ride.heading-beforeRelease)<.002);
 }
});

test('both handling modes turn 180 degrees quickly and keep the inside boot at the pivot',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  try{
   for(const mode of ['arcade','simcade'] as const)for(const side of [-1,1]){
    const ride=new Ride(()=>0);
    ride.spec=spec;ride.setHandlingMode(mode);
    const start=ride.heading,label=spec.id+' '+mode+' '+side;
    for(let i=0;i<120;i++){
     ride.step(1/60,1,1,side,[],false,0,false,true);
     if(i===89)assert.ok(side*(ride.heading-start)>Math.PI,label);
     rig.update(ride.speed,ride.steer,1/60,false,0,1,false,0,ride.lean,true);
    }
    applyBikePose(bike,0,ride.lean,0,rig.restPose);
    assert.ok(Math.abs(side*bike.body.rotation.z*180/Math.PI+25)<.1,label);
    const boot=rig.limbs.find(l=>l.side===side)!.leg.tip.children[0];
    const sole=boot.localToWorld(new Vector3(0,-1,0));
    assert.ok(sole.distanceTo(new Vector3(side*.48,0,.05))<.002,label+' '+sole.toArray());
    // Allow the mass-dependent Simcade roll spring to finish settling.
    for(let i=0;i<120;i++){
     const before=bike.body.rotation.z;
     ride.step(1/60,0,1,0,[]);
     rig.update(0,ride.steer,1/60,false,0,0,false,0,ride.lean,false);
     applyBikePose(bike,0,ride.lean,0,rig.restPose);
     assert.ok(Math.abs(bike.body.rotation.z-before)<.075,label+' roll step');
    }
    assert.ok(Math.abs(bike.body.rotation.z+.08)<.001,label+' rest');
   }
  }finally{disposeBike(bike)}
 }
});
test('rolling, pushing and neutral do not engage a burnout',()=>{
 const ride=new Ride();ride.speed=4;
 ride.step(1/60,1,1,1,[]);assert.equal(ride.burnoutSpeed,0);
 ride.speed=0;ride.step(1/60,1,1,1,[],true);assert.equal(ride.burnoutSpeed,0);
 ride.speed=0;ride.gear=0;ride.step(1/60,1,1,1,[],false,0,false,true);assert.equal(ride.burnoutSpeed,0);
});
