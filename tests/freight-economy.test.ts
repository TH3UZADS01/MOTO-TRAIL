import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freightEconomy} from '../src/economy-tuning';
import {acceptJob,arrive,estimatedOperatingCostPerKm,freightPay,offer,recordJobFall,type Career} from '../src/career';
import {freightDistance} from '../src/navigation';
import {specials,villages} from '../src/map-layout';
import {vehicles} from '../src/vehicles';

const fresh=():Career=>({money:0,owned:['pop'],garage:{},pet:true,job:null,cooldowns:[]});

test('rebalanced delivery rates apply to minimum and distance fares',()=>{
 assert.equal(freightPay(.7,1,'pop'),175);
 assert.equal(freightPay(5,1,'pop'),595);
});

test('road-distance freight rates keep short work worthwhile without favoring repeatable short routes',()=>{
 const home=villages[0],short=villages[1],far=specials.find(p=>p.name==='Sítio do Milharal')!;
 const shortKm=freightDistance(home,short)/1000,longKm=freightDistance(home,far)/1000;
 const shortPay=freightPay(shortKm,1,'pop'),longPay=freightPay(longKm,1,'pop');
 assert.ok(shortPay>shortKm*estimatedOperatingCostPerKm('pop',1));
 assert.ok(longPay>shortPay&&longKm>shortKm);
 assert.ok(shortPay/shortKm<=longPay/longKm*1.1);
 assert.ok(freightEconomy.minimumPay>0&&freightEconomy.globalMultiplier>0);
});

test('clean difficult deliveries earn capped quality bonuses and falls or damage remove eligibility',()=>{
 const first=fresh(),clean=offer('Documentos',villages[0],villages[1],1,'pop',false,true);
 clean.deadline=Date.now()+60_000;
 acceptJob(first,clean,'solo');
 arrive(first,clean.id,clean.to,'solo');
 assert.equal(first.money,Math.round(clean.pay*(1+freightEconomy.maxQualityBonus)));

 const second=fresh(),damaged=offer('Peças',villages[0],villages[1],1,'pop');
 damaged.deadline=Date.now()+60_000;
 acceptJob(second,damaged,'solo');
 recordJobFall(second);
 second.garage.pop!.motor-=freightEconomy.significantDamageThreshold;
 arrive(second,damaged.id,damaged.to,'solo');
 assert.equal(second.money,Math.round(damaged.pay*(1+freightEconomy.qualityBonuses.onTime)));

 const current=fresh(),job=offer('Carga',villages[0],villages[1],1,'pop');
 acceptJob(current,job,'solo');
 arrive(current,job.id,job.to,'solo',{motor:89,freios:100,pneus:100});
 assert.equal(current.money,Math.round(job.pay*(1+freightEconomy.qualityBonuses.noFalls)));
});

test('all supported bike classes include their existing fuel and maintenance costs in freight estimates',()=>{
 const pop=estimatedOperatingCostPerKm('pop',2),large=estimatedOperatingCostPerKm('r1200gs',2);
 assert.ok(pop>0&&large>pop);
 for(const {id} of vehicles){
  const cost=estimatedOperatingCostPerKm(id,2);
  assert.ok(cost>0,id);
  for(const km of [4,15,33])assert.ok(freightPay(km,2,id)>km*cost,id);
 }
});
