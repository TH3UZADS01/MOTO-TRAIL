import {test} from 'node:test';
import {repairComponent,resaleAssessment,sellVehicle,bikePrices,changeBox,prices} from '../src/career';
import {canBuyExpeditionBike,hasExpeditionJacket,harleyTrip,jacketTrip} from '../src/expedition-rewards';
import {validateProgress} from '../src/save-schema';
import assert from 'node:assert/strict';
import * as T from 'three';
import {prioritizeJob,recordJobFall,acceptJob,cancelJob,arrive,buyVehicle,carriedKg,equipment,factory,offer,weightLimit,type Career} from '../src/career';
import {buyLocalUsed,restorationQuote,usedParts,installPart,buyUsed,renewMarket,usedPrice,startTrip,pauseTrip,visitStop,trips,destination} from '../src/adventures';
import {Ride} from '../src/riding';
import {getVehicle,vehicles} from '../src/vehicles';
import {RoadEvents} from '../src/road-events';
import {guardrailSide,hasGuardrail} from '../src/road-shoulder';
import {corridor} from '../src/work-zone.mjs';
import {adventure} from '../src/adventure-tuning';
import {deepWater,nearestRoute,road} from '../src/terrain';
import {horizons,tracks} from '../src/map-layout';
import {RoomTraffic} from '../server/traffic.mjs';

const fresh=():Career=>({money:3000,owned:['pop','sahara'],garage:{},pet:true,job:null,cooldowns:[]});
const saved=(s:Career):Career=>JSON.parse(JSON.stringify(s));

test('Harley stays in legacy garages and purchases require the Travessia in either market',()=>{
 const s=fresh();
 s.money=90000;
 const now=1000,listing={id:'cached',vehicle:'harley' as const,price:23000,km:5000,motor:90,freios:90,pneus:90,color:'#242932'};
 s.market={until:2000,list:[listing],pricing:3};
 assert.throws(()=>buyVehicle(s,'harley'),/Travessia do Horizonte/);
 assert.throws(()=>buyUsed(s,listing.id,now),/Travessia do Horizonte/);
 assert.equal(s.money,90000);
 const legacy=validateProgress({career:{...s,owned:[...s.owned,'harley'],garage:{harley:{...factory(),km:500}}}});
 assert.ok(canBuyExpeditionBike(legacy.career,'harley'));
 assert.equal(legacy.career.garage.harley?.km,500);
 const trip=trips.find(t=>t.id===harleyTrip)!;
 startTrip(s,trip.id);
 trip.stops.forEach((p,i)=>visitStop(s,trip.id,i,p));
 const used=saved(s),before=s.money;
 buyUsed(used,listing.id,now);
 buyVehicle(s,'harley');
 assert.equal(s.money,before-bikePrices.harley);
 assert.equal(used.money,before-listing.price);
 assert.ok(s.owned.includes('harley')&&used.owned.includes('harley'));
});

test('Passeio da vila grants a single leather jacket selection and the save retains no personal image',()=>{
 const s=fresh(),trip=trips.find(t=>t.id===jacketTrip)!;
 assert.equal(validateProgress({career:s,settings:{parts:{top:'couro'}}}).settings?.parts?.top,'original');
 startTrip(s,trip.id);
 trip.stops.forEach((p,i)=>visitStop(s,trip.id,i,p));
 assert.ok(hasExpeditionJacket(s));
 assert.throws(()=>startTrip(s,trip.id),/indisponível/);
 trip.stops.forEach((p,i)=>visitStop(s,trip.id,i,p));
 assert.deepEqual(s.completedTrips,[trip.id]);
 assert.equal(s.money,3000+trip.pay);
 const restored=validateProgress({career:s,settings:{parts:{top:'couro'},jacketPrint:'data:image/jpeg;base64,private'}});
 assert.equal(restored.settings?.parts?.top,'couro');
 assert.ok(!JSON.stringify(restored).includes('data:image'));
});

