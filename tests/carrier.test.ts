import {Group} from 'three';
import {CourierView} from '../src/courier-view';
import {context} from './canvas-stub';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assign,available,delegate,dismiss,level,needsSettlement,openCarrier,outstanding,payBill,quote,settle,total,unlocked} from '../src/carrier';
import {factory,sellVehicle,type Career,type Job} from '../src/career';
import {validateCareer} from '../src/save-schema';
import {dayMs} from '../src/world-clock';
import {maintenanceFor} from '../src/maintenance';
import {crossing,dressTraffic,validCourier} from '../src/couriers.mjs';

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
test('traffic selects a non-patrol car, keeps the kit and honks once per pass',()=>{
 const rider={bike:'biz' as const,name:'Vale',vest:'#ffee11',kit:{guards:'on' as const}};
 assert.ok(validCourier(rider,id=>id==='biz'));assert.ok(!validCourier({...rider,vest:'bad'},()=>true));
 const p:{cars:number[][];couriers?:unknown}={cars:[[1,0,0,0,0],[2,3,1,0,2],[3,0,3,0,0]]};
 dressTraffic(p,[{id:'solo',state:{x:0,z:0},couriers:[rider]}],new Map());
 assert.deepEqual(p.couriers,[{id:3,rider}]);
 const state={near:false};
 assert.deepEqual([25,8,3,7,24,8].map(d=>crossing(state,d,10)),[false,true,false,false,false,true]);
});
test('courier renders the loaned bike, reuses it and removes it on release',()=>{
 const texts:string[]=[];
 const ctx={...context,fillText:(value:string)=>texts.push(value)};
 const prior=globalThis.document;
 Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>ctx})}});
 try{
  const group=new Group(),view=new CourierView();
  const rider={bike:'biz',name:'Rota Vale',vest:'#ff4422',color:'#ff0099',kit:{guards:'on'}};
  let honks=0;
  for(const x of [30,8,3,28]){
   view.receive([{id:5,rider}]);
   assert.ok(view.show(5,group,9,.016,0,false,()=>({x,z:0}),()=>honks++));
   assert.equal(group.children.length,1);
  }
  assert.equal(honks,1);assert.equal(texts.filter(t=>t===rider.name).length,1);
  view.receive([]);assert.equal(group.children.length,0);
 }finally{Object.assign(globalThis,{document:prior})}
});
