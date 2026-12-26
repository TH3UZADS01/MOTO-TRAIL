import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {vehicles} from '../src/vehicles';
import {RIDER_TUNING} from '../src/rider';
import {applyBikePose} from '../src/bike-pose';
import {ergonomics} from '../src/rider-posture';
import {steeringAngle} from '../src/riding';

const end=(mesh:T.Mesh,y:number)=>new T.Vector3(0,y,0).multiply(mesh.scale).applyQuaternion(mesh.quaternion).add(mesh.position);

test('GSX palms stay on the sloped grips through steering and throttle changes',()=>{
 const bike=createBike('gsx750'),rig=bike.riderRig;
 try{
  for(const firstPerson of [true,false])for(const angle of [0,-.45,.45])for(const throttle of [0,1]){
   bike.setSteering(angle);
   for(let i=0;i<60;i++)rig.update(10,angle,1/60,firstPerson,0,throttle);
   bike.root.updateMatrixWorld(true);
   for(const l of rig.limbs){
    const centre=bike.steering.worldToLocal(l.hand.getWorldPosition(new T.Vector3()));
    const axis=new T.Vector3(1,0,0).applyQuaternion(l.hand.quaternion)
     .applyQuaternion(bike.steering.quaternion.clone().invert());
    assert.ok(centre.distanceTo(new T.Vector3(.28*l.side,-.007,-.132))<.002,centre.toArray().join());
    assert.ok(axis.angleTo(new T.Vector3(1,-.45*l.side,-.6*l.side))<.01);
   }
  }
 }finally{disposeBike(bike)}
});

test('a passenger tracks the host saddle and lean with their own bike parked',()=>{
 const driver=createBike('africaTwin'),guest=createBike('pop');
 try{
  guest.root.position.set(-20,0,0);
  driver.root.position.set(30,2,50);
  driver.root.rotation.y=1.2;
  driver.body.rotation.set(.1,0,.45);
  guest.riderRig.onPassenger(driver.passengerSeat,true);
  assert.ok(guest.rider.getWorldPosition(new T.Vector3()).distanceTo(driver.passengerSeat.getWorldPosition(new T.Vector3()))<1e-8);
  assert.ok(guest.rider.getWorldQuaternion(new T.Quaternion()).angleTo(driver.body.getWorldQuaternion(new T.Quaternion()))<1e-7);
  assert.equal(guest.riderRig.head.visible,false);
  assert.equal(guest.root.position.x,-20);
  guest.riderRig.onPassenger(driver.passengerSeat);
  assert.equal(guest.riderRig.head.visible,true);
 }finally{disposeBike(driver);disposeBike(guest)}
});