test('stored boxes retain paint and ownership without granting extra capacity',()=>{
 const s=fresh(),[a,b]=trips[1].stops;
 s.money=prices.box;
 changeBox(s,'pop','buy');
 const gear=equipment(s,'pop');
 gear.boxColor='#ff0000';
 changeBox(s,'pop','remove');
 assert.equal(weightLimit(gear,'pop'),2);
 assert.throws(()=>changeBox(s,'sahara','restore'));
 changeBox(s,'pop','restore');
 assert.equal(s.money,0);
 assert.equal(gear.boxColor,'#ff0000');
 assert.equal(weightLimit(gear,'pop'),12);
 acceptJob(s,offer('Caixa',a,b,8,'pop'),'solo');
 assert.throws(()=>changeBox(s,'pop','remove'),/carga/);
 assert.equal(gear.box,true);
 assert.equal(carriedKg(s.job,'pop'),8);
});

test('8 + 4 kg fills a box, with independent deliveries, GPS, cancellation and fall history',()=>{
 const s=fresh(),[a,b,c]=trips[1].stops;
 equipment(s,'pop').box=true;
 const large=offer('Caixa',a,b,8,'pop'),medium=offer('Peças',a,c,2,'pop'),small=offer('Envelope',a,b,1,'pop');
 assert.deepEqual([small.kg,medium.kg,large.kg],[2,4,8]);
 acceptJob(s,large,'solo');
 acceptJob(s,medium,'solo');
 assert.equal(carriedKg(s.job,'pop'),12);
 assert.throws(()=>acceptJob(s,small,'solo'));
 recordJobFall(s);
 assert.ok(arrive(s,medium.id,c,'solo'));
 const balance=s.money;
 assert.equal(arrive(s,medium.id,c,'solo'),'');
 assert.equal(s.money,balance);
 assert.equal(carriedKg(s.job,'pop'),8);
 assert.equal(s.job!.falls,1);
 assert.throws(()=>acceptJob(s,{...small,profession:'food'},'solo'));
 assert.throws(()=>acceptJob(s,small,'other'));
 acceptJob(s,small,'solo');
 prioritizeJob(s,small.id);
 assert.equal(s.job!.id,small.id);
 cancelJob(s,small.id);
 assert.equal(s.job!.id,large.id);
 assert.ok(arrive(s,large.id,b,'solo'));
 assert.equal(s.job,null);
 assert.equal(s.completedFreights,2);
});

test('pickup, completion and cancellation handle a single load within a session',()=>{
 const s=fresh(),a=trips[0].stops[0],b=trips[0].stops[1];
 acceptJob(s,offer('Peças',a,b,2,'pop',true),'solo');delete s.job!.kg;
 assert.equal(carriedKg(s.job,'pop'),0);arrive(s,s.job!.id,b,'solo');
 assert.equal(carriedKg(saved(s).job,'pop'),2);assert.equal(carriedKg(s.job,'sahara'),0);
 arrive(s,s.job!.id,a,'solo');assert.equal(carriedKg(s.job,'pop'),0);
 const box=offer('Caixa',a,b,8,'pop');assert.throws(()=>acceptJob(s,box,'solo'));
 equipment(s,'pop').box=true;acceptJob(s,box,'solo');assert.equal(carriedKg(s.job,'pop'),8);assert.throws(()=>acceptJob(s,box,'solo'));
 cancelJob(s,box.id);assert.equal(carriedKg(s.job,'pop'),0);
 assert.equal(weightLimit(factory()),2);assert.equal(weightLimit({...factory(),box:true}),12);
});

