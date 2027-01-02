import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyBattery,batteryRate,batteryText,hasPedal,usedBattery} from '../src/battery';
import {batteryPrice,batteryQuote} from '../src/battery-services';
import {bumpSpeed,electricStart,crankCost} from '../src/starter';
import {Powertrain} from '../src/powertrain';
import {factory,type Career} from '../src/career';
import {validateCareer} from '../src/save-schema';
import {maintenanceFor} from '../src/maintenance';
import {vehicles,getVehicle,type VehicleId} from '../src/vehicles';
import {towOffer,quoteTow} from '../src/towing';
import {OnFoot} from '../src/on-foot';
import {Ride} from '../src/riding';

const battery=(batteryCharge=100,batteryHealth=100)=>({batteryCharge,batteryHealth});
function state(id:VehicleId='biz'):Career{
 return {money:0,owned:[id],garage:{[id]:{...factory(),maintenance:{...maintenanceFor(id),batteryCharge:0}}},
  pet:false,job:null,cooldowns:[]};
}
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
test('per-minute rates and distance aging cap charge at health',()=>{
 const b=battery(60);
 for(const [running,moving,on,high,change] of [
  [false,false,false,false,0],[false,false,true,false,-2],[false,false,true,true,-3.5],
  [true,true,true,true,2.5],[true,false,true,false,.5]] as const){
  const before=b.batteryCharge;
  for(let i=0;i<3600;i++)applyBattery(b,batteryRate(running,moving,on,high)/3600);
  near(b.batteryCharge-before,change);
 }
 applyBattery(b,100,500);assert.deepEqual(b,battery(99,99));
 applyBattery(b,100,50000);assert.deepEqual(b,battery(25,25));
});
test('deep discharge charges the health penalty only on crossing below ten',()=>{
 const b=battery(11);
 applyBattery(b,-1);assert.equal(b.batteryHealth,100);
 applyBattery(b,-.1);applyBattery(b,-100);applyBattery(b,-1);
 assert.deepEqual(b,battery(0,98));
 applyBattery(b,11);applyBattery(b,-2);assert.deepEqual(b,battery(9,96));
 assert.match(batteryText(battery(50,59)),/Substituição/);
 assert.doesNotMatch(batteryText(battery(50,60)),/Substituição/);
});
test('exact electric thresholds, slow cranking and progressive risk',()=>{
 assert.equal(electricStart(60,100).delay,1);
 assert.ok(electricStart(59,100).delay>1);
 assert.equal(electricStart(35,100).dim,false);
 assert.equal(electricStart(34,100).dim,true);
 assert.equal(electricStart(15,100).delay,1.6);
 assert.equal(electricStart(14,100).delay,2.5);
 assert.equal(electricStart(5,100).relay,false);
 assert.equal(electricStart(4.99,100).relay,true);
 assert.equal(electricStart(35,100).risk,0);
 near(electricStart(20,100).risk,.1);near(electricStart(5,100).risk,.2);
 assert.ok(electricStart(39,39).delay>=1.6);
 assert.equal(crankCost(.5),2);assert.equal(crankCost(30),5);
});
test('only the four kick starters work without charge and consume no battery',()=>{
 for(const spec of vehicles){
  const e=new Powertrain();e.stop();
  const pedal=['pop','cg150','caloi','urban'].includes(spec.id);
  assert.equal(hasPedal(spec.id),pedal);
  const result=e.starter(3,true,spec,100,1,true,()=>.9,0,battery(0));
  assert.equal(e.running,pedal);assert.equal(e.takeDraw(),0);
  if(!pedal)assert.equal(result,'Bateria descarregada');
  e.stop();e.cancelStarter(false);
  e.starter(1,true,spec,100,1,true,()=>.9,0,battery(),true);
  near(e.takeDraw(),pedal?0:2);
 }
});
test('electric draw scales with crank time, release and failure, combined risk never exceeds 55%',()=>{
 const spec=getVehicle('r15'),e=new Powertrain();e.stop();
 e.starter(.25,true,spec,100,1,true,()=>.99,0,battery());
 near(e.takeDraw(),1);e.cancelStarter(false);
 e.starter(.5,true,spec,100,1,true,()=>0,0,battery(10));
 assert.ok(!e.running&&e.dimPanel);assert.equal(e.starterRate,.4);
 const initial=e.takeDraw();
 e.starter(1,true,spec,100,1,true,()=>0,0,battery(10));
 assert.ok(!e.running);near(initial+e.takeDraw(),crankCost(1.25));e.cancelStarter(false);
 e.starter(30,true,spec,1,1,true,()=>.55,100,battery(5));
 assert.ok(e.running);near(e.takeDraw(),5);
});
test('bump starts require forward speed, second gear, fuel, motor and a manual clutch',()=>{
 for(const spec of vehicles){
  const e=new Powertrain();e.stop();
  const threshold=['urban','cg150','r15'].includes(spec.id)?4:['twister','sahara','yz450f','crf450r','ktm450'].includes(spec.id)?5:
   ['xt660r','saveiro','tiger660','tiger800','africaTwin','r1200gs','harley','gsx750','xj6'].includes(spec.id)?6:Infinity;
  assert.equal(bumpSpeed(spec.id),threshold);
  assert.equal(e.bumpStart(spec,4,100,1,0),false);
  e.gear=2;
  assert.equal(e.bumpStart(spec,4,0,1,0),false);
  assert.equal(e.bumpStart(spec,4,100,0,0),false);
  assert.equal(e.bumpStart(spec,-4,100,1,0),false);
  const speed=Number.isFinite(threshold)?threshold/3.6:4;
  assert.equal(e.bumpStart(spec,speed-.001,100,1,0),false);
  assert.equal(e.bumpStart(spec,speed,100,1,0),Number.isFinite(threshold));
  assert.equal(e.takeDraw(),0);
 }
});
test('automatic transmission selects second gear for a push start on eligible bikes',()=>{
 for(const spec of vehicles){
  const engine=new Powertrain();
  assert.equal(engine.prepareBumpStart(spec,true),false,'a running engine keeps its gear');
  assert.equal(engine.gear,1);
  engine.stop();
  assert.equal(engine.prepareBumpStart(spec,false),false,'manual mode requires the player to shift');
  assert.equal(engine.gear,1);
  const eligible=Number.isFinite(bumpSpeed(spec.id));
  assert.equal(engine.prepareBumpStart(spec,true),eligible,spec.id);
  assert.equal(engine.gear,eligible?2:1,spec.id);
  if(eligible){
   const minimum=bumpSpeed(spec.id)/3.6;
   assert.equal(engine.bumpStart(spec,minimum-.01,100,1,0),false);
   assert.equal(engine.bumpStart(spec,minimum,100,1,0),true);
  }
 }
});
test('pushing with clutch reaches large-bike threshold on level ground, grade and cargo matter',()=>{
 function speed(grade:number,boost=true,load=0,assisted=false){
  const r=new Ride((_x,z)=>z*grade),f=new OnFoot();
  r.spec=getVehicle('africaTwin');r.engine.stop();r.heading=0;r.gear=2;r.cargoLoad=load;r.contact();
  f.mode='PUSHING';f.clock=1;
  for(let i=0;i<120;i++)f.step(1/60,r,1,0,[],0,false,boost,assisted);
  return r.speed*3.6;
 }
 assert.ok(speed(0)>6);assert.ok(speed(0,false)<5);
 assert.ok(speed(-.05)>speed(0));assert.ok(speed(.05, true,20)<speed(.05));
 assert.ok(Math.abs(speed(0,true,0,true)-9.5)<.01);
 assert.ok(speed(.05,true,20,true)<speed(0,true,0,true));
});
test('emergency tow requires immobilization, no affordable fare and no working alternative',()=>{
 const origin={x:10,z:30},rescue={speed:0,ignition:'off',fuel:1,failedBump:false};
 const s=state();
 const offer=towOffer(s,'biz',origin,rescue);
 assert.equal(offer.price,0);assert.equal(offer.station,quoteTow(origin,false).station);
 assert.ok(!towOffer(s,'biz',origin).emergency);
 for(const edit of [{speed:2},{ignition:'starting'},{ignition:'running'}])
  assert.ok(!towOffer(s,'biz',origin,{...rescue,...edit}).emergency);
 assert.ok(!towOffer(state('pop'),'pop',origin,rescue).emergency);
 assert.ok(!towOffer(state('r15'),'r15',origin,rescue).emergency);
 assert.ok(towOffer(state('r15'),'r15',origin,{...rescue,failedBump:true}).emergency);
 s.money=offer.km*6+100;assert.ok(!towOffer(s,'biz',origin,rescue).emergency);
 s.money=0;s.garage.biz!.maintenance!.batteryCharge=5;assert.ok(!towOffer(s,'biz',origin,rescue).emergency);
});
test('old garages, service prices, healthy ceiling, transaction guards and model-specific stock',()=>{
 const s=state();s.owned.push('pop');s.garage.pop=factory();
 assert.equal(maintenanceFor('pop',validateCareer(s).garage.pop).batteryCharge,100);
 assert.equal(batteryPrice('pop',false),180);assert.equal(batteryPrice('pop',true),220);
 assert.equal(batteryPrice('r1200gs',false),540);assert.equal(batteryPrice('r1200gs',true),660);
 const m=s.garage.biz!.maintenance!;m.batteryHealth=48;
 const charge=batteryQuote(s,'biz','battery_charge');
 charge.apply(s);assert.equal(m.batteryCharge,48);assert.equal(m.batteryHealth,48);
 assert.throws(()=>charge.apply(s));assert.throws(()=>batteryQuote(s,'biz','battery_replace',true).apply(s));
 s.money=300;
 const buy=batteryQuote(s,'biz','maintenance_buy');buy.apply(s);assert.throws(()=>buy.apply(s));
 assert.equal(s.money,120);assert.equal(s.partsStock?.biz?.battery,1);
 const replace=batteryQuote(s,'biz','battery_replace');replace.apply(s);assert.throws(()=>replace.apply(s));
 const saved=validateCareer(s);
 assert.equal(saved.partsStock,undefined);assert.equal(saved.garage.pop?.maintenance,undefined);
 assert.equal(m.batteryCharge,100);assert.equal(m.batteryHealth,100);
 assert.deepEqual(saved.garage.biz?.maintenance?.history.map(h=>h.kind),['batteryCharge','batteryReplace']);
});
test('used listings keep inspected charge within health in the three groups',()=>{
 for(const [p,h,c] of [[.59,90,80],[.6,75,35],[.85,47.5,47.5]]){
  const values=[p,.5,.5];
  assert.deepEqual(usedBattery('',()=>values.shift()!),battery(c,h));
 }
});
