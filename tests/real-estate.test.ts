import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buyHome,homePrices,ownsHome,restOnSofa,sleepSixHours} from '../src/real-estate';
import {validateCareer} from '../src/save-schema';
import {sampleDay} from '../src/day-cycle';
import {startTime,worldTimeAt} from '../src/world-clock';
import {advanceCalendar,today} from '../src/finance';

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

test('sofa skips four solo hours across sunset and midnight, preserving minutes and energy',()=>{
 const s=profile();
 advanceCalendar(s,worldTimeAt(17.5)/1000);
 restOnSofa(s,0,true);
 assert.equal(sampleDay(s.finance!.time-startTime).hour,21.5);
 s.needs!.energy=20;
 restOnSofa(s,0,true);
 const saved=validateCareer(s);
 assert.equal(today(saved),1);
 assert.equal(sampleDay(saved.finance!.time-startTime).hour,1.5);
 assert.equal(saved.needs!.energy,70);
 sleepSixHours(s,0,true);
 assert.equal(sampleDay(s.finance!.time-startTime).hour,7.5);
 const time=s.finance!.time;
 s.needs!.energy=14;
 assert.throws(()=>restOnSofa(s,0,false),/outros jogadores/);
 assert.equal(s.finance!.time,time);
 assert.equal(s.needs!.energy,14);
});

test('rest advances the solo clock across midnight, never the network clock',()=>{
 const s=profile(),start=worldTimeAt(23);
 advanceCalendar(s,start/1000);
 assert.equal(sampleDay(s.finance!.time-startTime).hour,23);
 assert.throws(()=>sleepSixHours(s,0,false),/outros jogadores/);
 for(const hour of [5,11,17,23]){
  sleepSixHours(s,0,true);
  const saved=validateCareer(s);
  assert.equal(sampleDay(saved.finance!.time-startTime).hour,hour);
  assert.equal(today(saved),1);
  assert.equal(sampleDay(start).hour,23);
 }
});
