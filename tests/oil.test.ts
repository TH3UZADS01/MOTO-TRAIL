import {test} from 'node:test';
import assert from 'node:assert/strict';
import {factory,type Career} from '../src/career';
import {maintenanceFor,oilTypes} from '../src/maintenance';
import {consumeOil,describeOil,oilEffects,oilInterval,oilMotorWear,usedOil} from '../src/oil';
import {oilPrices,oilQuote} from '../src/oil-services';
import {oilLamp} from '../src/oil-visuals';
import {vehicles} from '../src/vehicles';
import {validateCareer} from '../src/save-schema';
import {buyLocalUsed} from '../src/adventures';
import {usedPlug} from '../src/plug';
import {usedBattery} from '../src/battery';
import {accumulateWear,type WearDelta} from '../src/mechanical-wear';
import {Ride} from '../src/riding';
import {LocalProgressStore} from '../src/save-store';

const career=():Career=>({money:2000,owned:['pop','caloi'],garage:{pop:{...factory(),km:345},caloi:factory()},pet:false,job:null,cooldowns:[]});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('distance, grade, high RPM and motor conservation scale consumption',()=>{
 for(const type of oilTypes){
  const m=maintenanceFor('pop');m.oilType=type;
  const km=oilInterval('pop',type);
  consumeOil('pop',m,km,0,50);
  assert.equal(m.oilKm,km);close(m.oilLevel,70);
  consumeOil('pop',m,km/2,km/2,49);
  close(m.oilLevel,25);
 }
 assert.deepEqual(oilTypes.map(t=>oilInterval('pop',t)),[175,250,350]);
});
test('only running distance above 78% of redline counts as high RPM',()=>{
 const r=new Ride(),w:WearDelta={km:0,pneus:0,motor:0,freios:0,fork:0};
 r.engine.ignition='running';
 for(const rate of [.77,.78,.79]){
  r.engine.rpm=r.spec.redlineRpm*rate;
  accumulateWear(w,r,100,'asfalto',1,1);
 }
 close(w.km,.3);close(w.highKm!, .1);
});
test('local store keeps kits and bottles separate and rejects stale purchases after reload',()=>{
 const map=new Map<string,string>();
 const store=new LocalProgressStore({getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,v)}});
 store.update(data=>{data.career.money=500});
 const read=()=>({...store.read().data.career,job:null,cooldowns:[]});
 const buy={kind:'maintenance_buy',type:'mineral',kit:true} as const;
 const stale=oilQuote(read(),'pop',buy);
 function save(q:ReturnType<typeof oilQuote>){
  store.update(data=>{
   const draft={...data.career,job:null,cooldowns:[]};
   q.apply(draft);data.career=draft;
  });
 }
 save(oilQuote(read(),'pop',buy));
 assert.throws(()=>save(stale));
 save(oilQuote(read(),'pop',{...buy,kit:false}));
 assert.deepEqual(read().partsStock?.pop,{mineral:1,'kit-mineral':1});
 save(oilQuote(read(),'pop',{kind:'oil_change',workshop:false,type:'mineral'}));
 assert.deepEqual(read().partsStock?.pop,{mineral:1});
 assert.equal(read().money,428);
 assert.equal(read().garage.pop?.maintenance?.history[0].oilType,'mineral');
});
test('leak probability scales by distance, survives oil change and stops after gasket',()=>{
 const s=career(),m=maintenanceFor('pop');s.garage.pop!.maintenance=m;
 consumeOil('pop',m,1,0,35,()=>0);assert.equal(m.leak,false);
 consumeOil('pop',m,1,0,17.5,()=>.002);assert.equal(m.leak,false);
 consumeOil('pop',m,2,0,17.5,()=>.002);assert.equal(m.leak,true);
 close(m.oilLevel,100-4*.18-.3);
 oilQuote(s,'pop',{kind:'oil_change',type:'sintetico',workshop:true}).apply(s);
 assert.equal(m.leak,true);assert.equal(m.oilKm,0);assert.equal(m.oilLevel,100);
 oilQuote(s,'pop',{kind:'leak_repair'}).apply(s);
 assert.equal(m.leak,false);assert.equal(s.money,2000-130-157.5);
 assert.equal(validateCareer(s).garage.pop?.maintenance?.history.at(-1)?.kind,'leakRepair');
});
test('top-up preserves oil age and grade, a home change consumes only one kit',()=>{
 const s=career(),m=maintenanceFor('pop');s.garage.pop!.maintenance=m;
 m.oilKm=320;m.oilLevel=12;m.batteryCharge=33;m.plugWear=18;
 const buy=oilQuote(s,'pop',{kind:'maintenance_buy',kit:false,type:m.oilType});
 buy.apply(s);assert.throws(()=>buy.apply(s));assert.equal(s.money,1964);
 const fill=oilQuote(s,'pop',{kind:'oil_topup',workshop:false,type:m.oilType});
 fill.apply(s);assert.throws(()=>fill.apply(s));
 assert.equal(m.oilKm,320);assert.equal(m.oilLevel,100);assert.equal(m.oilType,'semissintetico');
 const op={kind:'oil_change',type:'mineral',workshop:false} as const;
 assert.throws(()=>oilQuote(s,'pop',op).apply(s));
 oilQuote(s,'pop',{kind:'maintenance_buy',kit:true,type:'mineral'}).apply(s);
 const change=oilQuote(s,'pop',op);change.apply(s);assert.throws(()=>change.apply(s));
 assert.equal(m.oilKm,0);assert.equal(m.oilType,'mineral');assert.equal(m.plugWear,18);assert.equal(m.batteryCharge,33);
 assert.equal(s.money,1919);
 const saved=validateCareer(s);
 assert.equal(saved.partsStock,undefined);
 assert.deepEqual(saved.garage.pop?.maintenance?.history.map(h=>[h.kind,h.oilType,h.km]),[['oilTopUp','semissintetico',345],['oilChange','mineral',345]]);
 assert.equal(saved.garage.caloi?.maintenance,undefined);
});
test('age thresholds, power floor and motor wear cap',()=>{
 const m=maintenanceFor('pop');
 for(const [km,advice] of [[199,'Em dia.'],[200,'Troca próxima.'],[250,'Troca vencida.']] as const){
  m.oilKm=km;assert.equal(describeOil('pop',m).advice,advice);
 }
 for(const km of [250,325,400,450,500,900]){
  m.oilKm=km;
  const e=oilEffects('pop',m);
  close(e.extraWear,km<=400?0:km===450?.125:.25);
  if(km<=325)assert.equal(e.power,1);
  else if(km>=500)close(e.power,.92);
  else assert.ok(e.power>.92&&e.power<1);
 }
 assert.ok(oilMotorWear(1,.9,.25)>0);
 assert.equal(oilMotorWear(1,1,.25),0);
 m.oilLevel=35;assert.equal(oilEffects('pop',m).low,false);
 m.oilLevel=15;
 const e=oilEffects('pop',m);
 assert.ok(e.low&&!e.limp);assert.ok(oilLamp(e,.2,0,.1));assert.ok(oilLamp(e,0,.1,.1));assert.ok(!oilLamp(e,0,0,.1));
 m.oilLevel=14.99;assert.equal(oilEffects('pop',m).power,.75);assert.ok(oilLamp(oilEffects('pop',m),0,0,0));
});
test('Caloi consumes only 2T, empty increases smoke, no gasket or oil change',()=>{
 const s=career(),m=maintenanceFor('caloi');s.garage.caloi!.maintenance=m;
 consumeOil('caloi',m,100,100,10,()=>0);assert.equal(m.oilLevel,50);
 consumeOil('caloi',m,200,0,10,()=>0);assert.equal(m.oilKm,0);assert.equal(m.leak,false);
 const e=oilEffects('caloi',m);assert.ok(e.empty2T&&!e.limp);
 assert.throws(()=>oilQuote(s,'caloi',{kind:'leak_repair'}));
 assert.throws(()=>oilQuote(s,'caloi',{kind:'oil_change',type:'mineral',workshop:true}));
 oilQuote(s,'caloi',{kind:'oil_topup',type:'2t',workshop:true}).apply(s);
 assert.equal(s.money,1985);assert.equal(m.oilLevel,100);
});
test('prices capped and insufficient balance does not mutate garage or stock',()=>{
 for(const {id} of vehicles)for(const t of oilTypes){
  const p=oilPrices(id,t),pop=oilPrices('pop',t);
  for(const k of ['bottle','kit','workshop','gasket'] as const)assert.ok(p[k]<=3*pop[k]);
 }
 assert.deepEqual(oilPrices('africaTwin','mineral'),{kit:135,bottle:81,workshop:270,gasket:472.5});
 const s=career();s.money=1;
 const before=structuredClone(s);
 assert.throws(()=>oilQuote(s,'pop',{kind:'oil_change',type:'mineral',workshop:true}).apply(s));
 assert.throws(()=>oilQuote(s,'pop',{kind:'maintenance_buy',type:'mineral',kit:true}).apply(s));
 assert.deepEqual(s,before);
});
test('used oil groups and inspected state match purchased listing',()=>{
 for(const n of [.2,.5,.75,.9]){
  const m=usedOil('pop','',()=>n);
  assert.equal(m.leak,n>=.9);assert.equal(m.oilKm>=oilInterval('pop',m.oilType),n===.5);
  if(n===.75)assert.ok(m.oilLevel>=20&&m.oilLevel<=45);
 }
 const s=career(),id='offer';
 s.market={pricing:3,until:100,list:[{vehicle:'r15',id,km:15000,color:'#abcdef',motor:60,freios:60,pneus:70,price:100}]};
 const inspected=usedOil('r15',id);
 buyLocalUsed(s,id,1);
 assert.deepEqual(s.garage.r15?.maintenance,{...inspected,...usedBattery(id),plugWear:usedPlug('r15',id)});
});
