import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Ride,steeringAngle} from '../src/riding';
import {OnFoot} from '../src/on-foot';
import {RiderPosture} from '../src/rider-posture';
import {applyBikePose} from '../src/bike-pose';
import {createBike,disposeBike} from '../src/vehicle-models';
import {getVehicle,vehicles} from '../src/vehicles';
import type {ContactSurface} from '../src/traction';

test('standing requires actual motion and stopping cancels it until another press',()=>{
 const p=new RiderPosture();
 const tick=(speed:number)=>p.step(1/60,'africaTwin',speed,0,0,0,true,0,0,0);
 assert.equal(p.toggleStanding(0),false);
 tick(8);assert.equal(p.stand,0);
 assert.ok(p.toggleStanding(8));
 for(let i=0;i<100;i++)tick(8);
 assert.ok(p.stand>.99);
 tick(.7);assert.ok(p.stand>0&&p.stand<.6);
 tick(0);assert.equal(p.stand,0);assert.equal(p.rise,0);
 assert.ok(!p.standing);
 tick(8);assert.equal(p.stand,0);
 const r=new Ride(()=>0);r.speed=3;r.contact();
 r.posture.toggleStanding(r.speed);
 for(let i=0;i<100;i++)r.step(1/60,0,1,0,[]);
 assert.equal(r.speed,0);assert.equal(r.posture.stand,0);assert.ok(!r.posture.standing);
});

test('trails turn in faster, change direction sooner and ease off at speed',()=>{
 function turn(surface:ContactSurface,speed:number){
  const r=new Ride(()=>0);r.spec=getVehicle('africaTwin');
  r.heading=0;r.speed=speed;r.contact();r.sampleContact=()=>surface;
  r.softGround=surface!=='asfalto';
  const tick=(steer:number)=>{
   r.speed=speed;r.step(1/60,0,0,steer,[]);
   assert.ok(!r.fallen&&Math.abs(r.steer)<=.8);
  };
  for(let i=0;i<30;i++)tick(.8);
  const entry=r.steer,angle=r.heading,lean=Math.abs(r.lean);
  const lock=r.handlebarAngle/steeringAngle(r.speed,r.steer,r.wheelie);
  let reverse=0;
  while(r.steer>=0&&reverse<40){
   const previous=r.steer;tick(-.8);
   reverse+=r.steer>=0?1:previous/(previous-r.steer);
  }
  return {entry,angle,lean,lock,reverse};
 }
 const paved=turn('asfalto',12);
 assert.equal(paved.lock,1);
 for(const surface of ['terra','cascalho','areia','lama'] as const){
  const trail=turn(surface,12);
  assert.ok(trail.lock>1.10&&trail.lock>turn(surface,30).lock);
  const label=JSON.stringify({surface,trail,paved});
  if(surface==='areia'||surface==='lama'){
   assert.ok(trail.angle>0&&trail.angle<paved.angle*1.35&&trail.lean>.2,label); 
   continue;
  }
  assert.ok(trail.entry>paved.entry&&trail.reverse<paved.reverse,label);
  const degrees=trail.angle*180/Math.PI;
  assert.ok(degrees>15&&trail.lean>.28,label);
 }
});

test('mount path retains long walls, checks both sides and respects floor height',()=>{
 const r=new Ride(),f=new OnFoot();r.heading=0;r.contact();
 const wall={x:r.x+.62,z:r.z+6,r:8,halfX:.1,halfZ:7};
 const other={...wall,x:r.x-.62};
 assert.equal(f.mount(r,[wall,other]),false);
 assert.ok(f.mount(r,[wall,{...other,floor:r.y+3}]));
 assert.equal(f.side,-1);
 for(let i=0;i<90;i++)f.step(1/60,r,0,0,[]);
 assert.equal(f.mount(r,[other]),false);
 assert.ok(f.mount(r,[]));
});

test('mounting from near the rear wheel steps up to the seat before raising a leg',()=>{
 const r=new Ride();r.heading=0;r.spec=getVehicle('africaTwin');
 const f=new OnFoot();f.disembark(r.x+.55,r.z-1.1,0,[],r.y);
 assert.ok(f.mount(r,[]));
 for(let frame=0;frame<60&&f.blend===1;frame++)f.step(1/60,r,0,0,[]);
 assert.ok(f.blend<1&&f.blend>.99);
 assert.ok(Math.abs(f.x-r.x-.72)<.01&&Math.abs(f.z-r.z-r.spec.wheelbase*.09)<.01);
 for(let i=0;i<90;i++)f.step(1/60,r,0,0,[]);
 assert.ok(f.riding);
});