test('seated pelvis stays on the saddle in either turn on every bike',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  try{
   const seated=rig.hips.position.clone();
   for(const speed of [2,15])for(const direction of [-1,1]){
    bike.setSteering(steeringAngle(speed,direction));
    for(let frame=0;frame<75;frame++)rig.update(speed,direction,1/60,false,0,.3,false,0,-direction*.3);
    assert.ok(rig.hips.position.distanceTo(seated)<1e-8,spec.id+' seat position');
    assert.ok(rig.torso.rotation.z*direction>.03,spec.id+' torso still leans');
   }
  }finally{disposeBike(bike)}
 }
});
test('standing elbows stay outboard through turns and follow the moving grips',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  for(const speed of [3,14]){
   let previous:T.Vector3[]=[];
   for(let i=0;i<=180;i++){
    const steer=Math.sin(i*Math.PI/90);
    bike.setSteering(.5*steer);
    rig.update(speed,steer,1/60,false,0,(1+steer)/2,false,0,-.35*steer,false,
     {stand:1,rise:ergonomics[spec.id].rise,sideLean:.3*steer,brace:.35*steer,absorption:0});
    const elbows=rig.limbs.map((limb,index)=>{
     const elbow=end(limb.upperArm,.5),shoulder=end(limb.upperArm,-.5);
     const outward=new T.Vector3(limb.side,0,0).applyQuaternion(rig.torso.quaternion);
     assert.ok(elbow.clone().sub(shoulder).dot(outward)>.025,spec.id+' outboard elbow');
     assert.ok(elbow.distanceTo(end(limb.forearm,-.5))<1e-8);
     const wrist=new T.Vector3(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(limb.hand.quaternion).add(limb.hand.position);
     assert.ok(wrist.distanceTo(end(limb.forearm,.5))<1e-8);
     if(previous.length)assert.ok(elbow.distanceTo(previous[index])<.025,spec.id+' continuous turn');
     return elbow;
    });
    previous=elbows;
   }
  }
  disposeBike(bike);
 }
});
test('throttle keeps rigid arms connected at elbow and rotating wrist on every motorcycle',()=>{
 for(const spec of vehicles){
  const b=createBike(spec.id);
  for(const body of [-1,0,1])for(const steer of [-.45,0,.45]){
   b.setSteering(steer);
   for(let frame=0;frame<150;frame++){
    const throttle=frame<75?1:0;
    b.riderRig.update(12,steer,1/60,true,body,throttle,false,.5);
    for(const limb of b.riderRig.limbs){
     assert.ok(Math.abs(limb.upperArm.scale.y-RIDER_TUNING.upperArmLength)<1e-9,spec.id+' upper arm length');
     assert.ok(Math.abs(limb.forearm.scale.y-RIDER_TUNING.forearmLength)<1e-9,spec.id+' forearm length');
     assert.ok(end(limb.upperArm,.5).distanceTo(end(limb.forearm,-.5))<1e-9,'elbow connected');
     const wrist=new T.Vector3(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(limb.hand.quaternion).add(limb.hand.position);
     assert.ok(end(limb.forearm,.5).distanceTo(wrist)<1e-9,'wrist connected');
    }
   }
  }
  b.setSteering(0);
  for(let i=0;i<120;i++)b.riderRig.update(12,0,1/60,false,0,1);
  assert.ok(Math.abs(b.riderRig.limbs.find(l=>l.side===-1)!.hand.rotation.x+RIDER_TUNING.throttleWrist)<1e-6,'full wrist intensity retained');
  disposeBike(b);
 }
});

test('the visible support sole stays on the road after stop lean and suspension travel',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  try{
   for(let i=0;i<240;i++)rig.update(0,0,1/60);
   const left=rig.limbs.find(l=>l.side===1)!;
   for(const shoes of ['jordan','airforce','original','casual','cria'] as const){
    rig.setOutfit({shoes});
    for(const [front,rear] of [[0,0],[.012,.022]]){
     applyBikePose(bike,0,0,0,rig.restPose,front,rear,spec.wheelbase);
     bike.root.updateMatrixWorld(true);
     const sole=new T.Box3().setFromObject(left.leg.tip,true).min.y;
     assert.ok(Math.abs(sole)<.001,spec.id+' '+shoes+' sole '+sole);
    }
   }
  }finally{disposeBike(bike)}
 }
});

test('smaller riders keep the neck embedded in torso and helmet, with the stopped foot on ground',()=>{
 for(const spec of vehicles){
  const b=createBike(spec.id),rig=b.riderRig;
  for(const body of [-1,0,1])for(const wheelie of [0,.7]){
   for(let i=0;i<120;i++)rig.update(12,.4,1/60,false,body,1,false,wheelie);
   const base=end(rig.neck,-.5).sub(rig.torso.position).applyQuaternion(rig.torso.quaternion.clone().invert());
   assert.ok(Math.abs(base.y)<rig.torso.scale.y,'neck base stays inside chest');
   const top=end(rig.neck,.5).sub(rig.head.position).applyQuaternion(rig.head.quaternion.clone().invert());
   assert.ok(Math.abs(top.y)<.156*RIDER_TUNING.bodyScale,'neck reaches helmet');
   const attached=rig.head.position.clone().sub(rig.torso.position).applyQuaternion(rig.torso.quaternion.clone().invert());
   assert.ok(Math.abs(attached.y-.35*RIDER_TUNING.bodyScale)<1e-8,'head follows chest');
  }
  for(let i=0;i<300;i++)rig.update(0,0,1/60,false);
  const foot=rig.limbs.find(l=>l.side===1)!.foot;
  assert.ok(Math.abs(rig.root.position.y+foot.position.y-foot.scale.y)<1e-7,'support foot reaches ground in bike space');
  assert.equal(rig.root.scale.x,1,'contact targets are not scaled with anatomy');
  disposeBike(b);
 }
});

