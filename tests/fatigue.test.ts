import assert from 'node:assert/strict';
import {test} from 'node:test';
import {nearestHome,recoverFromExhaustion,sleepiness} from '../src/fatigue';
import {advanceNeeds,normalizeNeeds,tired} from '../src/needs';
import {validateCareer} from '../src/save-schema';

test('sleepiness increases below 25%, respects coffee, disabled needs and time between saves',()=>{
 const n=normalizeNeeds({energy:25});
 assert.equal(sleepiness(n),0);
 assert.ok(sleepiness(n,1)>0);
 n.energy=12.5;
 assert.equal(sleepiness(n),.5);
 n.energy=0;
 assert.equal(sleepiness(n),1);
 n.coffee=30;
 assert.equal(sleepiness(n,29),0);
 assert.equal(sleepiness(n,30),1);
 n.enabled=false;
 assert.equal(sleepiness(n,60),0);
});

test('fatigue pause preserves energy and suspends energy penalties without pausing hunger or thirst',()=>{
 const n=normalizeNeeds({food:80,water:80,energy:10,coffee:30});
 advanceNeeds(n,45,true);
 assert.equal(n.energy,10);
 assert.equal(n.food,78.75);
 assert.equal(n.water,78.125);
 assert.equal(n.coffee,30);
 assert.equal(tired(n,true),false);
 n.food=14;
 assert.equal(tired(n,true),true);
 assert.equal(sleepiness(n,0,true),0);
});

test('exhaustion recovery cannot run while fatigue is paused',()=>{
 const s={...validateCareer({money:1500,needs:{energy:0}}),job:null,cooldowns:[]};
 assert.equal(recoverFromExhaustion(s,true,true),null);
 assert.equal(s.money,1500);
 assert.equal(s.needs?.energy,0);
});

test('blackout charges once, restores energy, leaves hunger and thirst and preserves ownership',()=>{
 const s={...validateCareer({money:1500,sleepHours:18,homes:[2],needs:{energy:0}}),job:null,cooldowns:[]};
 assert.equal(recoverFromExhaustion(s,true),1000);
 assert.equal(recoverFromExhaustion(s,true),null);
 const saved=validateCareer(s);
 assert.equal(saved.money,500);
 assert.equal(saved.sleepHours,0);
 assert.deepEqual(saved.homes,[2]);
 assert.deepEqual(saved.needs,normalizeNeeds({food:10,water:10,energy:100}));
});

test('closest house may be locked, payment cannot overdraw and multiplayer time stays unchanged',()=>{
 const houses=[{x:0,z:25,owned:true},{x:3,z:4,owned:false}];
 assert.equal(nearestHome({x:0,z:0},houses),houses[1]);
 const s={...validateCareer({money:43,sleepHours:6,needs:{energy:0}}),job:null,cooldowns:[]};
 assert.equal(recoverFromExhaustion(s,false),43);
 assert.equal(s.money,0);
 assert.equal(s.sleepHours,6);
});
