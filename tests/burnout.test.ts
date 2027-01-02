import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';
import {Quaternion,Vector3} from 'three';
import {applyBikePose} from '../src/bike-pose';
import {seatedCornerLean} from '../src/rider-posture';
import {createBike,disposeBike} from '../src/vehicle-models';

test('a stationary burnout spins the rear wheel and pivots around the inside boot',()=>{
 for(const spec of vehicles.filter(v=>v.id!=='saveiro'))for(const turn of [-1,0,1]){
  const ride=new Ride();ride.spec=spec;
  const boot=()=>({
   x:ride.x+(turn||1)*.48*Math.cos(ride.heading)+.05*Math.sin(ride.heading),
   z:ride.z-(turn||1)*.48*Math.sin(ride.heading)+.05*Math.cos(ride.heading)
  });
  const initial=boot(),heading=ride.heading;
  for(let i=0;i<120;i++)ride.step(1/60,1,1,turn,[],false,0,true);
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
   assert.equal(ride.posture.sideLean,0);
  }
  const beforeRelease=ride.heading;
  ride.step(1/60,1,0,turn,[]);
  assert.equal(ride.burnoutSpeed,0);
  assert.ok(ride.speed>0);
  assert.ok(Math.abs(ride.heading-beforeRelease)<.002);
 }
});

test('quick turns counterbalance outwards with hands on the bars and the inside boot at the pivot',()=>{
 for(const spec of vehicles.filter(v=>v.id!=='saveiro')){
  const bike=createBike(spec.id),rig=bike.riderRig;
  try{
   for(const side of [-1,1]){
    const ride=new Ride(()=>0);
    ride.spec=spec;
    const start=ride.heading,label=spec.id+' '+side;
    const animate=(throttle:number)=>{
     bike.setSteering(ride.handlebarAngle);
     rig.update(ride.speed,ride.steer,1/60,false,0,throttle,false,0,ride.lean,ride.burnoutSpeed>0,ride.posture);
     applyBikePose(bike,0,ride.lean,0,rig.restPose);
     for(const limb of rig.limbs)assert.ok(limb.hand.position.distanceTo(limb.gripTarget)<1e-6,label+' grip');
    };
    for(let i=0;i<120;i++){
     ride.step(1/60,1,1,side,[],false,0,false);
     if(i===89)assert.ok(side*(ride.heading-start)>Math.PI,label);
     animate(1);
     if(i===29||i===89){
      const up=new Vector3(0,1,0).applyQuaternion(rig.torso.getWorldQuaternion(new Quaternion()));
      assert.ok(up.x*side<0,label+' torso must lean out even after the chassis rolls in');
      assert.ok(Math.abs(rig.hips.position.x)<1e-6,label+' seat');
     }
    }
    assert.ok(Math.abs(rig.lean-seatedCornerLean(2.5,ride.steer,ride.lean))<.001,label+' slow-turn posture');
    assert.ok(Math.abs(side*bike.body.rotation.z*180/Math.PI+25)<.1,label);
    const boot=rig.limbs.find(l=>l.side===side)!.leg.tip.children[0];
    const sole=boot.localToWorld(new Vector3(0,-1,0));
    assert.ok(sole.distanceTo(new Vector3(side*.48,0,.05))<.002,label+' '+sole.toArray());
    // Allow the mass-dependent Simcade roll spring to finish settling.
    for(let i=0;i<120;i++){
     const before=bike.body.rotation.z;
     ride.step(1/60,0,1,0,[]);
     animate(0);
     assert.ok(Math.abs(bike.body.rotation.z-before)<.075,label+' roll step');
    }
    assert.ok(Math.abs(bike.body.rotation.z+.08)<.001,label+' rest');
    assert.ok(Math.abs(rig.lean)<.001,label+' relax');
   }
  }finally{disposeBike(bike)}
 }
});
test('a rider without a pose packet mirrors the pivot and stays neutral when simply stopped',()=>{
 const bike=createBike('cub'),rig=bike.riderRig;
 try{
  for(const side of [-1,1,0]){
   const bank=-side*25*Math.PI/180;
   for(let i=0;i<60;i++)rig.update(0,side,1/60,false,0,1,false,0,bank,true);
   assert.ok(Math.abs(rig.lean-seatedCornerLean(2.5,side,bank))<.001);
  }
  rig.update(0,1,1,false,0,0,false,0,0,false);
  assert.ok(Math.abs(rig.lean)<.001);
 }finally{disposeBike(bike)}
});
test('rolling, pushing and neutral do not engage a burnout',()=>{
 const ride=new Ride();ride.speed=4;
 ride.step(1/60,1,1,1,[]);assert.equal(ride.burnoutSpeed,0);
 ride.speed=0;ride.step(1/60,1,1,1,[],true);assert.equal(ride.burnoutSpeed,0);
 ride.speed=0;ride.gear=0;ride.step(1/60,1,1,1,[],false,0,false);assert.equal(ride.burnoutSpeed,0);
});

test('full throttle burnouts pulse the limiter without shifting or moving',()=>{
 for(const spec of vehicles)for(const automatic of [true,false]){
  const ride=new Ride();ride.spec=spec;
  let cuts=0,open=0;
  for(let i=0;i<120;i++){
   const handbrake=spec.id==='saveiro';
   ride.step(1/60,1,handbrake?0:1,0,[],false,0,automatic,false,0,handbrake);
   if(ride.engine.limiting)ride.engine.cutting?cuts++:open++;
  }
  assert.ok(cuts>5&&open>5,spec.id);
  assert.equal(ride.gear,1);
  assert.equal(ride.speed,0);
  assert.ok(ride.brakeInput>.9);
 }
});