test('mounts mirror across both sides, plant a boot and swing the other behind the seat',()=>{
 for(const spec of vehicles){
  if(spec.id==='saveiro')continue; // Cabin entry is tested separately below.
  const bike=createBike(spec.id),rig=bike.riderRig;
  try{
   for(let i=0;i<150;i++)rig.update(0,0,1/60);
   for(const side of [-1,1]){
    const swing=rig.limbs.find(l=>l.side===-side)!,support=rig.limbs.find(l=>l.side===side)!;
    const path:Vector3[]=[];
    let previousKnee:Vector3|undefined;
    for(let frame=0;frame<=200;frame++){
     const i=100-Math.abs(100-frame),t=i/100;
     rig.update(0,0,1/60);
     applyBikePose(bike,0,0,0,rig.stopPose,0,0,spec.wheelbase,false,0,t);
     rig.onFoot(side*.72*t,0,.09*spec.wheelbase*t,0,t,side,0,0,0,()=>0);
     const foot=swing.leg.tip.getWorldPosition(new Vector3()),knee=swing.leg.lower.getWorldPosition(new Vector3());
     if(frame<=100)path.push(foot);else assert.ok(path[i].distanceTo(foot)<.001,`${spec.id} ${i} ${path[i].distanceTo(foot)}`);
     if(previousKnee)assert.ok(previousKnee.distanceTo(knee)<.085,spec.id);
     previousKnee=knee;
     if(t>=.15&&t<=.84){
      const planted=support.leg.tip.getWorldPosition(new Vector3());
      assert.ok(planted.distanceTo(new Vector3(.57*side,.069,0))<.005,spec.id);
     }
     const hip=swing.leg.socket.getWorldPosition(new Vector3());
     assert.ok(knee.y<hip.y && foot.y<.95,spec.id);
     if(t>=.43&&t<=.53)assert.ok(foot.z<-.62&&foot.y>.76,spec.id);
    }
    assert.ok(path[25].x*side<-.20&&path[70].x*side>.45,spec.id);
   }
  }finally{disposeBike(bike)}
 }
});

test('Saveiro opens the approached door, keeps the driver above the seat and closes on entry',()=>{
 const truck=createBike('saveiro'),rig=truck.riderRig;
 try{
  const r=new Ride();r.spec=getVehicle('saveiro');r.heading=.75;r.contact();
  truck.root.position.set(r.x,r.y,r.z);truck.root.rotation.y=r.heading;
  for(const side of [1,-1]){
   const f=new OnFoot();
   const wall={x:r.x+.72*Math.cos(r.heading),z:r.z-.72*Math.sin(r.heading),r:.25};
   assert.ok(f.mount(r,side===1?[]:[wall]));
   assert.equal(f.side,side);
   const {hinge,glass}=truck.pickup!.doors[side===1?0:1];
   assert.equal(glass.parent,hinge);
   let previous:Vector3|undefined;
   for(const entering of [false,true]){
    if(entering)assert.ok(f.mount(r,[]));
    let opened=false;
    for(let i=0;i<150;i++){
     f.step(1/60,r,0,0,[]);
     rig.update(0,0,1/60);
     if(!f.riding)rig.onFoot(f.x,f.y,f.z,f.heading,f.blend,f.side,0,0,0);
     const pelvis=rig.anatomy.pelvis.getWorldPosition(new Vector3());
     assert.ok(pelvis.y>r.y+.49);
     if(previous)assert.ok(previous.distanceTo(pelvis)<.07);
     previous=pelvis;
     if(f.blend>.35&&f.blend<.65){
      assert.ok(hinge.rotation.y*side<-.95);
      opened=true;
     }
    }
    assert.ok(opened);
    assert.equal(f.riding,entering);
    assert.ok(Math.abs(hinge.rotation.y)<.001);
   }
   assert.ok(truck.rider.position.distanceTo(new Vector3(.331,.51,.062))<.001);
  }
 }finally{disposeBike(truck)}
});

test('parking always settles left by 15 degrees and hands over to pushing or mounting',()=>{
 const bike=createBike('cub');
 try{
  const roll=(blend:number,pushSide=0,bank=0,fallen=false)=>{
   applyBikePose(bike,0,bank,0,1,0,0,1,fallen,pushSide,blend);
   return bike.body.rotation.z;
  };
  const parked=-15*Math.PI/180;
  assert.ok(Math.abs(roll(0)+.08)<1e-8);
  assert.ok(Math.abs(roll(.5)-roll(0))<1e-8);
  assert.ok(roll(.75)<roll(0)&&roll(.75)>parked);
  assert.ok(Math.abs(roll(1)-parked)<1e-8);
  assert.ok(Math.abs(roll(1,0,.12)-parked-.12)<1e-8);
  assert.equal(roll(1,0,0,true),roll(0,0,0,true));
  for(const side of [-1,1]){
   assert.ok(Math.abs(roll(1,side)+.27*side)<1e-8);
   assert.ok(Math.abs(roll(1,side*.5)-(parked-.27*side)*.5)<1e-8);
   assert.ok(Math.abs(roll(1)-parked)<1e-8);
  }
  assert.ok(Math.abs(roll(0)+.08)<1e-8);
 }finally{disposeBike(bike)}
});
