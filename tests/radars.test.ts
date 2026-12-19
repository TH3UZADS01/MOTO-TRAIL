import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeRadars,activeRadar,crosses,approaching,isDriver,speedLimit} from '../src/radars';
import {penalty,price,payFine,dueDay,type Ticket} from '../src/fines';
import {validateCareer} from '../src/save-schema';
import {initial} from '../src/finance';
import {dayMs} from '../src/world-clock';
import {routes} from '../src/terrain';
import type {Career} from '../src/career';

test('radars cover both directions, only on the road, without counting teleports',()=>{
 const radars=placeRadars();
 assert.deepEqual(new Set(radars.map(r=>r.limit)),new Set([40,60,80,100]));
 assert.ok(radars.some(r=>r.mobile)&&radars.some(r=>!r.mobile));
 for(const r of radars){
  assert.equal(activeRadar(r,0)!==activeRadar(r,1),r.mobile);
  const at=(d:number,w=0)=>({x:r.x+r.dx*d+r.dz*w,y:r.y,z:r.z+r.dz*d-r.dx*w});
  for(const direction of [-1,1]){
   const a=at(-direction,1),b=at(direction,1);
   assert.ok(crosses(r,a,b),r.name);
   assert.ok(!crosses(r,b,at(direction*2)));
   assert.ok(!crosses(r,at(-direction,9),at(direction,9)));
   assert.ok(!crosses(r,at(-direction*15),b));
   const heading=Math.atan2(direction*r.dx,direction*r.dz);
   assert.ok(approaching(r,a,heading)&&!approaching(r,b,heading));
  }
 }
 for(const t of routes)if(t.privateAccess||t.roadClass==='trilha')assert.equal(speedLimit(t),undefined);
 assert.ok(isDriver(true,false,false,'pop'));
 assert.ok(!isDriver(true,true,false,'pop'));
 assert.ok(!isDriver(false,false,false,'pop'));
 assert.ok(!isDriver(true,false,true,'pop'));
 assert.ok(!isDriver(true,false,false,'caloi'));
});
test('5 km/h tolerance before 20% and 50% thresholds',()=>{
 for(const limit of [40,60,80,100]){
  const fine=(speed:number)=>penalty({limit,speed:speed+5});
  assert.equal(fine(limit),undefined);
  assert.deepEqual(fine(limit*1.2),{amount:10000,points:3});
  assert.equal(fine(limit*1.2+1)?.amount,20000);
  assert.deepEqual(fine(limit*1.5),{amount:20000,points:5});
  assert.deepEqual(fine(limit*1.5+1),{amount:45000,points:7});
 }
});
test('tickets survive saves, discount expires on due date, no overdraft or duplicate payment',()=>{
 const s=validateCareer({owned:['pop']}) as Career;
 const t:Ticket={time:dayMs*3,limit:60,speed:86,bike:'pop',mobile:true,road:'Estrada'};
 s.finance={...initial(s),time:t.time,tickets:[t]};
 assert.deepEqual(validateCareer(s).finance?.tickets,[t]);
 assert.equal(dueDay(t),17);
 assert.equal(price(t,16),16000);
 assert.equal(price(t,17),20000);
 assert.throws(()=>payFine(s,t.time,16000));
 s.finance.bank=25000;s.finance.time=17*dayMs;
 assert.throws(()=>payFine(s,t.time,16000));
 payFine(s,t.time,20000);
 assert.throws(()=>payFine(s,t.time,20000));
 assert.equal(s.finance.bank,5000);
 assert.equal(validateCareer(s).finance?.tickets?.[0].paid,20000);
});
