import {Group,Light,Mesh} from 'three';
import {CourierView} from '../src/courier-view';
import {courierModel} from '../src/courier-model';
import {context} from './canvas-stub';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assign,available,delegate,dismiss,level,needsSettlement,remainingMs,resumeTrips,openCarrier,outstanding,payBill,quote,settle,total,unlocked} from '../src/carrier';
import {factory,sellVehicle,type Career,type Job} from '../src/career';
import {validateCareer} from '../src/save-schema';
import {dayMs} from '../src/world-clock';
import {maintenanceFor} from '../src/maintenance';
import {CourierRoutes,deliveryRoute,advanceCourier} from '../src/courier-route';
import {wallIndex,angleDelta} from '../src/courier-lane';
import {blocked} from '../src/obstacle';
import {villages} from '../src/map-layout';
import {freightPath,freightDistance} from '../src/navigation';
import {crossing,validDelivery,validCourier} from '../src/couriers.mjs';

test('prepared Pop drops both factory mirrors when the courier uses a custom pair or none',()=>{
 function vertices(mirrors?:'none'|'r1200gs'){
  const model=courierModel({bike:'pop',name:'Entrega',vest:'#2244cc',mirrors},true);
  try{
   const body=model.root.children[0] as Mesh;
   const pos=body.geometry.attributes.position,points=new Set<string>();
   for(const i of body.geometry.index!.array){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>1.1&&Math.abs(x)>.18)points.add([x,y,z].join(','));
   }
   return points;
  }finally{model.dispose()}
 }
 const bare=vertices('none'),stock=vertices(),custom=vertices('r1200gs');
 for(const side of [-1,1]){
  const onSide=(point:string)=>Number(point.split(',')[0])*side>0&&!bare.has(point);
  const original=[...stock].filter(onSide);
  assert.ok(original.length>5);
  assert.ok([...custom].filter(onSide).length>5);
  assert.ok(original.every(point=>!custom.has(point)));
 }
});

