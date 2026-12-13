import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Powertrain} from '../src/powertrain';
import {Ride} from '../src/riding';
import {getVehicle,vehicles} from '../src/vehicles';

test('free engine RPM decays gradually in neutral and with clutch pulled, independently of frame rate',()=>{
 const spec=vehicles.find(v=>v.id==='gsx750')!;
 for(const lever of [0,1]){
  const results=[];
  for(const hz of [30,60,120]){
   const engine=new Powertrain();engine.gear=lever?1:0;engine.rpm=spec.redlineRpm;
   let previous=engine.rpm;
   for(let i=0;i<hz;i++){
    engine.update(1/hz,0,spec,spec.maxSpeed,0,0,false,false,true,lever);
    assert.ok(engine.rpm<previous&&engine.rpm>spec.idleRpm);
    if(i===0)assert.ok(engine.rpm>spec.redlineRpm*.9);
    previous=engine.rpm;
   }
   const excess=(engine.rpm-spec.idleRpm)/(spec.redlineRpm-spec.idleRpm);
   assert.ok(excess>.07&&excess<.1);
   results.push(engine.rpm);
  }
  assert.ok(Math.max(...results)-Math.min(...results)<1e-6);
 }
});

test('engaged transmission still ties RPM to wheel speed while coasting',()=>{
 for(const spec of vehicles){
  const engine=new Powertrain();engine.gear=1;engine.rpm=spec.redlineRpm;
  const expected=spec.redlineRpm*.8;
  const speed=engine.speedAtRpm(expected,spec,1);
  engine.update(1/60,speed,spec,spec.maxSpeed,0,0,false,false,true);
  assert.ok(Math.abs(engine.rpm-expected)<1e-6,spec.id);
 }
});

test('jump RPM follows neutral throttle and the limiter, then reconnects in the selected gear',()=>{
 for(const mode of ['arcade','simcade'] as const)for(const automatic of [false,true]){
  const r=new Ride(()=>0),spec=getVehicle('africaTwin'),neutral=new Powertrain();
  r.spec=spec;r.setHandlingMode(mode);r.gear=2;
  r.x=-17800;r.z=-8000;r.heading=0;r.speed=r.engine.speedAtRpm(.55*spec.redlineRpm,spec);
  r.contact();r.y+=5;
  const step=(gas:number)=>r.step(1/60,gas,0,0,[],false,0,automatic,mode==='simcade');
  step(0);
  assert.ok(r.airborne);
  const initial=r.engine.rpm;
  neutral.gear=0;neutral.rpm=initial;
  let cuts=0;
  for(let i=0;i<44;i++){
   const gas=i<30?1:0;
   step(gas);
   neutral.update(1/60,0,spec,spec.maxSpeed,gas,0,false,false,true);
   assert.ok(r.airborne);
   assert.equal(r.gear,2);
   assert.ok(Math.abs(r.engine.rpm-neutral.rpm)<1e-6);
   assert.ok(r.engine.rpm<=spec.redlineRpm);
   assert.equal(r.engine.cutting,neutral.cutting);
   if(r.engine.cutting)cuts++;
   if(i===18)assert.ok(r.engine.rpm>initial+1000);
  }
  assert.ok(cuts>0&&!r.engine.limiting);
  assert.ok(r.engine.rpm<spec.redlineRpm*.8&&r.engine.rpm>spec.idleRpm);
  for(let i=0;i<90&&!r.rearWheelGrounded;i++)step(0);
  assert.ok(r.rearWheelGrounded&&!r.fallen);
  const coupled=r.engine.wheelRpmFromSpeed(r.speed*(mode==='simcade'?1+r.rearContact.slipRatio:1),spec);
  step(0);
  assert.equal(r.gear,2);
  assert.ok(Math.abs(r.engine.rpm-coupled)<1e-5);
 }
});

test('airborne throttle leaves an engine with the ignition off silent',()=>{
 const r=new Ride(()=>0);
 r.spec=getVehicle('africaTwin');r.speed=16;r.contact();r.y+=5;r.engine.stop();
 for(let i=0;i<25;i++){
  r.step(1/60,1,0,0,[]);
  assert.ok(r.airborne);
  assert.equal(r.engine.rpm,0);
  assert.equal(r.engineThrottle,0);
 }
});