function physics(id:'pop'|'sahara',kg:number,slope:number,gas:number,brake:number,part?:'short'|'long'|'improved'|'trail'|'road'){
 const r=new Ride(),s=fresh();r.spec=getVehicle(id);r.cargoLoad=kg;
 if(part)installPart(s,id,part==='improved'?'brakes':part==='short'||part==='long'?'gearing':'suspension',part);
 r.equipment=equipment(s,id);r.x=-310;r.z=0;r.heading=0;r.speed=4;r.contact=()=>{r.pitch=slope};
 r.step(1/60,gas,brake,.5,[],false,0,false);
 return r;
}
test('cargo affects acceleration, climbing, braking and steering without changing redline',()=>{
 for(const slope of [0,.12]){
  const delta=(id:'pop'|'sahara')=>physics(id,0,slope,1,0).speed-physics(id,12,slope,1,0).speed;
  assert.ok(delta('pop')>0);assert.ok(delta('sahara')>0);
  const brake=physics('pop',0,slope,0,1),loaded=physics('pop',12,slope,0,1);
  assert.ok(loaded.speed>brake.speed);assert.ok(loaded.steer<brake.steer);assert.equal(loaded.topSpeed,brake.topSpeed);
 }
 const relative=(id:'sahara'|'pop')=>(physics(id,0,0,1,0).speed-physics(id,12,0,1,0).speed)/(physics(id,0,0,1,0).speed-4);
 assert.ok(relative('pop')>relative('sahara'));
});
test('workshop changes final ratio, keeps motor curve, changes suspension response and braking',()=>{
 const stock=physics('pop',0,0,1,0),short=physics('pop',0,0,1,0,'short'),long=physics('pop',0,0,1,0,'long');
 assert.ok(short.speed>stock.speed&&long.speed<stock.speed);assert.ok(short.topSpeed<stock.topSpeed&&long.topSpeed>stock.topSpeed);
 assert.ok(short.engine.wheelRpmFromSpeed(10,short.spec)>long.engine.wheelRpmFromSpeed(10,long.spec));
 assert.equal(long.engine.torqueAtRpm(6000,long.spec),stock.engine.torqueAtRpm(6000,stock.spec));
 assert.ok(physics('pop',0,0,0,1,'improved').speed<physics('pop',0,0,0,1).speed);
 assert.ok(physics('pop',0,0,1,0,'road').steer>physics('pop',0,0,1,0,'trail').steer);
 const s=fresh();installPart(s,'pop','gearing','short');const balance=s.money;
 installPart(s,'pop','gearing','original');installPart(s,'pop','gearing','short');assert.equal(s.money,balance);
 assert.equal(equipment(saved(s),'pop').prep!.gearing,'short');assert.equal(equipment(s,'sahara').prep,undefined);
 assert.throws(()=>installPart(s,'pop','gearing','trail'));assert.equal(s.money,balance);
});
test('used projects preserve damage, pay only after restoration and match the estimated margin',()=>{
 for(const draw of [0,.21,.45,.68,.999]){
  const s=fresh();s.money=100000;
  renewMarket(s,100,()=>draw);
  const lot=s.market!;
  assert.equal(lot.list.length,5);
  assert.equal(new Set(lot.list.map(l=>l.vehicle)).size,5);
  assert.equal(new Set(lot.list.map(l=>l.km)).size,5);
  for(const l of lot.list){
   const q=restorationQuote(l);
   assert.ok(q.asIs<l.price);
   assert.ok(Math.min(l.motor,l.freios,l.pneus)<=42);
   const copy=saved(s);
   buyLocalUsed(copy,l.id,101);
   const restored=saved(copy);
   assert.deepEqual(restored.garage[l.vehicle]?.maintenance,q.maintenance);
   assert.equal(resaleAssessment(restored,l.vehicle).value,q.asIs);
   for(const part of usedParts)repairComponent(restored,l.vehicle,part);
   assert.equal(Math.round((s.money-restored.money)*100),Math.round(q.total*100));
   assert.equal(sellVehicle(restored,l.vehicle,'pop').value,q.resale);
   assert.equal(Math.round((restored.money-s.money)*100),Math.round(q.profit*100));
   assert.throws(()=>buyLocalUsed(restored,l.id,102),/indisponível/);
   assert.throws(()=>buyLocalUsed(s,l.id,lot.until),/indisponível/);
  }
  assert.ok(restorationQuote(lot.list[0]).profit>0);
 }
});

