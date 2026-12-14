import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';

test('stock GSX preserves Simcade acceleration through 299 km/h on level asphalt',()=>{
 for(const hz of [30,60,120]){
  const r=new Ride();r.spec=vehicles.find(v=>v.id==='gsx750')!;

  r.contact=()=>{r.pitch=0};r.sampleContact=()=> 'asfalto';
  let elapsed=0,time100=0;
  while(elapsed<35&&r.speed*3.6<298.5&&!r.fallen){
   // Keep the straight-line benchmark away from map obstacles and terrain changes.
   r.x=-310;r.z=0;
   r.step(1/hz,1,0,0,[],false,1,true);
   elapsed+=1/hz;
   if(!time100&&r.speed*3.6>=100)time100=elapsed;
  }
  assert.equal(r.fallen,false);
  assert.equal(r.gear,6);
  assert.ok(r.speed*3.6>=298.5);
  // Simcade reference before removing the other drive and handling curves.
  const baseline=hz===30?22.60:22.77;
  const mode=`${hz} Hz`;
  assert.ok(Math.abs(time100-3.05)<.05,`${mode}: 0–100 ${time100}s`);
  assert.ok(Math.abs(elapsed-baseline)<.06,`${mode}: 0–299 ${elapsed}s (before ${baseline}s)`);
 }
});
