import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';

test('stock GSX reaches indicated 299 km/h in 25â€“30 seconds on level asphalt',()=>{
 for(const handling of ['arcade','simcade'] as const)for(const realistic of [false,true])for(const hz of [30,60,120]){
  const r=new Ride();r.spec=vehicles.find(v=>v.id==='gsx750')!;
  r.setHandlingMode(handling);
  r.contact=()=>{r.pitch=0};r.sampleContact=()=> 'asfalto';
  let elapsed=0,time100=0;
  while(elapsed<35&&r.speed*3.6<298.5&&!r.fallen){
   // Keep the straight-line benchmark away from map obstacles and terrain changes.
   r.x=-310;r.z=0;
   r.step(1/hz,1,0,0,[],false,1,true,realistic);
   elapsed+=1/hz;
   if(!time100&&r.speed*3.6>=100)time100=elapsed;
  }
  assert.equal(r.fallen,false);
  assert.equal(r.gear,6);
  assert.ok(r.speed*3.6>=298.5);
  const baseline=handling==='arcade'?(realistic?26.5:27.783):(realistic?26.967:28.133);
  const mode=`${handling}, realistic=${realistic}, ${hz} Hz`;
  assert.ok(time100>=3.3&&time100<=3.7,`${mode}: 0–100 ${time100}s`);
  assert.ok(Math.abs(elapsed-baseline)<.4,`${mode}: 0–299 ${elapsed}s (before ${baseline}s)`);
 }
});