test('used listings expire on schedule, survive reload and transfer exact condition for one payment',()=>{
 const s=fresh();renewMarket(s,100);const m=s.market!,l=m.list[0];renewMarket(s,120);
 assert.equal(s.market,m);assert.ok(!m.list.some(l=>l.vehicle==='pop'));
 const old=l.price+1000;s.money=0;assert.throws(()=>buyUsed(s,l.id,101));s.money=old;
 buyUsed(s,l.id,101);const restored=saved(s),g=equipment(restored,l.vehicle);
 assert.equal(g.km,l.km);assert.equal(g.color,l.color);
 for(const k of ['motor','freios','pneus'] as const)assert.equal(g[k],l[k]);
 assert.ok(restored.owned.includes(l.vehicle));assert.equal(restored.money,old-l.price);
 assert.throws(()=>buyUsed(restored,l.id,101));assert.throws(()=>buyVehicle(restored,l.vehicle));
 assert.ok(!restored.market!.list.some(item=>item.id===l.id));
 renewMarket(restored,m.until);assert.ok(restored.market!.until>m.until);
 assert.ok(usedPrice(l.vehicle,2000,90)>usedPrice(l.vehicle,45000,48));
});
test('itineraries use reachable map sites, advance in order, resume and pay once',()=>{
 for(const t of trips){
  let s=fresh();startTrip(s,t.id);assert.throws(()=>startTrip(s,t.id));
  assert.equal(visitStop(s,t.id,1,t.stops[1]),'');assert.equal(visitStop(s,t.id,0,t.stops[1]),'');
  for(const [i,p] of t.stops.entries()){
   assert.ok(!deepWater(p.x,p.z)&&nearestRoute(p.x,p.z).distance<200,p.name);
   pauseTrip(s,t.id,true);assert.equal(destination(s),undefined);assert.equal(visitStop(s,t.id,i,p),'');
   s=saved(s);pauseTrip(s,t.id,false);assert.deepEqual(destination(s),p);assert.ok(visitStop(s,t.id,i,p));
   assert.equal(visitStop(s,t.id,i,p),'');
  }
  assert.equal(s.money,3000+t.pay);assert.throws(()=>startTrip(saved(s),t.id));
 }
});
test('events are bounded and pooled, avoid the rider and objective, collide and expire',()=>{
 const scene=new T.Scene(),events=new RoadEvents(scene);let count=0;
 let clock=0,lastSpawn=0;
 for(let i=0;i<1200;i++){
  const p=road[(i*12)%road.length],previous=new Set(events.active);
  clock+=15;events.update(15,p,0,[],[]);
  assert.ok(events.active.length<=adventure.events.max);
  for(const e of events.active)if(!previous.has(e)){
   count++;assert.ok(clock-lastSpawn>=adventure.events.interval);lastSpawn=clock;assert.ok(e.group.position.distanceTo(p)>=150);
   const n=nearestRoute(e.group.position.x,e.group.position.z);
   assert.equal(n.track.id,'main');assert.ok(n.distance<.01);
   if(e.kind==='animals')assert.equal(e.hits.length,3);
   else if(e.kind==='accident')assert.ok(e.hits.every(h=>(h.x-e.notice.x)*Math.cos(e.notice.angle)-(h.z-e.notice.z)*Math.sin(e.notice.angle)>h.r));
   else for(let x=-n.track.width/2;x<=n.track.width/2;x+=.1){
    const dx=Math.cos(e.group.rotation.y)*x,dz=-Math.sin(e.group.rotation.y)*x;
    const row=e.kind==='log'||e.kind==='tree'?0:1.8;
    assert.ok(e.hits.some(h=>Math.hypot(h.x-e.group.position.x-dx-row*Math.sin(e.group.rotation.y),h.z-e.group.position.z-dz-row*Math.cos(e.group.rotation.y))<=h.r));
   }
   if(e.hits.length){
    const r=new Ride(),o=e.hits[0];r.x=o.x;r.z=o.z-o.r-.36;r.heading=0;r.speed=5;r.eventObstacles=events.hits;
    r.step(1/60,0,0,0,[]);assert.equal(r.speed,0);
   }
  }
 }
 assert.ok(count>3);
 const p=road[0],expired=[...events.active];events.update(1000,p,0,[],[p]);
 for(const e of expired)assert.ok(!events.active.includes(e));
 events.clear();
 const notice={kind:'log' as const,x:p.x+10,z:p.z,angle:0,region:'test'};
 events.sync([notice],p,notice);assert.equal(events.hits.length,0);
 events.sync([notice],p);const group=events.active[0].group;
 for(let cycle=0;cycle<500;cycle++){
  events.sync([],p);assert.equal(events.hits.length,0);
  events.sync([notice],p);assert.equal(events.active[0].group,group);assert.equal(scene.children.length,1);
 }
 events.dispose();
 assert.equal(scene.children.length,0);assert.equal(events.hits.length,0);
});

