import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VerticalPhysics,VERTICAL_TUNING} from '../src/vertical-physics';
import {Ride} from '../src/riding';
import {Suspension} from '../src/suspension';
import {getVehicle} from '../src/vehicles';
import {ground} from '../src/terrain';
import {interior} from '../src/map-layout';
import {besideTrack} from '../src/alem-da-rodovia';
import {Scene} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {CrashView} from '../src/crash-view';
import {OnFoot} from '../src/on-foot';

const spec=getVehicle('africaTwin'),base=spec.wheelbase;

test('the first tyre to land rotates the bike and the second gets a separate, smaller impact',()=>{
 for(const sign of [-1,1])for(const fps of [30,60,120]){
  const p=new VerticalPhysics(),s=new Suspension(),dt=1/fps;
  p.align(0,0,base);p.y=.85;p.verticalVelocity=-3;p.pitch=sign*.22;
  const hits:number[]=[];
  for(let i=0;i<fps*2;i++){
   p.step(dt,0,0,0,0,0,base,0,'simcade',()=>0,spec.centerOfMassRearDistance);
   s.absorbLanding(p.frontImpact,p.rearImpact);
   s.step(dt,spec,0,0,0,0,0,1,1,true,p.pitch,0,0,p.frontWheelContact,p.rearWheelContact);
   assert.ok(p.y-Math.abs(Math.sin(p.pitch))*base/2>=-1e-6);
   if(!p.landingImpact)continue;
   const frontFirst=sign<0;
   assert.equal(p.landingFront,hits.length===0?frontFirst:!frontFirst);
   assert.equal(p.landingRear,!p.landingFront);
   if(hits.length===0){
    assert.ok(p.pitchAngularVelocity*sign<0);
    assert.equal(p.frontWheelContact,frontFirst);
    assert.equal(p.rearWheelContact,!frontFirst);
    assert.equal(frontFirst?s.rear.normalLoad:s.front.normalLoad,0);
   }
   hits.push(p.landingImpact);
  }
  assert.equal(hits.length,2);
  assert.ok(hits[0]>hits[1]&&hits[1]>.55);
  assert.ok(p.frontWheelContact&&p.rearWheelContact);
  assert.ok(Math.abs(s.front.compression)+Math.abs(s.rear.compression)<.001);
 }
});

test('airborne centre of mass is ballistic despite pitch and a moving ground profile',()=>{
 for(const fps of [30,60,120]){
  const p=new VerticalPhysics(),dt=1/fps,offset=.1;
  p.y=4;p.verticalVelocity=3;p.pitch=.2;p.pitchAngularVelocity=-.4;
  p.airborne=true;p.frontWheelContact=p.rearWheelContact=false;
  const y0=p.y+offset*Math.sin(p.pitch),v0=p.verticalVelocity+offset*Math.cos(p.pitch)*p.pitchAngularVelocity;
  for(let i=1;i<=fps;i++){
   const t=i*dt;
   p.step(dt,0,18*(t-dt),0,18*t,0,base,0,'simcade',(_x,z)=>.8*Math.sin(z),base/2+offset);
   const y=p.y+offset*Math.sin(p.pitch);
   assert.ok(p.airborne);
   assert.ok(Math.abs(y-(y0+v0*t-.5*VERTICAL_TUNING.gravity*t*t))<1e-6);
  }
 }
});

test('throttle and brakes change wheel speed and pitch without changing the airborne trajectory',()=>{
 for(const mode of ['arcade','simcade'] as const){
  function fly(gas:number,brake:number){
   const r=new Ride(()=>0);r.setHandlingMode(mode);r.spec=spec;
   r.x=-17800;r.z=-8000;r.heading=.3;r.speed=15;r.gear=2;r.contact();r.y=6;
   r.step(1/60,0,0,0,[]);
   for(let i=0;i<32;i++){
    r.step(1/60,gas,brake,1,[],false,0,false,true);
    assert.ok(r.airborne&&!r.frontWheelGrounded&&!r.rearWheelGrounded);
    assert.equal(r.wheelie,0);
   }
   return r;
  }
  const gas=fly(1,0),coast=fly(0,0),brake=fly(0,1);
  assert.ok(gas.rearWheelSpeed>coast.rearWheelSpeed&&brake.frontWheelSpeed<coast.frontWheelSpeed);
  assert.ok(gas.pitch-coast.pitch>.14&&coast.pitch-brake.pitch>.14);
  for(const r of [gas,brake]){
   assert.ok(Math.abs(r.x-coast.x)+Math.abs(r.z-coast.z)<1e-6);
   assert.equal(r.heading,.3);
   assert.equal(r.speed,coast.speed);
  }
 }
});

test('the actual motocross loop has takeoffs, separate tyre contacts and controlled landings',t=>{
 const track=interior.roads.find(r=>r.id==='motocross-ida')!;
 const p=new VerticalPhysics(),speed=21,dt=1/60;
 let flights=0,single=0,touchdowns=0,time=0,longest=0;
 const start=besideTrack(track,5,0);
 const dx=base*.5*Math.sin(start.angle),dz=base*.5*Math.cos(start.angle);
 p.align(ground(start.x+dx,start.z+dz),ground(start.x-dx,start.z-dz),base);
 for(let i=5;i<track.points.length-1;i++){
  const a=track.points[i],b=track.points[i+1],x=b.x-a.x,z=b.z-a.z;
  const steps=Math.ceil(Math.hypot(x,z)/(speed*dt));
  for(let j=0;j<steps;j++){
   const wasAir=p.airborne;
   p.step(dt,a.x+x*j/steps,a.z+z*j/steps,a.x+x*(j+1)/steps,a.z+z*(j+1)/steps,
    Math.atan2(x,z),base,0,'simcade',ground,spec.centerOfMassRearDistance);
   if(p.airborne&&!wasAir)flights++;
   if(p.frontWheelContact!==p.rearWheelContact)single++;
   if(p.landingImpact>0)touchdowns++;
   time=p.airborne?time+dt:0;
   longest=Math.max(time,longest);
   assert.ok(!p.airborne||(!p.frontWheelContact&&!p.rearWheelContact));
   assert.ok(Math.abs(p.pitch)<=VERTICAL_TUNING.simcade.maxPitch+1e-6);
  }
 }
 t.diagnostic(JSON.stringify({flights,single,touchdowns,longest}));
 assert.ok(flights>0&&single>0&&touchdowns>0&&longest>.08&&longest<2);
});

