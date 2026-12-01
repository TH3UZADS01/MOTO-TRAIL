import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 awardCub,bikePrices,buyVehicle,cubBikePrice,factory,loadCareer,mileageDepreciation,
 openCareer,resaleAssessment,sellVehicle,type Career
} from '../src/career';

const fresh=():Career=>({money:0,owned:['pop'],garage:{pop:{...factory(),km:0}},pet:true,job:null,cooldowns:[],cubUnlocked:false});

test('mileage depreciation interpolates across thresholds and condition uses repair-cost weights',()=>{
 assert.equal(mileageDepreciation(0),.15);
 assert.equal(mileageDepreciation(50),.175);
 assert.equal(mileageDepreciation(100),.20);
 assert.equal(mileageDepreciation(500),.25);
 assert.equal(mileageDepreciation(1000),.30);
 assert.equal(mileageDepreciation(2500),.40);
 assert.equal(mileageDepreciation(5000),.50);
 assert.equal(mileageDepreciation(10000),.60);
 assert.equal(mileageDepreciation(25000),.60);
 const state=fresh();state.owned.push('cg150');state.garage.cg150={...factory(),km:0};
 const pristine=resaleAssessment(state,'cg150');
 assert.equal(pristine.newPrice,bikePrices.cg150);
 assert.equal(pristine.value,Math.round(bikePrices.cg150*.85));
 assert.equal(pristine.conservationFactor,1);
 state.garage.cg150={...factory(),km:10000,motor:0,freios:0,pneus:0,forkCondition:0};
 const worn=resaleAssessment(state,'cg150');
 assert.equal(worn.conservationFactor,.5);
 assert.equal(worn.value,Math.round(bikePrices.cg150*.4*.5));
 assert.ok(worn.value<pristine.value);
});

test('sale revalidates the last-bike and in-use restrictions and credits only once',()=>{
 const state=fresh();
 assert.throws(()=>sellVehicle(state,'pop','pop'),/manter pelo menos uma motocicleta/);
 state.owned.push('cg150');state.garage.cg150={...factory(),km:5000,motor:65,freios:80,pneus:50,forkCondition:70,box:true};
 assert.throws(()=>sellVehicle(state,'pop','pop'),/Troque de motocicleta/);
 const quote=resaleAssessment(state,'cg150');
 assert.throws(()=>sellVehicle(state,'cg150','pop',quote.value+1),/avaliação mudou/);
 const before=state.money,unsold=state.garage.pop;
 const sold=sellVehicle(state,'cg150','pop',quote.value);
 assert.equal(sold.value,quote.value);
 assert.equal(state.money,before+quote.value);
 assert.deepEqual(state.owned,['pop']);
 assert.equal(state.garage.cg150,undefined);
 assert.equal(state.garage.pop,unsold);
 assert.throws(()=>sellVehicle(state,'cg150','pop'),/não está na garagem/);
 assert.equal(state.money,before+quote.value);
});

test('Cub unlock survives sale and allows purchase again at its R$ 12,000 reference price',()=>{
 const state=fresh();
 assert.throws(()=>buyVehicle(state,'cub'),/desbloquear/);
 assert.equal(bikePrices.cub,cubBikePrice);
 assert.equal(awardCub(state),true);
 assert.equal(state.cubUnlocked,true);
 state.money=3000;
 const sold=sellVehicle(state,'cub','pop');
 assert.equal(sold.value,Math.round(cubBikePrice*.85));
 assert.equal(state.cubUnlocked,true);
 assert.equal(awardCub(state),false);
 buyVehicle(state,'cub');
 assert.equal(state.owned.filter(id=>id==='cub').length,1);
 assert.equal(state.garage.cub?.km,0);
 assert.equal(state.money,3000+sold.value-cubBikePrice);
});

test('legacy saves infer Cub unlock and do not invent missing odometer readings',t=>{
 const saved=new Map<string,string>([['moto-trail-career-v2',JSON.stringify({
  money:1234,owned:['pop','cub'],garage:{pop:{...factory(),box:true,motor:82}}
 })]]);
 const storage={getItem:(key:string)=>saved.get(key)??null};
 const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
 t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')});
 const state=loadCareer();
 assert.equal(state.money,1234);
 assert.equal(state.cubUnlocked,true);
 assert.deepEqual(state.owned,['pop','cub']);
 assert.equal(state.garage.pop?.km,undefined);
 assert.equal(state.garage.pop?.motor,82);
 assert.equal(state.garage.pop?.box,true);
});

test('new career starts with a zero-kilometre Pop without changing legacy mileage',t=>{
 const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}});
 t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')});
 const state=loadCareer();
 assert.equal(state.garage.pop?.km,0);
 assert.equal(state.cubUnlocked,false);
});

test('confirmed sale persists balance, ownership, and the untouched motorcycle after reload',t=>{
 const saved=new Map<string,string>();
 const storage={getItem:(key:string)=>saved.get(key)??null,removeItem:(key:string)=>saved.delete(key),setItem:(key:string,value:string)=>saved.set(key,value)};
 const before=new Map(['localStorage','sessionStorage','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of [['localStorage',storage],['sessionStorage',storage],['window',new EventTarget()]] as const)
  Object.defineProperty(globalThis,key,{configurable:true,value});
 t.after(()=>{for(const [key,descriptor] of before){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key)}});
 const store=openCareer();
 store.changeNow(state=>{
  state.money=10000;state.owned=['pop','cg150'];
  state.garage.cg150={...factory(),km:500,motor:90,box:true};
  state.garage.pop={...factory(),km:123,tyre:'trilha'};
 });
 let sale=0;
 store.changeNow(state=>{sale=sellVehicle(state,'cg150','pop').value});
 const reloaded=loadCareer();
 assert.equal(reloaded.money,10000+sale);
 assert.deepEqual(reloaded.owned,['pop']);
 assert.equal(reloaded.garage.cg150,undefined);
 assert.equal(reloaded.garage.pop?.km,123);
 assert.equal(reloaded.garage.pop?.tyre,'trilha');
});

test('Cub remains unlocked after a persisted sale and repurchase',t=>{
 const saved=new Map<string,string>();
 const storage={getItem:(key:string)=>saved.get(key)??null,removeItem:(key:string)=>saved.delete(key),setItem:(key:string,value:string)=>saved.set(key,value)};
 const before=new Map(['localStorage','sessionStorage','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of [['localStorage',storage],['sessionStorage',storage],['window',new EventTarget()]] as const)
  Object.defineProperty(globalThis,key,{configurable:true,value});
 t.after(()=>{for(const [key,descriptor] of before){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key)}});
 const store=openCareer();
 store.changeNow(state=>{
  state.money=15000;state.cubUnlocked=true;state.owned=['pop','cub'];
  state.garage.cub={...factory(),km:120};
 });
 store.changeNow(state=>{sellVehicle(state,'cub','pop')});
 assert.equal(loadCareer().cubUnlocked,true);
 assert.deepEqual(loadCareer().owned,['pop']);
 store.changeNow(state=>{buyVehicle(state,'cub')});
 const reloaded=loadCareer();
 assert.equal(reloaded.cubUnlocked,true);
 assert.deepEqual(reloaded.owned,['pop','cub']);
 assert.equal(reloaded.garage.cub?.km,0);
});
