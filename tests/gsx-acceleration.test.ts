import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';

test('stock GSX reaches indicated 299 km/h in 25–30 seconds on level asphalt',()=>{
 for(const handling of ['arcade','simcade'] as const)for(const realistic of [false,true]){
  const r=new Ride();r.spec=vehicles.find(v=>v.id==='gsx750')!;
  r.setHandlingMode(handling);
  r.contact=()=>{r.pitch=0};r.sampleContact=()=> 'asfalto';
  let elapsed=0;
  while(elapsed<35&&r.speed*3.6<298.5&&!r.fallen){
   // Keep the straight-line benchmark away from map obstacles and terrain changes.
   r.x=-310;r.z=0;
   r.step(1/60,1,0,0,[],false,1,true,realistic);
   elapsed+=1/60;
  }
  assert.equal(r.fallen,false);
  assert.equal(r.gear,6);
  assert.ok(r.speed*3.6>=298.5);
  assert.ok(elapsed>=25&&elapsed<=30,`${handling}, realistic=${realistic}: ${elapsed}s`);
 }
});
