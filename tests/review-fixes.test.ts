import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {surfaces} from '../src/traction';
import {Ride,BRAKING_TUNING} from '../src/riding';
import {Powertrain} from '../src/powertrain';
import {vehicles,getVehicle} from '../src/vehicles';
import {TireParticles} from '../src/tire-particles';
import {Sound} from '../src/audio';

function step(r:Ride,gas=0,body=0,brake=0,dt=1/60){r.x=-310;r.z=0;r.contact=()=>{r.pitch=0};r.step(dt,gas,brake,0,[],false,body,false)}
test('ground contact never stores downward wheelie momentum',()=>{
 const r=new Ride();for(let i=0;i<600;i++)step(r);
 assert.equal(r.wheelie,0);assert.equal((r as any).wheelieAngularVelocity,0);
});
test('stalled braking integrates acceleration once',()=>{
 const losses:number[]=[];
 for(const dt of [1/60,1/30]){const r=new Ride(()=>0);r.sampleContact=()=> 'asfalto';r.spec=getVehicle('cg150');r.speed=2;r.gear=5;r.engine.rpm=0;r.engine.stalled=true;for(let i=0;i<Math.round(.3/dt);i++)step(r,1,0,1,dt);r.speed=2;step(r,1,0,1,dt);assert.equal(r.engine.stalled,true);losses.push((2-r.speed)/dt)}
 // Wheel force is cut on stall. Only the service brake and rolling resistance remain.
 const expected=BRAKING_TUNING.deceleration*getVehicle('cg150').braking!*surfaces.asfalto.brake;
 assert.ok(losses.every(loss=>loss>expected && loss<expected+.4));assert.ok(Math.abs(losses[0]-losses[1])<.1);
});
test('packing live particles preserves each simulation position after a dead slot',()=>{
 const dust:any=new TireParticles(new T.Scene());
 for(const i of [1,2]){Object.assign(dust.particles[i],{life:1,duration:1,vx:0,vy:0,vz:0});dust.positions[i*3]=i*10}
 dust.activeCount=2;dust.advance(.01);dust.advance(.01);
 const pos=dust.points.geometry.getAttribute('position');assert.equal(pos.getX(0),10);assert.equal(pos.getX(1),20);dust.dispose();
});
test('only powerful bikes can lift with rearward input and throttle alone',()=>{
 const powerful=['gsx750','r1200gs','africaTwin','xt660r','tiger660','tiger800','yz450f','crf450r','ktm450','harley','xj6'];
 for(const spec of vehicles){
  const r=new Ride(()=>0);r.spec=spec;r.speed=3;r.sampleContact=()=> 'asfalto';
  let peak=0;
  for(let i=0;i<160&&peak<.1;i++){
   step(r,1,-1);
   assert.equal(r.engine.releaseImpulse,0,spec.id);
   peak=Math.max(peak,r.wheelie);
  }
  if(powerful.includes(spec.id))assert.ok(peak>=.1,spec.id);
  else assert.equal(peak,0,spec.id);
 }
});
function holdClutch(r:Ride){
 r.x=-310;r.z=0;r.contact=()=>{r.pitch=0};
 for(let i=0;i<30;i++){
  r.step(1/60,1,0,0,[],false,-1,false,false,1);
  assert.equal(r.wheelie,0,r.spec.id);
 }
}
test('each bike can release body input and balance on throttle alone, then brake down',()=>{
 for(const spec of vehicles){const r=new Ride();r.spec=spec;r.speed=3;holdClutch(r);let lifted=false,airFrames=0;
  for(let i=0;i<360;i++){
   const gas=lifted?Math.max(0,Math.min(1,.55+(.5-r.wheelie)*2-(r as any).wheelieAngularVelocity*.8)):1;
   step(r,gas,lifted?0:-1);if(r.wheelie>.4)lifted=true;if(lifted&&r.wheelie>.08&&!r.fallen)airFrames++;
  }
  // Faster gravity return shortens the run as first gear reaches its limiter.
  // Still require sustained throttle control after the body input was released.
  assert.ok(lifted&&airFrames>60,spec.id);assert.equal(r.fallen,false,spec.id);
  r.wheelie=.6;(r as any).wheelieAngularVelocity=0;for(let i=0;i<120;i++)step(r,0,0,1);
  assert.equal(r.wheelie,0,spec.id);
 }
});
test('45 degree wheelie returns promptly without throttle and faster with braking',()=>{
 for(const spec of vehicles){const durations:number[]=[];
  for(const brake of [0,1]){const r=new Ride();r.spec=spec;r.speed=5;r.wheelie=Math.PI/4;let ticks=0;
   while(r.wheelie>0&&ticks<180){step(r,0,0,brake);ticks++}
   assert.equal(r.wheelie,0,spec.id);assert.equal((r as any).wheelieAngularVelocity,0);durations.push(ticks/60);
  }
  assert.ok(durations[0]>=.4&&durations[0]<.95,`${spec.id}: coast ${durations[0]}`);
  assert.ok(durations[1]<.75&&durations[1]<durations[0],`${spec.id}: brake ${durations[1]}`);
 }
});
test('a manual clutch release with rearward input lifts each bike',()=>{
 for(const spec of vehicles){
  const r=new Ride();r.spec=spec;r.speed=3;holdClutch(r);
  for(let i=0;i<90&&r.wheelie<.1;i++)step(r,1,-1);
  assert.ok(r.wheelie>=.1,spec.id);
 }
});
test('muted effects do not queue discovery or crash sounds',()=>{
 const s:any=new Sound();s.effects=0;s.playDiscovery();s.playCrash();assert.equal(s.queuedDiscoveries,0);assert.equal(s.crashQueued,false);
});
test('effects volume updates the shared gain even for already scheduled sounds',()=>{
 const s:any=new Sound();let target=-1;
 s.ctx={currentTime:2};s.effectsOutput={gain:{setTargetAtTime:(value:number)=>{target=value}}};
 s.effects=.2;assert.equal(target,.2);s.effects=0;assert.equal(target,0);assert.equal(s.volume,.5);
});
test('a manual clutch release is cancelled when disabled, stalled or in neutral',()=>{
 for(const mode of ['disabled','stall','gear']){
  const e=new Powertrain(),spec=getVehicle('cg150');
  e.rpm=spec.redlineRpm;
  for(let i=0;i<30;i++)e.updateLeverRelease(1/60,spec,3,1,1,true);
  if(mode==='gear')e.gear=0;
  if(mode==='stall')e.stalled=true;
  e.updateLeverRelease(1/60,spec,3,0,1,mode!=='disabled');
  assert.equal(e.releaseImpulse,0,mode);
 }
});

test('each forward gear can deliver a manual clutch impulse on every motorcycle',()=>{
 for(const spec of vehicles)for(let gear=1;gear<=spec.gears;gear++){
  const e=new Powertrain();e.gear=gear;const speed=e.speedAtRpm(spec.peakPowerRpm*.5,spec,gear);
  let peak=0;
  for(let tick=0;tick<100;tick++){
   const lever=tick<60?1:0;
   e.update(1/60,speed,spec,spec.maxSpeed,1,0,false,false,lever);
   e.updateLeverRelease(1/60,spec,speed,lever,1,true);
   peak=Math.max(peak,e.releaseImpulse);
  }
  assert.ok(peak>0,spec.id+' gear '+gear);
  assert.equal(e.releaseImpulse,0);
 }
});
