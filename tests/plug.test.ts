import {test} from 'node:test';
import assert from 'node:assert/strict';
import {factory,type Career} from '../src/career';
import {maintenanceFor} from '../src/maintenance';
import {diagnosePlug,plugLife,plugStatus,plugSymptoms,wearPlug,PlugUsage,usedPlug,plugPulse} from '../src/plug';
import {Powertrain} from '../src/powertrain';
import {crankSeconds,plugStart} from '../src/starter';
import {Ride} from '../src/riding';
import {accumulateWear,type WearDelta} from '../src/mechanical-wear';
import {plugPrice,plugQuote} from '../src/plug-services';
import {validateCareer} from '../src/save-schema';
import {vehicles} from '../src/vehicles';

const career=():Career=>({owned:['pop','biz'],money:300,garage:{pop:{...factory(),km:502},biz:factory()},job:null,cooldowns:[],pet:false});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
test('starter duration, combined cap, canceled attempts and third try for all models',()=>{
 close(plugStart(100,29,0).seconds,.5);
 close(plugStart(100,30,0).seconds,.7);
 close(plugStart(100,100,0).seconds,2);
 close(plugStart(100,69,0).chance,0);
 close(plugStart(100,70,0).chance,.05);
 close(plugStart(100,100,0).chance,.30);
 close(plugStart(1,100,0).chance,.55);
 assert.ok(plugStart(10,100,2).chance>0);
 for(const vehicle of vehicles){
  const e=new Powertrain();e.stop();
  const hold=(held:boolean,time=crankSeconds(100)+1.5,fuel=1)=>e.starter(time,held,vehicle,100,fuel,true,()=>0,100);
  hold(true,.1);hold(false);
  for(let i=0;i<2;i++){hold(true);assert.equal(e.running,false);hold(false)}
  hold(true,2,0);assert.equal(e.running,false);hold(false);
  hold(true);assert.equal(e.running,true);hold(false);
  hold(true);hold(false);hold(true);assert.equal(e.running,false);
 }
});
test('cold cycle is counted once, warm restart and long trips are excluded',()=>{
 const u=new PlugUsage();
 u.start(0);u.travel(1999,true);assert.ok(u.hot(1));assert.ok(u.stop(2));assert.ok(!u.stop(3));
 u.start(300001);assert.ok(!u.stop(300002));
 u.start(600002);u.travel(2000,false);assert.ok(!u.hot(600003));assert.ok(!u.stop(600004));
 u.start(900004);assert.ok(u.stop(900005));
});
test('actual parked idle changes RPM, accumulates only running time, and misses extend to high rpm at 85%',()=>{
 const r=new Ride(),delta:WearDelta={km:0,fork:0,motor:0,freios:0,pneus:0};
 r.equipment.maintenance={...maintenanceFor(r.spec.id),plugWear:60};
 r.engine.ignition='running';
 r.parkedIdle(.05);
 assert.notEqual(r.engine.rpm,r.spec.idleRpm);
 assert.ok(r.engine.running);
 accumulateWear(delta,r,0,'asfalto',0,1);
 r.engine.stop();accumulateWear(delta,r,0,'asfalto',0,1);
 assert.equal(delta.idleSeconds,1);
 assert.equal(plugPulse(50,.8,true),1);
 assert.equal(plugPulse(84,.8,false),0);
 assert.equal(plugPulse(85,.8,false),1);
});
test('inspection matches stable listings with 55/25/20 split and worse of two for Caloi',()=>{
 for(const [group,expected] of [[.54,15],[.55,45],[.79,45],[.8,75]]){
  const draws=[group,.5];
  assert.equal(usedPlug('pop','',()=>draws.shift()!),expected);
 }
 const draws=[.9,.5,.1,.2];
 assert.equal(usedPlug('caloi','',()=>draws.shift()!),75);
 assert.equal(usedPlug('biz','sale'),usedPlug('biz','sale'));
});
test('model life, stationary idle and short cold rides',()=>{
 for(const {id} of vehicles){
  const m=maintenanceFor(id);
  wearPlug(id,m,plugLife[id]/10,60,1);
  close(m.plugWear,11.5);
  wearPlug(id,m,plugLife[id],0,0);
  assert.equal(m.plugWear,100);
 }
});
test('only the distance beyond empty 2T or 160% age is accelerated',()=>{
 const m=maintenanceFor('caloi');m.oilLevel=.5;
 wearPlug('caloi',m,2,0,0);close(m.plugWear,4*100/250);
 m.oilLevel=0;wearPlug('caloi',m,1,0,0);close(m.plugWear,7*100/250);
 const p=maintenanceFor('pop');p.oilKm=399;
 wearPlug('pop',p,2,0,0);close(p.plugWear,.5);
 p.oilKm=402;wearPlug('pop',p,1,0,0);close(p.plugWear,.8);
});
test('thresholds, diagnosis and maximum sustained loss',()=>{
 for(const [key,n] of [['slow',30],['irregular',50],['pops',70],['hesitation',85]] as const){
  assert.equal(plugSymptoms(n-.01)[key],false);
  assert.equal(plugSymptoms(n)[key],true);
 }
 assert.equal(plugSymptoms(85).power,1);
 close(plugSymptoms(100).power,.88);
 assert.equal(plugStatus(70),'Troca recomendada');
 assert.equal(diagnosePlug(0).color,'Marrom');
 assert.equal(diagnosePlug(60).color,'Preta');
 assert.equal(diagnosePlug(20,true).color,'Branca');
});
test('legacy bikes, diminishing cleaning, compatible stock and replacement persist independently',()=>{
 const s=career();
 Object.assign(s,validateCareer(s));
 assert.equal(maintenanceFor('pop',s.garage.pop).plugWear,0);
 const m=maintenanceFor('pop');s.garage.pop!.maintenance=m;
 m.oilKm=305;m.batteryCharge=82;m.plugWear=100;
 for(const left of [40,24,19.2,17.28,15.552]){
  plugQuote(s,'pop','plug_clean').apply(s);close(m.plugWear,left);
 }
 assert.equal(s.money,300);
 const buy=plugQuote(s,'pop','maintenance_buy');
 buy.apply(s);assert.throws(()=>buy.apply(s));
 Object.assign(s,validateCareer(s));
 assert.equal(s.partsStock?.pop?.plug,1);
 assert.equal(s.garage.pop?.maintenance?.plugCleanings,5);
 assert.throws(()=>plugQuote(s,'biz','plug_replace').apply(s));
 const replace=plugQuote(s,'pop','plug_replace');
 replace.apply(s);assert.throws(()=>replace.apply(s));
 const saved=validateCareer(s),p=saved.garage.pop!.maintenance!;
 assert.equal(saved.money,275);assert.equal(saved.partsStock,undefined);
 assert.equal(saved.garage.biz?.maintenance,undefined);
 assert.equal(p.plugWear,0);assert.equal(p.plugCleanings,0);
 assert.equal(p.oilKm,305);assert.equal(p.batteryCharge,82);
 assert.equal(p.history.length,6);assert.equal(p.history.at(-1)?.kind,'plugReplace');
 assert.equal(p.history[0].kind,'plugClean');assert.equal(p.history[0].km,502);
});
test('prices capped by model, insufficient funds and stale workshop tickets',()=>{
 for(const {id} of vehicles){
  assert.ok(plugPrice(id,true)<=180);assert.ok(plugPrice(id,false)<=75);
 }
 assert.equal(plugPrice('pop',true),60);assert.equal(plugPrice('pop',false),25);
 assert.equal(plugPrice('africaTwin',true),180);
 const s=career();s.garage.pop!.maintenance={...maintenanceFor('pop'),plugWear:90};s.money=2;
 const a=plugQuote(s,'pop','plug_replace',true),b=plugQuote(s,'pop','plug_replace',true);
 const before=structuredClone(s);
 assert.throws(()=>a.apply(s));assert.throws(()=>plugQuote(s,'pop','maintenance_buy').apply(s));
 assert.deepEqual(s,before);
 s.money=100;a.apply(s);assert.throws(()=>b.apply(s));assert.equal(s.money,40);
});
