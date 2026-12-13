import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Vector3} from 'three';
import {applyBikePose} from '../src/bike-pose';
import {Ride} from '../src/riding';
import {RiderPosture} from '../src/rider-posture';
import {Suspension,trailRelief} from '../src/suspension';
import {createBike,disposeBike} from '../src/vehicle-models';
import {getVehicle,vehicles} from '../src/vehicles';

const dt=1/60;
const span=(values:number[])=>Math.max(...values)-Math.min(...values);

test('dirt moves both wheel hubs independently and isolates the frame in both handling modes',t=>{
 for(const mode of ['arcade','simcade'] as const){
  const r=new Ride(()=>0);
  r.setHandlingMode(mode);
  r.spec=getVehicle('africaTwin');
  r.x=-17800;r.z=-8000;r.heading=0;r.gear=2;
  r.sampleContact=()=> 'terra';
  r.contact();
  const bike=createBike(r.spec.id),point=new Vector3();
  try{
   const frames:number[]=[],fork:number[]=[],arm:number[]=[],pitch:number[]=[],flex:number[]=[];
   for(let i=0;i<300;i++){
    r.speed=12;
    r.step(dt,0,0,0,[]);
    const {front,rear}=r.suspension;
    bike.root.position.y=r.visualY;
    applyBikePose(bike,r.visualPitch,r.visualLean,r.wheelie,0,front.travel,rear.travel,r.spec.wheelbase);
    assert.ok(!r.fallen&&!r.airborne);
    if(i<90)continue;
    frames.push(bike.body.getWorldPosition(point).y);
    fork.push(bike.wheels[1].getWorldPosition(point).y);
    arm.push(bike.wheels[0].getWorldPosition(point).y);
    pitch.push(bike.body.rotation.x);
    flex.push(r.posture.absorption);
   }
   t.diagnostic(mode+' / peak-to-peak mm (front, rear, frame, rider flex) '+[fork,arm,frames,flex].map(a=>(span(a)*1000).toFixed(1)).join(', '));
   assert.ok(span(fork)>.035&&span(arm)>.035);
   assert.ok(span(fork.map((y,i)=>y-arm[i]))>.04);
   assert.ok(span(frames)<Math.min(span(fork),span(arm))*.4);
   assert.ok(span(pitch)<.04);
   assert.ok(span(flex)>.004&&Math.max(...flex)<=.026);
   r.speed=0;
   for(let i=0;i<180;i++)r.step(dt,0,1,0,[]);
   assert.ok(Math.abs(r.suspension.front.relief)+Math.abs(r.suspension.rear.relief)+r.posture.absorption<1e-5);
  }finally{disposeBike(bike)}
 }
});

test('the rear follows the same dirt patch one wheelbase later, with no input from asphalt or airborne wheels',()=>{
 for(const spec of vehicles){
  const s=new Suspension(),delay=8;
  const samples:number[]=[];
  const tick=(f:number,r:number,contact=true)=>s.step(dt,spec,0,0,0,0,0,1,1,true,0,0,0,contact,true,f,r);
  for(let i=0;i<90;i++){
   const z=i*spec.wheelbase/delay;
   tick(trailRelief('terra',31,z),trailRelief('terra',31,z-spec.wheelbase));
   samples.push(s.front.relief);
   if(i>25)assert.ok(Math.abs(s.rear.relief-samples[i-delay])<1e-8,spec.id);
  }
  tick(.03,.025,false);
  assert.equal(s.front.relief,0);
  assert.notEqual(s.rear.relief,0);
  assert.equal(s.front.travel,s.front.compression);
  s.reset();
  tick(trailRelief('cascalho',11,3),trailRelief('asfalto',11,2));
  assert.notEqual(s.front.travel,0);
  assert.equal(s.rear.travel,0);
  assert.equal(trailRelief('paralelepipedo',11,3),0);
 }
});

test('opposite strokes flex a seated rider without pulling hands or boots off their anchors',()=>{
 const bike=createBike('africaTwin'),rig=bike.riderRig,p=new RiderPosture();
 try{
  const tick=(front:number,rear:number)=>{
   p.step(dt,'africaTwin',11,0,0,0,true,0,front,rear);
   rig.update(11,0,dt,false,0,0,false,0,0,false,p);
  };
  for(let i=0;i<90;i++)tick(0,0);
  const rest=rig.torso.rotation.x,seat=rig.hips.position.y;
  const anchors=rig.limbs.map(l=>({
   hand:l.hand.position.clone(),boot:l.foot.position.clone(),elbow:l.arm.lower.getWorldPosition(new Vector3())
  }));
  tick(-.02,.02);
  assert.ok(rig.torso.rotation.x>rest+.01&&rig.torso.rotation.x<rest+.08);
  assert.ok(rig.hips.position.y<seat&&rig.hips.position.y>seat-.01);
  for(const [i,limb] of rig.limbs.entries()){
   assert.ok(limb.hand.position.distanceTo(anchors[i].hand)<1e-6);
   assert.ok(limb.foot.position.distanceTo(anchors[i].boot)<1e-6);
   assert.ok(limb.arm.lower.getWorldPosition(new Vector3()).distanceTo(anchors[i].elbow)>.001);
  }
  for(let i=0;i<120;i++)tick(-.02,.02);
  assert.ok(Math.abs(rig.torso.rotation.x-rest)<1e-6);
 }finally{disposeBike(bike)}
});
