import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buyHome,homePrices,ownsHome,restOnSofa,sleepSixHours} from '../src/real-estate';
import {validateCareer} from '../src/save-schema';
import {sampleDay} from '../src/day-cycle';
import {startTime,worldTimeAt} from '../src/world-clock';
import {needs} from '../src/needs';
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
 needs(s).energy=15;
 advanceCalendar(s,worldTimeAt(17.5)/1000);
 restOnSofa(s,0,true);
 assert.equal(sampleDay(s.finance!.time-startTime).hour,21.5);
 s.needs!.energy=10;
 restOnSofa(s,0,true);
 const saved=validateCareer(s);
 assert.equal(today(saved),1);
 assert.equal(sampleDay(saved.finance!.time-startTime).hour,1.5);
 assert.equal(saved.needs!.energy,66);
 needs(s).energy=15;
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
  needs(s).energy=15;
  sleepSixHours(s,0,true);
  const saved=validateCareer(s);
  assert.equal(sampleDay(saved.finance!.time-startTime).hour,hour);
  assert.equal(today(saved),1);
  assert.equal(sampleDay(start).hour,23);
 }
});

test('rest requires low energy and consumes food and water in proportion to hours slept',()=>{
 for(const [action,hours] of [[restOnSofa,4],[sleepSixHours,6]] as const){
  const s=profile(),n=needs(s);
  n.energy=25.01;
  const before=structuredClone(s);
  assert.throws(()=>action(s,0,true),/25%/);
  assert.deepEqual(s,before);
  n.energy=25;
  action(s,0,true);
  assert.equal(n.energy,hours===4?81:100);
  assert.equal(n.food,100-hours*150/36);
  assert.equal(n.water,100-hours*150/24);
  const after=structuredClone(s);
  assert.throws(()=>action(s,0,true),/25%/);
  assert.deepEqual(s,after);
  n.energy=5;n.water=2;n.food=1;
  action(s,0,true);
  assert.equal(n.water,0);
  assert.equal(n.food,0);
  n.enabled=false;n.energy=10;
  assert.throws(()=>action(s,0,true),/necessidades/);
 }
});
