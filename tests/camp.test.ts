import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campAction,doneness,grillLabel} from '../src/camp.mjs';
import {applyGrill,chairRest,countItems,discardItems,items,normalizeNeeds,supply,transferItems} from '../src/needs';
import {validateProgress} from '../src/save-schema';
import {campSite} from '../src/camping';
import {nearestRoute} from '../src/terrain';
import type {Career} from '../src/career';
import {backpackCapacity,backpackFor,equipBackpack,type Backpack} from '../src/outfits';

test('Armários separados preservam o estoque ao trocar de mochila e recarregar',()=>{
 const s={money:1000,homes:[2],needs:normalizeNeeds({enabled:false,bag:{water:10,kit:1}})} as Career;
 const parts={backpack:'medium' as Backpack};
 assert.throws(()=>transferItems(s,1,'store','water',1,'medium'));
 assert.throws(()=>transferItems(s,0,'store','kit',1,'medium',true));
 transferItems(s,2,'store','kit',1,'medium');
 transferItems(s,0,'store','water',4,'medium');
 assert.equal(equipBackpack(parts,'none',countItems(s.needs!)),true);
 s.needs=validateProgress({career:JSON.parse(JSON.stringify(s))}).career.needs!;
 assert.deepEqual(s.needs.lockers,{0:{water:4},2:{kit:1}});
 assert.throws(()=>supply(s,'kit','buy'),/já tem/);
 assert.throws(()=>transferItems(s,0,'take','kit',1,'none'));
 assert.throws(()=>transferItems(s,0,'take','water',3,'none'));
 assert.equal(s.needs.lockers![0].water,4);
 transferItems(s,2,'take','kit',1,'none');
 transferItems(s,0,'take','water',1,'none');
 assert.equal(countItems(s.needs),8);
 transferItems(s,0,'take','water',3,'medium');
 assert.equal(s.needs.lockers,undefined);
 assert.equal(s.needs.bag.water,10);
 assert.equal(s.money,1000);
});

test('Descarte libera espaço sem consumir, inclusive com necessidades desativadas',()=>{
 const n=normalizeNeeds({enabled:false,food:13,water:24,energy:55,coffee:42,bag:{water:10}});
 const parts={backpack:'small' as Backpack};
 assert.equal(equipBackpack(parts,'none',countItems(n)),false);
 const before=structuredClone(n);
 for(const qty of [-1,0,1.5,NaN,11])assert.throws(()=>discardItems(n,'water',qty));
 assert.deepEqual(n,before);
 discardItems(n,'water',2);
 assert.equal(equipBackpack(parts,'none',countItems(n)),true);
 before.bag.water=8;
 assert.deepEqual(n,before);
 for(const k of items){
  const single=normalizeNeeds({bag:{[k]:1}});
  discardItems(single,k,1);
  assert.deepEqual(single,normalizeNeeds({}));
  assert.throws(()=>discardItems(single,k,1));
 }
});

test('Descarte do kit exige desmontar o acampamento solo ou online',()=>{
 const n=normalizeNeeds({bag:{kit:1}});
 assert.throws(()=>discardItems(n,'kit',1,true),/Desmonte/);
 n.camp=campAction(undefined,{action:'pitch',x:5,y:6,z:3},'solo',100,'c').camp!;
 assert.throws(()=>discardItems(n,'kit',1),/Desmonte/);
 assert.equal(n.bag.kit,1);
});

test('Cada mochila limita compras e preserva o excesso ao trocar de roupa',()=>{
 assert.equal(new Set(Object.values(backpackCapacity)).size,6);
 for(const pack of Object.keys(backpackCapacity) as Backpack[]){
  const s={money:1000,needs:normalizeNeeds({})} as Career;
  supply(s,'kit','buy',pack);
  for(let i=1;i<backpackCapacity[pack];i++)supply(s,'water','buy',pack);
  const balance=s.money;
  assert.throws(()=>supply(s,'meal','buy',pack),/cheia/);
  s.needs=normalizeNeeds(JSON.parse(JSON.stringify(s.needs)));
  assert.equal(countItems(s.needs),backpackCapacity[pack]);
  assert.equal(s.needs.bag.kit,1);
  assert.throws(()=>supply(s,'coffee','buy','none'),/cheia/);
  assert.equal(s.money,balance);
  supply(s,'water','use');
  supply(s,'coffee','buy',pack);
 }
 assert.equal(backpackFor({top:'motoboy'}),'motoboy');
 assert.equal(backpackFor({top:'motoboy',backpack:'none'}),'none');
});

test('Kit permanente, capacidade compartilhada e preços exatos',()=>{
 const n=normalizeNeeds({energy:10,food:10,water:10});
 const s={money:600,needs:n} as Career;
 for(const item of ['kit','picanha','linguica','frango','alho','soda','water','coffee'] as const)supply(s,item,'buy');
 assert.equal(s.money,5);assert.equal(countItems(n),8);
 assert.throws(()=>supply(s,'water','buy'),/cheia/);
 assert.throws(()=>supply(s,'kit','use'));
 assert.throws(()=>supply(s,'picanha','use'));
 supply(s,'soda','use');assert.equal(n.water,45);
 assert.throws(()=>supply(s,'kit','buy'),/já tem/);
 applyGrill(n,{spent:'picanha'});assert.throws(()=>applyGrill(n,{spent:'picanha'}));
 applyGrill(n,{ate:'no ponto'});assert.equal(n.food,65);assert.equal(n.energy,19);
 applyGrill(n,{ate:'queimada'});assert.equal(n.food,75);
 chairRest(n,2400);assert.equal(n.energy,60);n.energy=90;chairRest(n,30);assert.equal(n.energy,90);
 assert.equal(n.bag.kit,1);
 assert.deepEqual(normalizeNeeds({bag:{water:1}}).bag,{water:1,meal:0,coffee:0});
});
test('Churrasco solo sobrevive ao save e a travessa interrompe o cozimento',()=>{
 const c=campAction(undefined,{action:'pitch',x:5,y:6,z:3},'solo',100,'c').camp!;
 campAction(c,{action:'put',item:'alho',id:'c'},'solo',100,'p');
 const p=c.pieces[0];
 const run=(action:'turn'|'serve'|'eat',time:number)=>campAction(c,{action,id:'c',piece:'p'},'solo',time,'x');
 assert.equal(doneness(p,100),'crua');assert.throws(()=>run('eat',200));assert.throws(()=>run('turn',210));
 assert.equal(grillLabel(p,6100),'hora de virar');run('turn',6100);
 assert.equal(doneness(p,12100),'no ponto');assert.equal(doneness(p,35000),'queimada');
 run('serve',12100);
 const save=normalizeNeeds(JSON.parse(JSON.stringify({bag:{kit:1},camp:c})));
 assert.equal(doneness(save.camp!.pieces[0],70000),'no ponto');
 assert.equal(run('eat',70000).ate,'no ponto');assert.throws(()=>run('eat',70000));
});
test('Montagem exige espaço livre fora da pista',()=>{
 const road=nearestRoute(-310,0);
 assert.throws(()=>campSite(road.x,road.z,[]),/pista/);
 assert.throws(()=>campSite(-305,19,[{x:-304,z:19,r:1}]),/espaço/);
 assert.ok(Number.isFinite(campSite(-305,19,[]).y));
});
