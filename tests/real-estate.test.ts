import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buyHome,homePrices,ownsHome,sleepSixHours,soloOffset} from '../src/real-estate';
import {validateCareer} from '../src/save-schema';
import {DAY_TUNING,sampleDay} from '../src/day-cycle';

function profile(money=0){
 return {...validateCareer({money}),job:null,cooldowns:[]};
}

test('only Ipê starts unlocked, purchases survive a save and cannot charge twice',()=>{
 const s=profile();
 assert.deepEqual(homePrices.map((_,i)=>ownsHome(s,i)),[true,false,false,false,false,false,false]);
 assert.throws(()=>buyHome(s,1),/Saldo/);
 assert.throws(()=>buyHome(s,0));
 assert.throws(()=>buyHome(s,homePrices.length));
 assert.throws(()=>sleepSixHours(s,1,true));
 s.money=homePrices[1]+50;
 buyHome(s,1);
 assert.throws(()=>buyHome(s,1),/já/);
 assert.equal(s.money,50);
 assert.deepEqual(validateCareer(s).homes,[1]);
 assert.deepEqual(validateCareer({homes:[0,1,1,10,'2']}).homes,[1]);
});

test('São Bento do Horizonte is a separate purchase from São Bento da Capela',()=>{
 const s=profile(homePrices[5]);
 buyHome(s,5);
 const saved=validateCareer(s);
 assert.equal(saved.money,0);
 assert.ok(ownsHome(saved,5));
 assert.ok(!ownsHome(saved,4));
 assert.ok(ownsHome(saved,0));
});

test('the coastal villa costs more than every earlier home and persists separately',()=>{
 assert.ok(homePrices[6]>Math.max(...homePrices.slice(0,6)));
 const s=profile(homePrices[6]);
 buyHome(s,6);
 assert.deepEqual(validateCareer(s).homes,[6]);
 assert.equal(s.money,0);
});

test('rest advances the solo clock across midnight, never the network clock',()=>{
 const s=profile(),cycle=DAY_TUNING.cycleSeconds;
 const start=cycle*1000*6/24;
 assert.equal(sampleDay(start).hour,23);
 assert.throws(()=>sleepSixHours(s,0,false),/solo/);
 for(const hour of [5,11,17,23]){
  sleepSixHours(s,0,true);
  const saved=validateCareer(s);
  assert.equal(sampleDay(start+soloOffset(saved,true,cycle)).hour,hour);
  assert.equal(soloOffset(saved,false,cycle),0);
 }
});
