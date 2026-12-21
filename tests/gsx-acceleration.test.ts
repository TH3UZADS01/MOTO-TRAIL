import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';

test('stock GSX accelerates consistently through 265 km/h on level asphalt',()=>{
 for(const hz of [30,60,120]){
  const r=new Ride(()=>0);r.spec=vehicles.find(v=>v.id==='gsx750')!;

  r.x=-310;r.z=0;r.heading=0;r.contact();r.sampleContact=()=> 'asfalto';
  let elapsed=0,time100=0;
  while(elapsed<35&&r.speed*3.6<265&&!r.fallen){
   // Keep the straight-line benchmark away from map obstacles and terrain changes.
   r.x=-310;r.z=0;
   r.step(1/hz,1,0,0,[],false,1,true);
   elapsed+=1/hz;
   if(!time100&&r.speed*3.6>=100)time100=elapsed;
  }
  assert.equal(r.fallen,false);
  assert.equal(r.gear,6);
  assert.ok(r.speed*3.6>=265);
  const baseline=20.06;
  const mode=`${hz} Hz`;
  assert.ok(Math.abs(time100-3.16)<.05,`${mode}: 0–100 ${time100}s`);
  assert.ok(Math.abs(elapsed-baseline)<.06,`${mode}: 0–265 ${elapsed}s (before ${baseline}s)`);
 }
});
