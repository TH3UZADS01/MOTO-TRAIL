import {test} from 'node:test';
import assert from 'node:assert/strict';
import {factory,loadCareer,repairPrice,repairComponent,repairMultipliers,prices,type Career,type RepairComponent} from '../src/career';
import {parts,partPrice} from '../src/adventure-tuning';
import {vehicles} from '../src/vehicles';
const components:RepairComponent[]=['motor','freios','pneus','forkCondition'];
const state=():Career=>({money:20000,owned:['pop','r1200gs'],garage:{pop:{...factory(),motor:20,forkCondition:30,tyre:'trilha',box:true,prep:{gearing:'short',suspension:'trail',brakes:'improved',bought:['short','trail','improved']}}},pet:true,job:null,cooldowns:[]});
test('every existing vehicle has higher, individual component repair prices and proportional partial repairs',()=>{
 assert.deepEqual(Object.keys(repairMultipliers).sort(),vehicles.map(v=>v.id).sort());
 for(const v of vehicles)for(const component of components){
  assert.ok(repairPrice(0,v.id,component)>351.05);
  assert.ok(repairPrice(50,v.id,component)>177.59);
  assert.equal(repairPrice(100,v.id,component),0);
  assert.equal(repairPrice(50,v.id,component,75),Math.round(repairPrice(0,v.id,component)*25)/100);
 }
 for(const component of components)assert.ok(repairPrice(0,'r1200gs',component)>3*repairPrice(0,'pop',component));
 assert.equal(repairPrice(0,'pop','motor'),900);
 assert.equal(repairPrice(0,'r1200gs','motor'),6750);
});
test('repairs recompute stale estimates, preserve upgrades and reject insufficient funds atomically',()=>{
 const s=state(),old=structuredClone(s.garage.pop!);
 const cost=repairPrice(20,'pop','motor',45);
 assert.equal(repairComponent(s,'pop','motor',45,cost),cost);
 assert.equal(s.money,20000-cost);assert.equal(s.garage.pop!.motor,45);
 assert.deepEqual({...s.garage.pop,motor:20},old);
 const balance=s.money;
 const actual=repairPrice(45,'pop','motor',100);
 assert.notEqual(cost,actual);
 assert.equal(repairComponent(s,'pop','motor',100,cost),actual);
 assert.equal(s.money,balance-actual);
 assert.equal(s.garage.pop!.motor,100);
 assert.equal(s.money,20000-repairPrice(20,'pop','motor'));
 s.money=0;const unpaid=structuredClone(s);assert.throws(()=>repairComponent(s,'pop','forkCondition'));assert.deepEqual(s,unpaid);
});
test('existing saves retain wallet, vehicles, equipment and wear across repeated loads',t=>{
 const old=state(),raw=JSON.stringify(old),descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key==='moto-trail-career-v2'?raw:null}});
 try{for(let i=0;i<3;i++)assert.deepEqual(loadCareer(),{...old,cubUnlocked:false})}
 finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else Reflect.deleteProperty(globalThis,'localStorage')}

});
test('upgrade and accessory prices retain the pre-update table for every vehicle',()=>{
 assert.deepEqual(prices,{box:743.4,paint:53.1,tyre:371.7});
 const factors:Record<typeof vehicles[number]['id'],number>={xt660r:2,saveiro:2.5,tiger660:2.5,tiger800:2.5,africaTwin:2.9,ktm450:2,yz450f:2,crf450r:2,biz:1,r15:1.5,xj6:2.5,harley:2.5,gsx750:2.4,twister:1.6,r1200gs:3,pop:1,cub:1,urban:.85,caloi:.65,cg150:1.25,sahara:1.6};
 const bases={sport:80,reinforced:110,short:80,long:80,xlong:110,trail:110,road:110,cam:140,improved:95};
 for(const v of vehicles)for(const part of Object.keys(parts) as (keyof typeof parts)[])
  assert.equal(partPrice(v.id,part),Math.round(Math.round(bases[part]*factors[v.id])*3.5*118)/100);
});
