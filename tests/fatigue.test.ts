import assert from 'node:assert/strict';
import {test} from 'node:test';
import {eyelids,deprivation,recoveryHome,nearestHome,recoverFromExhaustion,sleepiness} from '../src/fatigue';
import {advanceNeeds,normalizeNeeds,tired} from '../src/needs';
import {validateCareer} from '../src/save-schema';

test('vignette stays steady, closes once and opens after recovery',t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 const classes=new Set<string>(),values=new Map<string,string>();
 const shade={hidden:false,setAttribute(){},classList:{
  toggle:(key:string,on:boolean)=>on?classes.add(key):classes.delete(key)
 },style:{setProperty:(key:string,value:string)=>values.set(key,value)}};
 Object.defineProperty(globalThis,'document',{configurable:true,value:{body:{append(){}},createElement:()=>shade}});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document')});
 const view=eyelids();
 let collapses=0;
 const tick=(level:number)=>view.update(.1,0,false,()=>{collapses++},level);
 tick(.5);assert.ok(classes.has('depleted'));
 const radius=values.get('--radius')!;
 for(let i=0;i<40;i++)tick(.5);
 assert.equal(values.get('--radius'),radius);assert.ok(!values.has('--open'));
 tick(.9);assert.ok(parseFloat(values.get('--radius')!)<parseFloat(radius));
 for(let i=0;i<16;i++)tick(1);
 assert.equal(collapses,1);assert.equal(values.get('--radius'),'0.00%');
 for(let i=0;i<17;i++)tick(0);
 assert.equal(collapses,1);assert.equal(shade.hidden,true);
 view.update(.1,.5,false,()=>{});
 assert.ok(!classes.has('depleted'));assert.ok(values.has('--open'));
});

test('steady hunger and thirst vignette follows the lower reserve even with coffee',()=>{
 const n=normalizeNeeds({food:20,water:45,coffee:300});
 assert.equal(deprivation(n),0);
 assert.equal(deprivation(n,360),.5);
 assert.equal(deprivation(n,720),1);
 n.food=80;n.water=10;
 assert.equal(deprivation(n),.5);
 assert.equal(deprivation(n,240),1);
 n.enabled=false;
 assert.equal(deprivation(n,600),0);
});

test('depletion charges once even with both needs empty, respects balance and preserves time',()=>{
 for(const [food,water] of [[0,70],[80,0],[0,0]]){
  const s={...validateCareer({money:1500,needs:{food,water,energy:65,coffee:100}}),job:null,cooldowns:[]};
  assert.equal(recoverFromExhaustion(s,true,true),1000);
  assert.equal(s.money,500);
  assert.equal(recoverFromExhaustion(s,true,true),null);
  assert.equal(s.needs!.food,Math.max(35,food));assert.equal(s.needs!.water,Math.max(35,water));
  assert.equal(s.needs!.energy,65);assert.equal(s.sleepHours??0,0);
 }
 const s={...validateCareer({money:50,needs:{energy:0,food:0}}),job:null,cooldowns:[]};
 assert.equal(recoverFromExhaustion(s,true),50);assert.equal(s.money,0);
 assert.equal(recoverFromExhaustion(s,true),null);
});

test('wake at nearest available purchase or starter home',()=>{
 const p={x:0,z:0},homes=[0,1,2,3].map(index=>({index,x:index,z:0}));
 assert.equal(recoveryHome(p,homes,{homes:[3,2]}).index,2);
 assert.equal(recoveryHome(p,homes,{homes:[]}).index,0);
 const s=validateCareer({homes:[2,3]});
 assert.equal(recoveryHome(p,homes,{...s,finance:{...s.finance!,leases:{2:1}}}).index,3);
});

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
