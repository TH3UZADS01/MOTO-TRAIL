import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Ride,automaticTuckInput} from '../src/riding';
import {BODY_TUNING} from '../src/body-control';
import {Controller} from '../src/input';
import {vehicles,economySpeed} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';
import {applyBikePose} from '../src/bike-pose';
import {Fuel,kmPerLiter} from '../src/fuel';
function flatStep(r:Ride,body:number,gas=1,brake=0,automatic=true){r.x=-310;r.z=0;r.heading=0;r.contact=()=>{r.pitch=0};r.step(1/60,gas,brake,0,[],false,body,automatic)}
test('left stick Y controls body independently of steering and resets on disconnect',()=>{const c=new Controller(),buttons=Array.from({length:16},()=>({pressed:false,value:0})),pad={id:'test',connected:true,mapping:'standard',axes:[.5,-1,0,0],buttons} as unknown as Gamepad;let s=c.poll(.14,1,[pad]);assert.equal(s.body,1);assert.ok(s.turn<0);buttons[12].pressed=true;assert.equal(c.poll(.14,1,[pad]).shiftUp,true);assert.equal(c.poll(.14,1,[pad]).shiftUp,false);buttons[12].pressed=false;buttons[13].pressed=true;assert.equal(c.poll(.14,1,[pad]).shiftDown,true);pad.axes[1]=1;assert.equal(c.poll(.14,1,[pad]).body,-1);assert.equal(c.poll(.14,1,[]).body,0)});
test('aerodynamic tuck reduces drag without changing the last-gear limit',()=>{for(const spec of vehicles){
 // Each run starts with the same engine braking and clutch state.
 const coast=(lean:number)=>{
  const ride=new Ride(()=>0);ride.spec=spec;ride.sampleContact=()=> 'asfalto';
  const limit=ride.engine.speedAtRedline(spec,spec.gears);
  assert.equal(ride.topSpeed,limit);
  ride.gear=spec.gears;ride.speed=limit*.92;ride.bodyLean=lean;
  for(let i=0;i<60;i++)flatStep(ride,lean,0,0,false);
  assert.equal(ride.topSpeed,limit);
  return ride;
 };
 const uprightSpeed=coast(0).speed,ride=coast(1),tuckedSpeed=ride.speed;
 assert.ok(tuckedSpeed>uprightSpeed+.05,`${spec.id} tuck did not reduce drag`);
 flatStep(ride,0,0,0,false);
 assert.ok(tuckedSpeed-ride.speed<.5&&ride.speed<tuckedSpeed,`${spec.id} posture transition was abrupt or did not slow`);
 ride.recover();assert.equal(ride.wheelie,0);assert.equal(ride.bodyLean,0);
}});
test('manual gear limits derive from the redline and do not clip speed abruptly',()=>{for(const spec of vehicles){
 const ride=new Ride(()=>0);ride.spec=spec;ride.sampleContact=()=> 'asfalto';
 const firstLimit=ride.engine.speedAtRedline(spec,1);
 for(let i=0;i<60*20;i++)flatStep(ride,0,1,0,false);
 assert.ok(ride.speed<=firstLimit*(1+80/spec.redlineRpm)+9.81/60,`${spec.id} exceeded first-gear limit`);
 if(spec.gears>1)assert.ok(ride.speed<ride.topSpeed,`${spec.id} reached top speed in first gear`);
 for(let gear=1;gear<=spec.gears;gear++){
  const limit=ride.engine.speedAtRedline(spec,gear);
  ride.engine.gear=gear;ride.speed=limit-.01;
  flatStep(ride,0,1,0,false);
  assert.ok(ride.speed<=limit+9.81/60,`${spec.id} exceeded gear ${gear} limit`);
  ride.speed=limit+.5;
  flatStep(ride,0,1,0,false);
  assert.ok(ride.speed<limit+.5&&ride.speed>limit,`${spec.id} downshift was abrupt or accelerated above gear ${gear} limit`);
 }
}});
test('automatic tuck increases progressively with speed and preserves manual body input',()=>{assert.equal(automaticTuckInput(0,0,40),0);assert.ok(automaticTuckInput(0,10,40)>.3);assert.equal(automaticTuckInput(0,40,40),1);assert.equal(automaticTuckInput(-1,40,40),0);assert.equal(automaticTuckInput(0,-10,40),0)});
test('throttle animation rotates only the right hand and eases back on release for every bike',()=>{for(const spec of vehicles){
 const bike=createBike(spec.id),right=bike.riderRig.limbs.find(l=>l.side===-1)!,left=bike.riderRig.limbs.find(l=>l.side===1)!;
 const rightArm=right.upperArm.position.clone(),leftArm=left.upperArm.position.clone(),leftForearm=left.forearm.position.clone(),leftGrip=left.hand.quaternion.toArray();
 for(let i=0;i<60;i++)bike.riderRig.update(0,0,1/60,false,0,1);
 const pressed=right.hand.rotation.x;assert.ok(pressed<-.25,`${spec.id} right hand did not twist with throttle`);assert.ok(right.upperArm.position.distanceTo(rightArm)>.005,`${spec.id} right arm did not follow throttle`);assert.ok(left.upperArm.position.distanceTo(leftArm)<1e-9);assert.ok(left.forearm.position.distanceTo(leftForearm)<1e-9);assert.deepEqual(left.hand.quaternion.toArray(),leftGrip,`${spec.id} left hand rotated with the throttle`);
 bike.riderRig.update(0,0,1/60,false,0,0);assert.ok(right.hand.rotation.x>pressed&&right.hand.rotation.x<0,`${spec.id} hand did not smoothly return`);
 for(let i=0;i<60;i++)bike.riderRig.update(0,0,1/60,false,0,0);
 assert.ok(Math.abs(right.hand.rotation.x)<.001,`${spec.id} hand did not return to neutral`);disposeBike(bike);
}});
test('stopping lowers the left foot and gently leans each bike, then returns while moving',()=>{for(const spec of vehicles){
 const bike=createBike(spec.id),left=bike.riderRig.limbs.find(l=>l.side===1)!,right=bike.riderRig.limbs.find(l=>l.side===-1)!;
 for(let i=0;i<120;i++)bike.riderRig.update(0,0,1/60);
 assert.ok(bike.riderRig.stopPose>.99,`${spec.id} stop pose did not settle`);
 assert.ok(left.foot.position.x>.32&&Math.abs(bike.riderRig.root.position.y+left.foot.position.y-left.foot.scale.y)<.001,`${spec.id} left foot did not reach the ground`);
 assert.ok(left.knee.x>bike.riderRig.hips.position.x+left.leg.socket.position.x+.06,`${spec.id} left leg did not extend outward`);
 const deployedHip=left.leg.upper.getWorldPosition(new T.Vector3()),deployedAnkle=left.leg.tip.getWorldPosition(new T.Vector3());
 assert.ok(deployedHip.distanceTo(deployedAnkle)>.9*(left.thigh.scale.y+left.shin.scale.y),spec.id+' support leg extends toward the ground');
 assert.ok(Math.abs(right.foot.position.x+.21)<1e-9&&right.foot.position.y>.25,`${spec.id} right foot moved off the peg`);
 applyBikePose(bike,0,0,0,bike.riderRig.stopPose);assert.ok(bike.body.rotation.z<-.07,`${spec.id} did not lean gently to the left while stopped`);
 for(let i=0;i<120;i++)bike.riderRig.update(8,0,1/60);
 assert.ok(bike.riderRig.stopPose<.01,`${spec.id} stop pose did not return while moving`);
 assert.ok(left.foot.position.y>.25,`${spec.id} left foot did not return to the peg`);
 disposeBike(bike);
}});
test('brake lights illuminate smoothly on every bike and fade when braking stops',()=>{for(const spec of vehicles){
 const bike=createBike(spec.id),base=(bike.brakeLight.lens.material as T.MeshStandardMaterial).emissiveIntensity;
 bike.brakeLight.update(1,.2);assert.ok((bike.brakeLight.lens.material as T.MeshStandardMaterial).emissiveIntensity>base+1);const scale=spec.id==='gsx750'||spec.id==='r1200gs'?.08:1;
 assert.ok(Math.abs(bike.brakeLight.glow.intensity-1.6*scale*(1-Math.exp(-18*.2)))<1e-6,spec.id);
 const lit=(bike.brakeLight.lens.material as T.MeshStandardMaterial).emissiveIntensity;bike.brakeLight.update(0,.01);assert.ok((bike.brakeLight.lens.material as T.MeshStandardMaterial).emissiveIntensity<lit);assert.ok(bike.brakeLight.glow.intensity>0);
 for(let i=0;i<60;i++)bike.brakeLight.update(0,1/60);
 assert.ok(Math.abs((bike.brakeLight.lens.material as T.MeshStandardMaterial).emissiveIntensity-base)<.001);assert.ok(bike.brakeLight.glow.intensity<.001);disposeBike(bike);
}});
test('CG 150 rider head remains connected to a proportionate neck',()=>{const bike=createBike('cg150'),neck=bike.riderRig.neck,head=bike.riderRig.head,torso=bike.riderRig.torso,neckTop=neck.position.y+neck.scale.y/2,neckBottom=neck.position.y-neck.scale.y/2,torsoTop=torso.position.y+.27;assert.ok(neck.scale.y<.1);assert.ok(neckBottom<torsoTop, 'neck should overlap the torso');assert.ok(neckTop>head.position.y-.18,'neck should connect to the head');assert.ok(head.position.y<1.6,'CG 150 head should stay at a proportionate height');disposeBike(bike)});
test('wheelie passes the old 45-degree cap, loop-out falls, braking lands, and reset recovers',()=>{
 // Measure deceleration from loop-out, before the bike has come to rest.
 // The time to reach the balance point depends on the available rear support.
 const r=new Ride();
 r.speed=3;r.x=-310;r.z=0;r.contact=()=>{r.pitch=0};
 for(let i=0;i<30;i++)r.step(1/60,1,0,0,[],false,-1,true,false,1);
 for(let i=0;i<300&&!r.fallen;i++)flatStep(r,-1);
 assert.ok(r.wheelie>Math.PI/4);
 assert.equal(r.fallen,true);
 const fallenSpeed=r.speed;
 assert.ok(fallenSpeed>0);
 for(let i=0;i<12;i++)r.step(1/60,1,0,1,[],false,-1);
 assert.ok(r.speed<fallenSpeed);
 r.recover();assert.equal(r.fallen,false);assert.equal(r.wheelie,0);const landing=new Ride();landing.speed=10/3.6;landing.wheelie=Math.PI/3;for(let i=0;i<120;i++)flatStep(landing,0,0,1);assert.equal(landing.fallen,false);assert.ok(landing.wheelie<Math.PI/3);const slow=new Ride();slow.speed=1;for(let i=0;i<120;i++)flatStep(slow,-1,0);assert.equal(slow.wheelie,0);const grounded=new Ride(),liftedRide=new Ride();for(const moto of [grounded,liftedRide]){moto.speed=10;moto.steer=1;moto.heading=0}liftedRide.bodyLean=-1;liftedRide.wheelie=Math.PI/4;grounded.step(1/60,1,0,1,[]);liftedRide.step(1/60,1,0,1,[],false,-1);assert.ok(liftedRide.heading<grounded.heading*.6)});
test('wheelie rotation keeps rear axle fixed for all models and follows terrain pitch',()=>{for(const v of vehicles){const b=createBike(v.id);applyBikePose(b,.12,.1,0);b.body.updateMatrixWorld(true);const axle=b.wheels[0].getWorldPosition(new T.Vector3());applyBikePose(b,.12,.1,Math.PI/4);b.body.updateMatrixWorld(true);assert.ok(axle.distanceTo(b.wheels[0].getWorldPosition(new T.Vector3()))<1e-6);assert.ok(b.wheels[1].getWorldPosition(new T.Vector3()).y>axle.y+.6);disposeBike(b)}});
test('reference cruise uses the specified economy and configurable map scale',()=>{
 for(const spec of vehicles){
  const fuel=new Fuel(1),compressed=new Fuel(3);
  for(const f of [fuel,compressed])f.consume(spec.id,1000,60,.4,economySpeed(spec)*.55,0,false,spec.redlineRpm*.5);
  assert.ok(Math.abs(fuel.get(spec.id)-compressed.get(spec.id)-2/kmPerLiter[spec.id])<1e-10);
 }
});
