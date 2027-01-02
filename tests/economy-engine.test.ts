import {places} from '../src/map-layout';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awardCub,buyVehicle,canUseOwnedVehicle,openCareer} from '../src/career';
import {ExplorationProgress} from '../src/exploration';
import {Fuel} from '../src/fuel';
import {Powertrain} from '../src/powertrain';
import {vehicles} from '../src/vehicles';

test('Pop fourth-gear roll-on at 40 km/h stays coupled until road speed changes',()=>{
 const pop=vehicles.find(v=>v.id==='pop')!,engine=new Powertrain();
 engine.gear=4;
 for(const [kmh,throttle] of [[40,0],[40,1],[40,.3],[42,1]]){
  const speed=kmh/3.6;
  for(let i=0;i<60;i++){
   engine.update(1/60,speed,pop,pop.maxSpeed,throttle,0,false,false);
   assert.equal(engine.clutch,1);
   assert.ok(Math.abs(engine.rpm-engine.wheelRpmFromSpeed(speed,pop))<1e-6);
  }
 }
});

test('each calibrated power curve peaks at the requested RPM before its own cutoff',()=>{
 const expected={xt660r:[6000,7500],saveiro:[5600,6500],tiger660:[11250,12000],tiger800:[9300,10000],biz:[7500,8500],r15:[10000,11000],xj6:[10000,11500],harley:[5500,6200],yz450f:[8500,9500],crf450r:[8500,9500],ktm450:[8500,9500],gsx750:[12800,14000],africaTwin:[7500,8500],twister:[7500,9000],r1200gs:[7750,8500],sahara:[7500,8500],cg150:[8000,9500],pop:[7250,8500],cub:[7500,9200],urban:[9000,10000],caloi:[5500,6500]};
 const engine=new Powertrain();
 for(const v of vehicles){
  assert.deepEqual([v.peakPowerRpm,v.redlineRpm],expected[v.id]);
  const peak=v.peakPowerRpm*engine.torqueAtRpm(v.peakPowerRpm,v);
  for(let rpm=v.idleRpm;rpm<=v.redlineRpm;rpm+=5)assert.ok(rpm*engine.torqueAtRpm(rpm,v)<=peak+1e-8,v.id);
 }
});
test('owned-vehicle validation does not change ownership or wallet',()=>{
 const state={money:1234,owned:['pop','cg150'] as ('pop'|'cg150')[],garage:{},pet:true,job:null,cooldowns:[]};
 assert.equal(canUseOwnedVehicle(state,'cg150'),true);
 assert.equal(canUseOwnedVehicle(state,'twister'),false);
 assert.equal(state.money,1234);
 assert.deepEqual(state.owned,['pop','cg150']);
});
test('RPM and cargo each increase consumption at equal road speed and throttle',()=>{
 for(const v of vehicles){
  const spend=(rpm:number,load:number)=>{const f=new Fuel();f.consume(v.id,1000,50,.5,15,.02,false,rpm,load);return f.get(v.id)};
  assert.ok(spend(5000,12)<spend(5000,0));
  assert.ok(spend(5000,0)<spend(2500,0));
 }
});
test('legacy litres migrate, pump and wallet commit together, and exploration reward persists once',async t=>{
 const saved=new Map([['ride-fuel-v2',JSON.stringify({cg150:3,cub:4})]]);
 let failWrite=false;
 const storage={getItem:(k:string)=>saved.get(k)??null,removeItem:(k:string)=>saved.delete(k),setItem:(k:string,v:string)=>{if(failWrite)throw Error('quota');saved.set(k,v)}};
 for(const [key,value] of Object.entries({localStorage:storage,sessionStorage:storage,window:new EventTarget()})){
  const before=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else Reflect.deleteProperty(globalThis,key)});
 }
 const store=openCareer(),f=new Fuel();f.bind(store);
 assert.equal(f.get('cg150'),3);assert.equal(f.get('cub'),3.7);
 store.changeNow(s=>{s.money=7.35});
 assert.equal(await f.buy('cg150',.5),.5);assert.equal(store.state.money,3.85);
 failWrite=true;await assert.rejects(f.buy('cg150',.5));failWrite=false;
 assert.equal(f.get('cg150'),3.5);assert.equal(store.state.money,3.85);
 assert.equal(await f.buy('cg150',10),.55);assert.equal(store.state.money,0);
 assert.equal(await f.buy('cg150',1),0);
 store.changeNow(s=>{s.money=100});await f.buy('cg150',20);
 assert.equal(f.get('cg150'),14);assert.equal(store.state.money,30.35);
 assert.equal(await f.buy('cg150',20),0);
 const progress=new ExplorationProgress(places,storage);
 assert.equal(new Set(places.map(p=>p.name)).size,places.length);
 for(const place of places.slice(0,-1))progress.discover(place.name);
 assert.ok(progress.isDiscovered('Camping do Lago'));
 assert.equal(progress.discoveredCount,places.length-1);
 assert.equal(new ExplorationProgress(places,storage).allPlacesDiscovered,false);
 progress.discover(places.at(-1)!.name);
 assert.ok(new ExplorationProgress(places,storage).allPlacesDiscovered);
 store.changeNow(s=>{assert.throws(()=>buyVehicle(s,'cub'));assert.ok(awardCub(s));assert.equal(s.cubUnlocked,true);assert.equal(awardCub(s),false)});
 const restored=openCareer(),reloaded=new Fuel();reloaded.bind(restored);
 assert.equal(reloaded.get('cg150'),14);assert.equal(restored.state.money,30.35);
 assert.equal(restored.state.owned.filter(v=>v==='cub').length,1);
});
