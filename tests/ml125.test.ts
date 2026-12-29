import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capacities} from '../src/fuel';
import {Ride} from '../src/riding';
import {getVehicle} from '../src/vehicles';
import model from '../src/assets/ml125-model.json';

test('ML 125 retains the urban garage slot and engine sound',()=>{
 const spec=getVehicle('urban');
 assert.match(spec.name,/Honda ML 125/);
 assert.deepEqual([spec.audio,spec.pitch,spec.filter],['engine',1.12,2300]);
 assert.equal(capacities.urban,12);
 assert.equal(spec.mass,110);
 const curve=spec.torqueCurve;
 assert.equal(Math.max(...curve.map(p=>p.torqueNm)),.94*9.80665);
 assert.equal(curve.find(p=>p.rpm===7500)?.torqueNm,.94*9.80665);
 assert.equal(spec.peakPowerRpm,9000);
 const power=curve.map(p=>p.rpm*p.torqueNm*Math.PI/30/735.49875);
 assert.ok(Math.abs(Math.max(...power)-11)<.01);
});

test('ML 125 reaches the specified speed range in each gear',()=>{
 const spec=getVehicle('urban'),ride=new Ride();
 assert.equal(spec.redlineRpm,10000);
 assert.equal(spec.gears,5);
 assert.deepEqual(spec.gearRatios,[2.769,1.882,1.4,1.13,.96]);
 [40,59,79,98,115].forEach((target,i)=>{
  const speed=ride.engine.speedAtRedline(spec,i+1)*3.6;
  assert.ok(Math.abs(speed-target)<1, String(speed));
 });
});

test('ML wheels, fork and swingarm have independent meshes',()=>{
 for(const name of ['Body','Steering','FrontSuspension','RearSuspension','FrontWheel','RearWheel']){
  const part=model.parts.find(p=>p.name===name);
  assert.ok(part?.meshes.length,name);
  for(const m of part.meshes){
   const count=Buffer.from(m.positions,'base64').length/12;
   assert.ok(count>0 && Buffer.from(m.normals,'base64').length===count*6);
   const indices=Buffer.from(m.indices,'base64');
   assert.ok(indices.length>0 && indices.length%12===0);
   for(let i=0;i<indices.length;i+=4)assert.ok(indices.readUInt32LE(i)<count);
  }
 }
});
