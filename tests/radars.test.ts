import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enforcementSites,placeRadars,activeRadar,crosses,crossing,radarCapture,approaching,isDriver,speedLimit} from '../src/radars';
import {inSaoBento} from '../src/alem-da-rodovia';
import {readFileSync} from 'node:fs';
import {penalty,price,payFine,dueDay,type Ticket} from '../src/fines';
import {validateCareer} from '../src/save-schema';
import {initial} from '../src/finance';
import {dayMs} from '../src/world-clock';
import {ground,routes} from '../src/terrain';
import {RoomTraffic} from '../server/traffic.mjs';

test('both Vila do Ipê approaches have continuous tyre contact at the streaming seam',()=>{
 for(const z of [-367,486])for(const x of [-1110,-1210]){
  assert.ok(Math.abs(ground(x-.001,z)-ground(x+.001,z))<.001);
 }
});

test('São Bento has no cameras and traffic uses the same half-density network as the map',()=>{
 const sites=enforcementSites(),radars=placeRadars(sites);
 assert.ok(sites.some(inSaoBento));
 assert.ok(!radars.some(r=>inSaoBento(r)||r.track.id.startsWith('bento-')));
 assert.equal(radars.length,Math.ceil(sites.filter(r=>!inSaoBento(r)).length/2));
 const traffic=JSON.parse(readFileSync('server/traffic-lanes.json','utf8'));
 assert.deepEqual(traffic.radars,radars.map(({x,z,limit,track})=>({x,z,limit,road:track.id})));
});
test('every radar covers NPCs in both directions, with braking before the camera',()=>{
 const sim=new RoomTraffic(0),{lane,sections,path}=sim.route;
 const cameras=placeRadars();
 for(const r of cameras){
  for(const dir of [-1,1]){
   let gap=12,index=-1;
   for(const s of sections)if(s.road===r.track.id&&s.dir===dir){
    for(let i=s.start;i<=s.end;i++){
     const d=Math.hypot(lane[i][0]-r.x,lane[i][2]-r.z);
     if(d<gap){index=i;gap=d}
    }
   }
   assert.ok(index>=0,r.name);
   assert.ok(path.cameraLimits[index]*3.6<=r.limit+.01,r.name);
   if(r.track.id!=='main')continue;
   let segment=index;
   while(segment>0&&path.starts[index]-path.starts[segment]<470)segment--;
   const [x,y,z]=lane[segment],b=lane[segment+1];
   const car={id:1,segment,offset:0,x,y,z,heading:Math.atan2(b[0]-x,b[2]-z),speed:36,
    preference:1,type:0,pitch:0,acceleration:1.22,braking:2.45,headway:1.4,seen:1000,state:'CRUISING'};
   sim.cars=[car];sim.last=1000;
   for(let i=0;i<1500&&car.segment<index;i++)sim.step([car],sim.last+100,undefined,[]);
   assert.ok(car.segment>=index,r.name);
   assert.ok(car.speed*3.6<=r.limit+.1,r.name);
  }
 }
});
import type {Career} from '../src/career';

test('radars cover both directions, only on the road, without counting teleports',()=>{
 const radars=placeRadars();
 assert.deepEqual(new Set(radars.map(r=>r.limit)),new Set([80,100,120])); 
 assert.ok(radars.some(r=>r.mobile)&&radars.some(r=>!r.mobile));
 for(const r of radars){
  assert.equal(activeRadar(r,0)!==activeRadar(r,1),r.mobile);
  const at=(d:number,w=0)=>({x:r.x+r.dx*d+r.dz*w,y:r.y,z:r.z+r.dz*d-r.dx*w});
  for(const direction of [-1,1]){
   const a=at(-direction,1),b=at(direction,1);
   const heading=Math.atan2(direction*r.dx,direction*r.dz);
   assert.ok(crosses(r,a,b),r.name);
   assert.equal(radarCapture(r,a,b,'pop'),'road');
   for(const bike of ['crf450r','yz450f','ktm450'] as const){
    assert.ok(isDriver(true,false,false,bike));
    assert.equal(approaching(r,a,heading,bike),false);
    assert.equal(radarCapture(r,a,b,bike),undefined);
    const offset=direction*(r.track.width/2+2);
    assert.equal(radarCapture(r,at(-direction,offset),at(direction,offset),bike),undefined);
   }
   assert.ok(!crosses(r,b,at(direction*2)));
   assert.ok(!crosses(r,at(-direction,9),at(direction,9)));
   for(const side of [-1,1]){
    const outside=side*(r.track.width/2+2);
    assert.equal(radarCapture(r,at(-direction,outside),at(direction,outside),'pop'),'outside');
    assert.equal(crossing(r,at(-direction,side*30),at(direction,side*30)),undefined);
   }
   assert.ok(!crosses(r,at(-direction*15),b));
   assert.ok(approaching(r,a,heading,'pop')&&!approaching(r,b,heading,'pop'));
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
