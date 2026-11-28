import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Powertrain} from '../src/powertrain';
import {vehicles} from '../src/vehicles';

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