function start():Career{
 return {owned:['pop','biz','cg150'],garage:{pop:factory(),biz:factory(),cg150:factory()},money:0,completedFreights:30,pet:false,cooldowns:[],job:null};
}
function company(i=0){
 const s=start();
 openCarrier(s,'Rápido Vale','#ab3456');assign(s,i,'biz','pop');
 return s;
}
function freight():Job{
 return {id:crypto.randomUUID(),vehicle:'pop',name:'Caixa',pay:301,load:1,referenceKm:2,from:{name:'A',x:0,z:0},to:{name:'B',x:0,z:2000},pickup:false,returning:false};
}
function done(s:Career){
 s.finance!.time=s.carrier!.crew[0].trip!.due;
 assert.ok(needsSettlement(s));settle(s);
}
test('paused and closed deliveries finish once without moving the calendar',t=>{
 const now=Date.now();
 t.mock.timers.enable({apis:['Date'],now});
 const s=company(),start=s.finance!.time;
 assign(s,1,'cg150','pop');
 delegate(s,0,freight(),.5);
 delegate(s,1,freight(),0);
 const [a,b]=s.carrier!.crew.map(w=>w.trip!);
 const duration=a.due-start;
 assert.equal(b.realDue,now+b.due-start);
 assert.equal(remainingMs(a,start+10000,now+10000),duration-10000);
 t.mock.timers.tick(duration-1);
 assert.equal(needsSettlement(s),false);
 t.mock.timers.tick(1);
 assert.ok(needsSettlement(s));settle(s);
 assert.equal(s.carrier!.crew[0].trip,undefined);
 assert.ok(s.carrier!.crew[1].trip);
 const saved=JSON.stringify(s);
 t.mock.timers.tick(dayMs);
 const loaded={...s,...validateCareer(JSON.parse(saved))};
 settle(loaded);settle(loaded);
 assert.equal(loaded.finance!.time,start);
 assert.deepEqual(loaded.carrier!.xp,[1,1,0,0,0]);
 assert.equal(loaded.money,195.65+180.6);
 assert.equal(loaded.garage.cg150!.km,2);
 assert.equal(needsSettlement(loaded),false);
});
test('legacy dispatch keeps remaining time across reloads',()=>{
 const s=company();
 delegate(s,0,freight(),.5,2);
 const trip=s.carrier!.crew[0].trip!;
 s.finance!.time=trip.due-5000;
 const now=Date.now();
 resumeTrips(s,now-6000);
 resumeTrips(s,now);
 assert.equal(trip.realDue,now-1000);
 assert.ok(needsSettlement(s));
});
test('carrier unlock, guarded storage, swap, two employees and dismissal',()=>{
 const s=start();
 assert.ok(!unlocked({...s,completedFreights:29}));
 assert.ok(!unlocked({...s,owned:['pop','biz']}));
 assert.ok(unlocked(s));openCarrier(s,'Vale','#001122');
 assert.throws(()=>assign(s,0,'pop','pop'));
 assign(s,0,'biz','pop');
 assert.throws(()=>sellVehicle(s,'biz','pop'));
 assert.deepEqual(available(s,'pop'),['cg150']);
 assign(s,0,'cg150','pop','biz');assign(s,4,'biz','pop');
 assert.throws(()=>assign(s,3,'biz','pop'));
 dismiss(s,0);assert.deepEqual(available(s,'pop'),['cg150']);
 assert.ok(!validateCareer({...s,carrier:{...s.carrier,used:[999]}}).carrier);
});
test('five levels, cents, saved jobs and single receipt after reload',()=>{
 let last=Infinity;
 for(let i=0;i<5;i++){
  let s=company(i);
  const j=freight(),q=quote(s.carrier!,i,j);
  assert.equal(q.percent,35+5*i);assert.ok(q.seconds<last);last=q.seconds;
  delegate(s,i,j,.5);assert.throws(()=>delegate(s,i,j));assert.throws(()=>dismiss(s,i));
  s={...validateCareer(JSON.parse(JSON.stringify(s))),job:null,cooldowns:[]};
  settle(s);assert.equal(s.money,0);done(s);
  const after=validateCareer(s);
  settle(s);assert.deepEqual(validateCareer(s),after);
  assert.equal(s.money,(30100-301*(35+5*i))/100);
  assert.equal(s.carrier!.xp[i],1);
  const m=s.garage.biz!.maintenance!;
  assert.equal(m.oilKm,2*(1-.1*i));
  assert.ok(Math.abs(m.batteryHealth-(100-m.oilKm/500))<1e-8);
  assert.ok(Math.abs(s.tanks!.biz!-(5.1-m.oilKm*3/50))<1e-8);
  assert.ok(Math.abs(s.garage.biz!.pneus-(100-m.oilKm*.22))<1e-8);
 }
});
test('29 km dispatch uses the quoted road time and keeps the old cloud deadline on reload',()=>{
 for(const [i,seconds] of [1358,1323,1288,1253,1218].entries()){
  const s=company(i),j={...freight(),referenceKm:29};
  assert.equal(quote(s.carrier!,i,j).seconds,seconds);
  delegate(s,i,j,.5);
  const due=s.finance!.time+seconds*1000;
  assert.equal(s.carrier!.crew[0].trip!.due,due);
  s.finance!.time=due-1;settle(s);assert.equal(s.money,0);
  done(s);assert.ok(s.money>0);
 }
 const s=company(1),j={...freight(),referenceKm:29};
 delegate(s,1,j,.5,1);
 assert.equal(validateCareer(s).carrier!.crew[0].trip!.due,s.finance!.time+4886000);
});
test('daily cap survives rehiring, new day resets and XP promotes',()=>{
 const s=company();
 for(let day=0;day<3;day++){
  s.finance!.time=day*dayMs;
  for(let n=0;n<3;n++){delegate(s,0,freight(),.5);done(s)}
  dismiss(s,0);assign(s,0,'biz','pop');
  assert.throws(()=>delegate(s,0,freight()));
 }
 assert.equal(level(s.carrier!,0),2);
 assert.equal(s.carrier!.book.fees[0],9*10535);
});
test('promotions keep the original commission on quotes and completed trips',()=>{
 for(let who=0;who<5;who++){
  const s=company(who),c=s.carrier!,job=freight(),initial=quote(c,who,job);
  c.xp[who]=32;
  const promoted=quote(c,who,job);
  assert.equal(promoted.lv,5);
  if(who<4)assert.ok(promoted.seconds<initial.seconds);
  assert.equal(promoted.percent,35+5*who);
  delegate(s,who,job,.5);done(s);
  assert.equal(c.book.fees[who],initial.fee);
  assert.equal(s.money,initial.net/100);
 }
});
test('itemized bill survives dismissal, stops dispatch and settles once manually or automatically',()=>{
 for(const auto of [true,false]){
  const s=company(),c=s.carrier!;
  s.tanks={biz:0};c.auto=auto;
  s.garage.biz!.maintenance={...maintenanceFor('biz'),oilKm:9999,plugWear:75,batteryHealth:30,batteryCharge:30,leak:true};
  delegate(s,0,freight(),.5);done(s);
  assert.deepEqual(c.book.expenses.map(e=>e.item),['Gasolina','Junta','Óleo','Vela','Bateria']);
  const amount=total(c.book);
  assert.ok(amount>0);dismiss(s,0);assign(s,2,'cg150','pop');
  s.finance!.time=31*dayMs;settle(s);
  assert.equal(outstanding(c),amount);assert.equal(total(c.book),0);
  assert.throws(()=>delegate(s,2,freight()));assert.throws(()=>payBill(s));
  s.finance!.bank=amount+1;
  if(!auto)payBill(s);
  settle(s);settle(s);assert.equal(s.finance!.bank,1);
  delegate(s,2,freight());assert.equal(s.owned.length,3);
 }
});
test('courier accelerates, brakes before a corner, turns continuously and stops at the bay',()=>{
 const path=deliveryRoute({x:0,z:0,y:0},{points:[{x:0,z:60,y:0},{x:60,z:60,y:0}],metres:120});
 const run={path,metres:0,speed:0};
 let previous=path.at(0),approach=0,bend=Infinity,exit=0;
 for(let i=0;i<1800;i++){
  const speed=run.speed;
  advanceCourier(run,1/60,[]);
  const p=path.sample(run.metres);
  assert.ok(run.speed-speed<=3.11/60);
  assert.ok(Math.abs(angleDelta(previous.heading,p.heading))<.05);
  if(p.z<45)approach=Math.max(approach,run.speed);
  if(p.z>55&&p.x<5)bend=Math.min(bend,run.speed);
  if(p.x>15)exit=Math.max(exit,run.speed);
  previous=p;
 }
 assert.ok(approach>7&&bend<5&&exit>7);
 assert.ok(path.length-run.metres<.3);
 assert.equal(run.speed,0);
});
test('courier detours around a fixed wall without clipping and respects deck height',()=>{
 const from={x:0,z:0,y:0},road={points:[{x:0,z:100,y:0}],metres:100};
 const wall={x:-1.5,z:50,r:4,halfX:1,halfZ:3,angle:.25};
 const path=deliveryRoute(from,road,0,wallIndex([wall]));
 for(let m=0;m<path.length;m+=.1){
  const p=path.sample(m);
  assert.equal(blocked(wall,p.x,p.z,.65),false);
 }
 const overhead=deliveryRoute(from,road,0,wallIndex([{...wall,floor:5}]));
 assert.ok(Math.abs(overhead.at(.5).x+1.47)<.01);
 const closed=deliveryRoute(from,road,0,wallIndex([{...wall,halfX:25,r:26}]));
 const run={path:closed,metres:0,speed:0};
 for(let i=0;i<600;i++)advanceCourier(run,1/30,[]);
 assert.ok(closed.sample(run.metres).z<47);
 assert.equal(run.speed,0);
});
test('courier yields to a stopped car and resumes when clear, ignoring another level',()=>{
 const path=deliveryRoute({x:0,z:0,y:0},{points:[{x:0,z:150,y:0}],metres:150});
 const run={path,metres:0,speed:0};
 const car={x:-1.47,z:50,halfX:.875,halfZ:2,r:2.2,moving:{vx:0,vz:0,floor:0,roof:1.2}};
 for(let i=0;i<600;i++)advanceCourier(run,1/30,[car]);
 assert.equal(run.speed,0);
 const stop=path.sample(run.metres);
 assert.ok(stop.z>42&&stop.z<47);
 car.moving.floor=5;car.moving.roof=6.2;
 for(let i=0;i<120;i++)advanceCourier(run,1/30,[car]);
 assert.ok(run.speed>6&&path.sample(run.metres).z>55);
});
test('real freight routes limit steering rate and lateral acceleration without traffic',()=>{
 const from=villages[0];
 for(const to of villages.slice(1,5)){
  const road=freightPath(from,to)!,seconds=Math.ceil(road.metres*.0468);
  const path=deliveryRoute(from,road,seconds),run={path,metres:0,speed:0};
  let prev=path.at(0);
  for(let i=0;i<seconds*30;i++){
   const speed=run.speed;
   advanceCourier(run,1/30,[]);
   const next=path.sample(run.metres),rate=Math.abs(angleDelta(prev.heading,next.heading))*30;
   assert.ok(rate<1.35&&rate*speed<4.2,to.name);
   prev=next;
  }
  assert.ok(path.length-run.metres<1,to.name);
 }
});
test('dispatch follows road distance from origin to destination, including on reload',()=>{
 const path=deliveryRoute({x:0,z:0},{points:[{x:0,z:10},{x:90,z:10}],metres:100});
 assert.equal(path.at(0).z,0);
 // Half the travelled distance now includes the rounded bend and lane offset.
 assert.ok(Math.abs(path.at(.5).x-40)<1);
 assert.equal(path.at(1).x,90);
 assert.equal(path.at(1).z,10);
 const s=company(),from=villages[0],to=villages[1],start=s.finance!.time;
 const routes=new CourierRoutes(bike=>({bike}));
 routes.update(s.carrier,start);assert.equal(routes.poses.length,0);
 delegate(s,0,{...freight(),from,to,referenceKm:freightDistance(from,to)/1000},.5);
 const trip=s.carrier!.crew[0].trip!;
 const departure=trip.realDue!-(trip.due-start);
 routes.update(s.carrier,start,departure);
 const p=routes.poses[0];
 assert.ok(Math.hypot(p.x-from.x,p.z-from.z)<.01);
 const mid=(start+trip.due)/2;
 routes.update(s.carrier,mid);
 assert.equal(routes.poses[0],p);
 const reload=new CourierRoutes(bike=>({bike}));
 reload.update(validateCareer(JSON.parse(JSON.stringify(s))).carrier,start,departure+(mid-start));
 assert.deepEqual(reload.poses,routes.poses);
 routes.update(s.carrier,trip.due-1);
 assert.ok(Math.hypot(p.x-to.x,p.z-to.z)<.05);
 routes.update(s.carrier,trip.due);assert.equal(routes.poses.length,0);
 trip.id=crypto.randomUUID();routes.update(s.carrier,mid);assert.equal(routes.poses.length,0);
 done(s);assert.ok(s.money>0);
});
test('only valid delivery poses cross the wire and honk once per pass',()=>{
 const rider={bike:'biz' as const,name:'Vale',vest:'#ffee11',kit:{guards:'on' as const}};
 assert.ok(validCourier(rider,id=>id==='biz'));assert.ok(!validCourier({...rider,vest:'bad'},()=>true));
 const p={rider,id:'r1:abc',x:10,y:0,z:14,heading:0,speed:22};
 assert.ok(validDelivery(p,()=>true));
 assert.ok(!validDelivery({...p,x:Infinity},()=>true));assert.ok(!validDelivery(rider,()=>true));
 const state={near:false};
 assert.deepEqual([25,8,3,7,24,8].map(d=>crossing(state,d,10)),[false,true,false,false,false,true]);
});
test('loaned bikes stay detached until dispatch and never change scene light counts',async()=>{
 const texts:string[]=[];
 const ctx={...context,fillText:(value:string)=>texts.push(value)};
 const prior=globalThis.document;
 Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>ctx})}});
 try{
  let honks=0;
  const group=new Group(),eye={x:0,z:0},view=new CourierView(group,()=>honks++,()=>eye);
  const rider={bike:'biz',name:'Rota Vale',vest:'#ff4422',color:'#ff0099',kit:{guards:'on'}} as const;
  const poses=[{rider,id:'r1:abc',x:0,y:0,z:0,heading:0,speed:9}];
  const compiled:Group[]=[];
  await view.prepareLoans([rider],async root=>compiled.push(root));
  assert.equal(group.children.length,0);
  view.prepare(poses);
  const model=group.children[0];
  assert.equal(model,compiled[0]);
  for(const x of [30,8,3,28,1000,60]){
   eye.x=x;
   view.receive([],x);
   view.render(poses,undefined,0,.016,0,eye);
   assert.equal(group.children[0],model);
   assert.equal(model.visible,x<300);
   group.traverseVisible(o=>assert.ok(!(o instanceof Light)));
  }
  assert.equal(honks,1);assert.equal(texts.filter(t=>t===rider.name).length,1);
  view.render([],undefined,0,.016,0,eye);assert.equal(group.children.length,0);
  view.prepare([{...poses[0],id:'r1:next'}]);
  assert.equal(group.children[0],model);
  const replacement=[{...poses[0],id:'r1:replacement'}];
  view.prepare(replacement);
  view.render(replacement,undefined,0,.016,1,eye);
  assert.equal(group.children[0],model);
  view.clear();
  assert.equal(group.children.length,0);
 }finally{Object.assign(globalThis,{document:prior})}
});