test('neutral seated riders use their seat position with bent elbows and connected shoulders',()=>{
 // The sport riding poses bring the hips forward to match the clip-ons.
 const sportSeat={gsx750:-.2396,r15:-.2732};
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  const seat=sportSeat[spec.id as keyof typeof sportSeat]??-.36;
  assert.ok(Math.abs(rig.hips.position.z-seat)<1e-8,spec.id);
  if(spec.id==='gsx750'){
   const waist=new T.Vector3(0,-.23*RIDER_TUNING.bodyScale,0).applyQuaternion(rig.torso.quaternion).add(rig.torso.position);
   assert.ok(Math.abs(waist.z-rig.hips.position.z)<.06,'GSX torso meets the waist');
  }
  for(const limb of rig.limbs){
   const shoulder=new T.Vector3(limb.side*.16,.14,.05).multiplyScalar(RIDER_TUNING.bodyScale).applyQuaternion(rig.torso.quaternion).add(rig.torso.position);
   assert.ok(end(limb.upperArm,-.5).distanceTo(shoulder)<1e-8,spec.id);
   const joint=end(limb.upperArm,.5);
   const angle=shoulder.sub(joint).angleTo(end(limb.forearm,.5).sub(joint));
   assert.ok(angle>Math.PI*.46&&angle<Math.PI*.91,spec.id+' elbow angle '+angle);
  }
  disposeBike(bike);
 }
});

for(const id of ['xt660r','tiger800'] as const)test(id+' grips stay centred on the handlebars while steering and accelerating',()=>{
 const bike=createBike(id),rig=bike.riderRig;
 try{
  for(const firstPerson of [true,false])for(const angle of [0,-.45,.45])for(const throttle of [0,1]){
   bike.setSteering(angle);
   for(let i=0;i<60;i++)rig.update(10,angle,1/60,firstPerson,0,throttle);
   bike.root.updateMatrixWorld(true);
   for(const {hand,glove,side} of rig.limbs){
    const centre=id==='xt660r'?new T.Vector3(side*.305,.201,-.1865):
     side<0?new T.Vector3(-.398,.2433,-.2013):new T.Vector3(.398,.2446,-.208);
    const axis=id==='xt660r'?new T.Vector3(1,-side*.048,-side*.345):new T.Vector3(1,side*.065,-side*.436);
    for(const object of [hand,glove]){
     const actual=bike.steering.worldToLocal(object.getWorldPosition(new T.Vector3()));
     assert.ok(actual.distanceTo(centre)<.002,object.name+' '+actual.toArray());
    }
    const grip=new T.Vector3(1,0,0).applyQuaternion(hand.quaternion).applyQuaternion(bike.steering.quaternion.clone().invert());
    assert.ok(grip.angleTo(axis)<.01);
   }
  }
 }finally{disposeBike(bike)}
});

test('Tiger windscreen is transparent across the road sightline and separate from the black trim',()=>{
 const bike=createBike('tiger800');
 try{
  const glass=bike.body.getObjectByName('Body_Glass') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  assert.ok(glass.geometry.boundingBox!.max.y>1.49);
  assert.ok(glass.material.transparent&&glass.material.opacity<=.1&&!glass.material.depthWrite);
  assert.ok(!glass.castShadow);
  const trim=bike.body.getObjectByName('Body_ID12') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  assert.ok(!trim.material.transparent&&trim.geometry.boundingBox!.max.y<1.4);
 }finally{disposeBike(bike)}
});
