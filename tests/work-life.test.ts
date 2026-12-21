import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCarameloPet} from '../src/caramelos-mission';
import {acceptJob,arrive,target,type Career} from '../src/career';
import {ledger} from '../src/finance';
import {professionOffers} from '../src/professions';
import {advanceNeeds,needs,supply,tired} from '../src/needs';
import {sleepSixHours} from '../src/real-estate';
import {validateCareer} from '../src/save-schema';
import {stations} from '../src/map-layout';

function profile():Career{return {...validateCareer({money:200}),job:null,cooldowns:[]}}

test('tail pivot and mesh are centered across the seat',()=>{
 const dog=createCarameloPet(new T.Group());
 const tail=dog.group.children[0].children[1];
 assert.equal(tail.position.x,0);
 const center=new T.Box3().setFromObject(tail).getCenter(new T.Vector3());
 assert.ok(Math.abs(center.x)<.00001);
 dog.react();dog.update(0,0,.05);
 assert.notEqual(tail.rotation.y,0);
});

test('five professions can be accepted and pay exactly once after their final stop',()=>{
 const depots=stations.map(s=>({...s,x:s.x+16}));
 const jobs=(['taxi','food','mail','mechanic','guide'] as const).flatMap(kind=>
  professionOffers(depots[0],'pop',kind,depots));
 assert.deepEqual(jobs.map(j=>j.profession),['taxi','food','mail','mechanic','guide']);
 for(const job of jobs){
  const s=profile();
  if(job.profession==='taxi'){
   assert.throws(()=>acceptJob(s,job,'solo'),/CNH/);
   ledger(s).driver={issued:0,points:0,until:0,passed:true};
  }
  acceptJob(s,job,'solo');
  assert.equal(arrive(s,job.id,target(s.job!),'wrong'),'');
  const count=['mail','guide'].includes(job.profession!)?3:1;
  assert.equal(job.stops!.length,count);
  for(const stop of job.stops!){
   assert.deepEqual(target(s.job!),stop);
   assert.equal(s.money,200);
   assert.ok(arrive(s,job.id,stop,'solo'));
  }
  assert.equal(s.job,null);
  assert.ok(s.money>=200+job.pay);
  assert.equal(arrive(s,job.id,job.to,'solo'),'');
  assert.equal(s.completedFreights,1);
 }
});

test('coffee hydrates only when consumed and caps water at full',()=>{
 const s=profile(),n=needs(s);
 n.water=85;
 supply(s,'coffee','buy');
 assert.equal(n.water,85);
 assert.equal(n.coffee,0);
 supply(s,'coffee','use');
 assert.equal(n.water,95);
 assert.equal(n.coffee,300);
 advanceNeeds(n,24);
 assert.equal(n.water,94);
 supply(s,'coffee','eat');
 assert.equal(n.water,100);
 assert.equal(n.coffee,300);
});

test('needs, purchases, temporary coffee and inventory survive save validation',()=>{
 const s=profile(),n=needs(s);
 advanceNeeds(n,4000);
 assert.ok(tired(n));
 supply(s,'water','buy');supply(s,'meal','eat');supply(s,'coffee','eat');
 assert.equal(s.money,174);
 assert.equal(validateCareer(s).needs?.bag.water,1);
 supply(s,'water','use');
 assert.equal(tired(n),false);
 advanceNeeds(n,300);assert.ok(tired(n));
 sleepSixHours(s,0,true);assert.equal(n.energy,100);
 for(let i=0;i<8;i++)supply(s,'water','buy');
 const balance=s.money;
 assert.throws(()=>supply(s,'meal','buy'),/cheia/);
 assert.equal(s.money,balance);
 s.money=0;assert.throws(()=>supply(s,'coffee','eat'),/Saldo/);
 n.enabled=false;
 const before=structuredClone(n);
 advanceNeeds(n,1500);
 assert.deepEqual(n,before);
 assert.equal(tired(n),false);
});
