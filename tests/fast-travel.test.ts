import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Career,Job} from '../src/career';
import {chargeTransport} from '../src/finance';
import {validateCareer} from '../src/save-schema';
import {travelFare,payTravel,travelBlock,travelArrival} from '../src/fast-travel';
import {deepWater,stations,nearestRoute} from '../src/terrain';
import {roadPath} from '../src/navigation';

const profile=(data:unknown={money:6000}):Career=>({...validateCareer(data),job:null,cooldowns:[]});
const now=1700000000000;

test('road distance determines the fee within transport receipt limits',()=>{
 assert.equal(travelFare(100),10);
 assert.equal(travelFare(2500),20);
 assert.equal(travelFare(2501),21);
 assert.equal(travelFare(130000),999);
 for(const n of [Infinity,NaN,0,-1])assert.throws(()=>travelFare(n));
});

test('five minute lock survives reload and other transport payments',()=>{
 const s=profile();
 payTravel(s,2500,now);
 assert.equal(s.money,5980);
 assert.match(travelBlock(s,now)!,/5:00/);
 assert.throws(()=>payTravel(s,2500,now),/5:00/);
 chargeTransport(s,{key:crypto.randomUUID(),amount:80});
 const loaded=profile(JSON.parse(JSON.stringify(s)));
 assert.throws(()=>payTravel(loaded,2500,now+299999),/0:01/);
 assert.equal(loaded.money,5900);
 payTravel(loaded,2500,now+300000);
 assert.equal(loaded.money,5880);
});

test('active cargo, professions and insufficient funds prevent payment and cooldown',()=>{
 const s=profile();
 for(const profession of [undefined,'taxi','guide','mail','food','mechanic']){
  s.job={profession,queued:[{}]} as Job;
  assert.throws(()=>payTravel(s,1000,now),/trabalho/);
  assert.equal(s.money,6000);
 }
 s.job=null;s.money=9;
 assert.throws(()=>payTravel(s,1000,now),/Saldo/);
 assert.equal(s.money,9);
 assert.equal(travelBlock(s,now),undefined);
});

test('arrival uses a free road position next to a GPS destination',()=>{
 const site=stations[1];
 const route=roadPath(stations[0],site)!;
 assert.ok(route.metres>0);
 const dest=travelArrival(site,[]);
 const road=nearestRoute(dest.x,dest.z);
 assert.ok(road.distance<=road.track.width/2);
 assert.equal(deepWater(dest.x,dest.z),false);
 assert.notDeepEqual(travelArrival(site,[{...dest,r:1}]),dest);
 assert.throws(()=>travelArrival(site,[{...dest,r:60}]),/bloqueada/);
});