test('storm aftermath, emergency scene and solo wildlife crossing',()=>{
 const random=Math.random;
 const events=new RoadEvents(new T.Scene());
 try{
  for(const [roll,kind] of [[.5,'tree'],[.5,'accident'],[.9,'animals']] as const){
   Math.random=()=>roll;
   events.clear();
   for(let i=10;i<road.length-10&&!events.active.length;i+=40){
    const p=road[i],q=road[i+1],heading=Math.atan2(q.x-p.x,q.z-p.z);
    if(kind==='tree')events.update(1,p,heading,[],[],[],undefined,undefined,.9);
    events.update(301,p,heading,[],[]);
   }
   const event=events.active[0];
   assert.equal(event.kind,kind);
   if(kind==='accident')assert.equal(event.group.children.filter(c=>c.name==='beacon').length,2);
   if(kind==='animals'){
    const start={...events.hits[0]};
    events.update(.1,event.notice,0,[],[]);
    events.update(4,event.notice,0,[],[]);
    assert.ok(Math.hypot(start.x-events.hits[0].x,start.z-events.hits[0].z)>4);
    events.update(9,event.notice,0,[],[]);
    assert.equal(events.hits.length,0);
   }
  }
 }finally{events.dispose();Math.random=random}
});

test('a late arrival sees the same animals and collision positions',()=>{
 const a=new RoadEvents(new T.Scene()),b=new RoadEvents(new T.Scene()),p=road[0];
 const n={kind:'animals' as const,x:p.x+40,z:p.z,angle:.35,region:'animals',width:8};
 a.sync([n],p,undefined,1000);
 const crossing={...n,crossingAt:2000};
 a.sync([crossing],p,undefined,2000);
 a.update(.1,p,0,[],[],[],undefined,undefined,0,6000);
 b.sync([crossing],p,undefined,6000);
 assert.deepEqual(a.hits,b.hits);
 assert.equal(a.active[0].group.children[0].position.x,0);
 a.dispose();b.dispose();
});