test('coasting over the motocross crest loads the fork and swingarm in sequence',()=>{
 const track=interior.roads.find(r=>r.id==='motocross-ida')!;
 const start=track.points[455],crest=track.points[483];
 for(const mode of ['arcade','simcade'] as const){
  const r=new Ride();
  r.spec=spec;r.setHandlingMode(mode);
  r.x=start.x;r.z=start.z;r.heading=Math.atan2(crest.x-start.x,crest.z-start.z);
  r.gear=1;r.contact();
  let flight=0,first=0,second=0;
  for(let tick=1;tick<=650;tick++){
   r.step(1/60,r.airborne?0:1,0,0,[],false,0,true,true);
   assert.ok(!r.fallen);
   if(r.airborne){
    assert.equal(r.suspension.front.normalLoad+r.suspension.rear.normalLoad,0);
    flight++;
   }else if(flight<15)flight=0;
   if(flight>=15){
    if(!first&&r.frontLandingImpact>0)first=tick;
    if(!second&&r.rearLandingImpact>0)second=tick;
    if(first&&second)break;
   }
  }
  assert.ok(flight>=15&&first>0&&second>first,mode+' '+JSON.stringify({flight,first,second}));
 }
});

test('a landing is judged against the slope at first contact, not world pitch or the second touchdown',()=>{
 for(const fps of [30,60,120]){
  for(const [angle,slope,fall] of [[-34,0,true],[-28,0,false],[-39,-25,false],[-21,14,true],[32,0,false]] as const){
   const grade=Math.tan(slope*Math.PI/180);
   const r=new Ride((_x,z)=>grade*(z+8000));
   r.x=-17800;r.z=-8000;r.heading=0;r.spec=spec;r.setHandlingMode('simcade');
   r.contact();r.y=1.8;r.pitch=angle*Math.PI/180;
   for(let i=0;i<fps*2;i++){
    r.step(1/fps,0,0,0,[]);
    if(r.fallen)break;
   }
   assert.equal(r.fallen,fall,JSON.stringify({fps,angle,slope}));
   if(fall)assert.equal(r.crash?.kind,'nose-dive');
  }
 }
});

test('the same jump can be lifted, overbraked or saved before impact in both modes',()=>{
 const track=interior.roads.find(r=>r.id==='motocross-ida')!;
 const start=track.points[455],crest=track.points[483];
 for(const mode of ['arcade','simcade'] as const){
  for(const action of ['lift','brake','rear brake','tap','save']){
   const r=new Ride();r.setHandlingMode(mode);r.spec=spec;
   r.x=start.x;r.z=start.z;r.heading=Math.atan2(crest.x-start.x,crest.z-start.z);
   r.gear=1;r.contact();
   let frames=0;
   for(let tick=0;tick<650;tick++){
    const inJump=r.airborne&&r.distance>103;
    const drive=!inJump||action==='lift'||(action==='save'&&frames>=10);
    const brake=inJump&&(action==='brake'||(action==='tap'&&frames<6)||(action==='save'&&frames<10));
    r.step(1/60,Number(drive),Number(brake),0,[],false,0,true,true,false,0,inJump&&action==='rear brake');
    if(inJump)frames++;
    if(frames>0&&!r.airborne)break;
    assert.ok(!r.fallen,'no crash before contact');
   }
   const label=mode+' '+action;
   assert.ok(frames>15,label);
   const crash=action==='brake'||action==='rear brake';
   assert.equal(r.fallen,crash,label);
   if(action==='lift')assert.ok(r.rearWheelGrounded&&!r.frontWheelGrounded&&r.pitch>.15,label);
   if(crash){
    assert.equal(r.crash?.kind,'nose-dive',label);
    assert.ok(r.frontWheelGrounded&&!r.rearWheelGrounded,label);
    assert.ok(!r.engine.running);
    if(action==='brake'){
     const scene=new Scene(),bike=createBike(spec.id),view=new CrashView();
     try{
      scene.add(bike.root);bike.root.position.set(r.x-1,r.y,r.z);bike.root.rotation.y=r.heading;
      const saddle=bike.rider.position.clone().applyQuaternion(r.crash!.bike.orientation).add(r.crash!.bike.origin());
      view.update(bike,r,scene,new OnFoot(),1/60);
      assert.equal(bike.rider.parent,scene);
      assert.ok(r.crash!.rider);
      assert.ok(r.crash!.rider!.origin().distanceTo(saddle)<1e-5);
      assert.ok(r.crash!.incoming.length()>r.crash!.bike.velocity.length());
     }finally{view.reset();disposeBike(bike)}
    }
    r.recover();assert.ok(!r.fallen&&!r.crash);
   }
  }
 }
});