test('two simultaneous dispatches reuse both prepared bikes within the mesh budget',async()=>{
 const prior=globalThis.document;
 Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context}),createElementNS:()=>new EventTarget()}});
 try{
  const scene=new Group(),eye={x:0,z:0};
  const view=new CourierView(scene,()=>{},()=>eye);
  const riders=(['biz','r15'] as const).map(bike=>({bike,name:'Vale',vest:'#665544'}));
  const compiled:Group[]=[];
  await view.prepareLoans(riders,async root=>compiled.push(root));
  assert.equal(scene.children.length,0);
  for(let n=0;n<3;n++){
   const poses=riders.map((rider,i)=>({id:'run'+n+i,rider:{...rider},x:i*3,y:0,z:0,heading:0,speed:8}));
   view.prepare(poses);
   view.render(poses,undefined,0,.016,1,eye);
   assert.equal(scene.children.length,2);
   scene.children.forEach((bike,i)=>{
    assert.equal(bike,compiled[i]);
    let meshes=0,triangles=0;
    bike.traverseVisible(o=>{
     assert.ok(!(o instanceof Light));
     if(o instanceof Mesh){
      meshes++;
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
     }
    });
    assert.equal(meshes,5);
    assert.ok(triangles>500&&triangles<30000,String(triangles));
   });
   view.render([],undefined,0,.016,0,eye);
   assert.equal(scene.children.length,0);
  }
  view.clear();
 }finally{Object.assign(globalThis,{document:prior})}
});