test('closures cover the old and expanded routes, use each road width and avoid nearby traffic',()=>{
 assert.equal(adventure.events.closureChance,.2*1.25);
 const random=Math.random;
 Math.random=()=>.24;
 const events=new RoadEvents(new T.Scene());
 const traffic=new RoomTraffic(0);
 try{
  for(const track of [tracks[0],...horizons.roads,horizons.bypass]){
   let placed=false;
   for(let i=12;i<track.points.length-12&&!placed;i+=11){
    const p=track.points[i],q=track.points[i+1];
    const heading=Math.atan2(q.x-p.x,q.z-p.z);
    events.clear();
    events.update(1801,p,heading,[],[],[],undefined,()=>true);
    assert.equal(events.closures.length,0);
    events.update(1801,p,heading,[],[]);
    if(!events.closures.length)continue;
    const [notice]=events.closures;
    assert.equal(notice.width,track.width);
    assert.equal(nearestRoute(notice.x,notice.z).track.id,track.id);
    // No streamed colliders were supplied: the survey must still keep the
    // bypass on the free shoulder across the entire coned section.
    if(hasGuardrail(track)){
     const index=track.points.findIndex(p=>p.x===notice.x&&p.z===notice.z);
     assert.ok(index>=0);
     const a=track.points[index],b=track.points[index+1];
     const side=Math.sign(Math.cos(notice.angle-Math.atan2(b.x-a.x,b.z-a.z)));
     for(let j=index-index%2-4;j<=index+4;j+=2){
      if(Math.hypot(track.points[j].x-a.x,track.points[j].z-a.z)<=25)
       assert.notEqual(side,guardrailSide(track,j));
     }
    }
    traffic.setClosure(notice);
    assert.equal(traffic.closureStops.length,2,track.id+' directions');
    assert.ok(!deepWater(notice.x,notice.z));
    assert.ok(Math.hypot(p.x-notice.x,p.z-notice.z)>=adventure.events.minDistance);
    placed=true;
   }
   assert.ok(placed,track.id);
  }
  Math.random=()=>.25;
  const p=horizons.roads[0].points[200];
  events.clear();events.update(1801,p,0,[],[]);
  assert.equal(events.active.length,0);
 }finally{events.dispose();Math.random=random}
});

test('roadworks switch shoulders for an obstacle and skip a site blocked on both sides',()=>{
 const random=Math.random;
 Math.random=()=>.24;
 const events=new RoadEvents(new T.Scene());
 const track=horizons.roads[0];
 try{
  for(let i=50;i<track.points.length-90;i+=30){
   const p=track.points[i],q=track.points[i+1],heading=Math.atan2(q.x-p.x,q.z-p.z);
   const place=(hits:{x:number;z:number;r:number}[])=>{
    events.clear();events.update(1801,p,heading,hits,[]);
    return events.closures[0];
   };
   const first=place([]);
   if(!first)continue;
   const obstacle=(side:number)=>{
    const c=Math.cos(first.angle),s=Math.sin(first.angle),x=side*corridor(track.width,11);
    return {x:first.x+c*x+s*11,z:first.z-s*x+c*11,r:.5};
   };
   const other=place([obstacle(1)]);
   if(!other||other.x!==first.x||other.z!==first.z)continue;
   assert.ok(Math.cos(first.angle-other.angle)<-.999);
   const next=place([obstacle(1),obstacle(-1)]);
   assert.ok(!next||next.x!==first.x||next.z!==first.z);
   return;
  }
  assert.fail('No two-sided work site found');
 }finally{events.dispose();Math.random=random}
});

test('Comando adds 20% wheel torque on every bike and survives refitting and reload',()=>{
 for(const {id} of vehicles){
  const s=fresh();s.owned=[id];
  installPart(s,id,'gearing','original'); // Existing workshop save without an engine slot.
  delete equipment(s,id).prep!.engine;
  const run=(state:Career)=>{
   const ride=new Ride();ride.spec=getVehicle(id);ride.equipment=equipment(state,id);
   // Use partial throttle to measure torque below the rear tyre traction limit.
   ride.speed=3;ride.step(1/60,.3,0,0,[],false,0,false);return ride;
  };
  const stock=run(s);
  installPart(s,id,'engine','cam');const paid=s.money;
  const tuned=run(saved(s));
  assert.ok(stock.wheelieDebug.wheelTorque>0);
  // After one tick the two speeds differ, and launch torque varies with speed.
  const torque=(r:Ride)=>r.engine.wheelTorque(r.spec,3,.3);
  assert.ok(Math.abs(torque(tuned)/torque(stock)-1.20)<1e-9);
  assert.ok(tuned.speed>stock.speed);
  assert.equal(tuned.topSpeed,stock.topSpeed);
  installPart(s,id,'engine','original');installPart(s,id,'engine','cam');
  assert.equal(s.money,paid);installPart(s,id,'engine','original');
 }
});
