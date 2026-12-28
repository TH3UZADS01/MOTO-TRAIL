import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride,intakeHeights} from '../src/riding';
import {getVehicle,vehicles} from '../src/vehicles';
import {shoreline} from '../src/coast';
import {forestFord,footbridge} from '../src/alem-da-rodovia';
import {lakes} from '../src/terrain';
import {riverX} from '../src/map-layout';

// Flat test bed beneath the actual sea surface. Only the depth changes.
function submerged(depth:number){
 const bike=new Ride(()=>-depth);
 bike.x=shoreline(600)+30;bike.z=600;bike.heading=0;bike.contact();
 return bike;
}

test('deeper water progressively slows the same coasting bike without a hard stop',()=>{
 const speeds=[0,.1,.25,.5,.9,1.5].map(depth=>{
  const bike=submerged(depth);
  bike.speed=12;bike.contact();bike.engine.stop();
  for(let i=0;i<15;i++)bike.step(1/60,0,0,0,[]);
  return bike.speed;
 });
 assert.ok(speeds.every((v,i)=>v>0&&(!i||v<speeds[i-1])),speeds.join(', '));
});

test('each model runs just below the intake and cuts out on immersion even under throttle',()=>{
 for(const spec of vehicles){
  const limit=intakeHeights[spec.id];
  for(const depth of [limit-.01,limit]){
   const bike=submerged(depth);bike.spec=spec;bike.contact();
   bike.step(1/60,1,0,0,[]);
   assert.equal(bike.engine.running,depth<limit,spec.id);
   if(depth>=limit){
    assert.equal(bike.engine.rpm,0);
    assert.equal(bike.engineThrottle,0);
    assert.equal(bike.burnoutSpeed,0);
   }
  }
 }
});

test('water stops an idling bike and blocks electric, kick and bump starts until clear',()=>{
 const bike=submerged(1);bike.spec=getVehicle('cg150');
 bike.parkedIdle(1/60);
 const start=(held:boolean,kick=false)=>bike.engine.starter(.6,held,bike.spec,100,1,true,()=>.99,0,undefined,kick);
 assert.ok(!bike.engine.running);
 for(const kick of [false,true]){
  assert.match(start(true,kick)!,/submersa/);
  assert.ok(!bike.engine.running);
  start(false);
 }
 bike.gear=2;
 assert.equal(bike.engine.bumpStart(bike.spec,12,100,1,0,()=>.99),false);
 bike.x=shoreline(600)-30;
 bike.step(1/60,0,0,0,[]);
 assert.ok(!bike.engine.running);
 assert.equal(start(true),'Motor ligado');
});

test('rivers and lakes cut the motor, while shallow crossings and bridge decks stay usable',()=>{
 for(const site of [forestFord,footbridge,{x:riverX(200),z:200},...lakes]){
  const bike=new Ride();
  bike.x=site.x;bike.z=site.z;bike.heading=Math.PI/2;bike.contact();
  bike.step(1/60,1,1,0,[]);
  assert.equal(bike.engine.running,site===forestFord||site===footbridge);
 }
});
