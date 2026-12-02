import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VerticalPhysics} from '../src/vertical-physics';

const wheelbase=1.35;

test('a rising ramp carries vertical speed over its crest and gravity continues in flight',()=>{
 const terrain=(x:number,z:number)=>Math.max(0,Math.min(1,z*.25));
 for(const mode of ['arcade','simcade'] as const){
  const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
  physics.step(.4,0,0,0,4,0,wheelbase,0,mode,terrain);
  assert.ok(physics.y>.7,mode);
  const takeoffSpeed=physics.verticalVelocity;
  assert.ok(takeoffSpeed>1,mode);
  physics.step(.1,0,4,0,5,0,wheelbase,0,mode,terrain);
  assert.ok(physics.airborne,mode);
  assert.ok(physics.verticalVelocity<takeoffSpeed,mode);
  assert.ok(physics.verticalVelocity>takeoffSpeed-1.2,mode);
 }
});

test('the front and rear wheels can contact independently',()=>{
 const rearOnly=new VerticalPhysics();rearOnly.align(0,0,wheelbase);
 rearOnly.step(1/120,0,0,0,0,0,wheelbase,0,'simcade',(_x,z)=>z>0?-.3:0);
 assert.equal(rearOnly.frontWheelContact,false);
 assert.equal(rearOnly.rearWheelContact,true);
 assert.equal(rearOnly.airborne,false);

 const frontOnly=new VerticalPhysics();frontOnly.align(0,0,wheelbase);
 frontOnly.step(1/120,0,0,0,0,0,wheelbase,0,'simcade',(_x,z)=>z>0?.3:0);
 assert.equal(frontOnly.frontWheelContact,true);
 assert.equal(frontOnly.rearWheelContact,false);
 assert.equal(frontOnly.airborne,false);
});

test('a high-speed drop permits flight and stable substeps prevent ground tunnelling',()=>{
 const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
 const speed=299/3.6,dt=1/60;
 physics.step(dt,0,0,0,speed*dt,0,wheelbase,0,'simcade',(_x,z)=>z<.5?0:-3);
 assert.equal(physics.airborne,true);
 assert.ok(physics.y> -0.1);
 assert.ok(Number.isFinite(physics.verticalVelocity));
});

test('landing compresses the struck axles and dissipates impact without repeated bouncing',()=>{
 const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
 physics.y=.1;physics.verticalVelocity=-3.5;
 physics.frontWheelContact=physics.rearWheelContact=false;physics.airborne=true;
 physics.step(.1,0,0,0,0,0,wheelbase,0,'simcade',()=>0);
 assert.ok(physics.landingImpact>3);
 assert.equal(physics.landingFront,true);
 assert.equal(physics.landingRear,true);
 assert.ok(physics.y>=0);
 assert.ok(physics.verticalVelocity<.3);
 physics.step(.1,0,0,0,0,0,wheelbase,0,'simcade',()=>0);
 assert.ok(physics.y>=0);
 assert.ok(Math.abs(physics.verticalVelocity)<.3);
});

test('wheelie rotation does not project the chassis upward on flat ground',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
  physics.rearWheelContact=true;physics.frontWheelContact=false;
  let wheelie=.7;
  for(let i=0;i<120;i++){
   wheelie=Math.max(0,wheelie-.007);
   physics.step(1/60,0,0,0,.6,0,wheelbase,wheelie,mode,()=>0);
   assert.ok(physics.y>=-.001,mode);
   assert.ok(Math.abs(physics.verticalVelocity)<.25,mode);
   assert.equal(physics.airborne,false,mode);
  }
 }
});

test('front axle meets an elevation before the rear and produces natural positive pitch',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
  const speed=40/3.6;
  const terrain=(_x:number,z:number)=>z>.4?.18:0;
  physics.step(1/60,0,0,speed/60,0,0,wheelbase,0,mode,terrain);
  assert.ok(physics.pitch>0,mode);
 }
});

test('small high-speed undulations stay on ground without full airborne launches',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const physics=new VerticalPhysics();physics.align(0,0,wheelbase);
  const speed=299/3.6;
  const terrain=(_x:number,z:number)=>Math.abs(z%2-.5)<.12?.012:0;
  physics.step(1/60,0,0,0,speed/60,0,wheelbase,0,mode,terrain);
  assert.ok(physics.y>=-.02,mode);
  assert.ok(Number.isFinite(physics.verticalVelocity),mode);
  assert.ok(Math.abs(physics.verticalVelocity)<1.5,mode);
 }
});

test('both tyres stay planted on continuous uphill and downhill grades at different frame rates',()=>{
 for(const grade of [-.30,.30])for(const fps of [30,60,120])for(const mode of ['arcade','simcade'] as const){
  const p=new VerticalPhysics(),ground=(_x:number,z:number)=>grade*z;
  p.align(grade*wheelbase/2,-grade*wheelbase/2,wheelbase);
  let z=0;
  for(let i=0;i<fps*3;i++){
   const speed=23+i/fps,next=z+speed/fps;
   p.step(1/fps,0,z,0,next,0,wheelbase,0,mode,ground);
   assert.ok(p.frontWheelContact&&p.rearWheelContact);
   assert.ok(Math.abs(p.y-grade*next)<1e-7);
   assert.equal(p.landingImpact,0);
   z=next;
  }
 }
});
