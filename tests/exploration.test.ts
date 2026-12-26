import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DISCOVERY_SOUND_DURATION,ExplorationProgress} from '../src/exploration';
import type {Place} from '../src/map-layout';
import {requireTravelDestination} from '../src/fast-travel';
import {mergeExplored,validateProgress} from '../src/save-schema';

const places:Place[]=[
 {name:'Vila do Ipê',x:0,z:0,kind:'village'},
 {name:'Mirante da Serra Azul',x:100,z:100,kind:'lookout'}
];
function makeStorage(){
 const values=new Map<string,string>();
 return {
  getItem:(key:string)=>values.get(key)??null,
  setItem:(key:string,value:string)=>{values.set(key,value)},
  values
 };
}

test('all places start undiscovered and discovery is recorded only once',()=>{
 const storage=makeStorage(),progress=new ExplorationProgress(places,storage);
 assert.deepEqual(progress.list().map(item=>item.discovered),[false,false]);
 assert.equal(progress.discover('Vila do Ipê'),true);
 assert.equal(progress.discover('Vila do Ipê'),false);
 assert.equal(progress.discover('local inexistente'),false);
 assert.equal(progress.discoveredCount,1);
 assert.equal(progress.totalCount,2);
 assert.deepEqual(JSON.parse(storage.values.get('explored-places-v2')!),['Vila do Ipê']);
});

test('discovered places persist and unknown stored names are ignored',()=>{
 const storage=makeStorage();
 storage.setItem('explored-places-v2',JSON.stringify(['Vila do Ipê','Vila removida','Vila do Ipê']));
 const progress=new ExplorationProgress(places,storage);
 assert.deepEqual(progress.list().map(item=>item.discovered),[true,false]);
 assert.equal(progress.discover('Mirante da Serra Azul'),true);
 const reloaded=new ExplorationProgress(places,storage);
 assert.deepEqual(reloaded.list().map(item=>item.discovered),[true,true]);
});

test('discovery effect is scheduled as an approximately three-second local sound',()=>{
 assert.equal(DISCOVERY_SOUND_DURATION,3);
});

test('a new map is empty and an anonymous marker persists without unlocking travel',()=>{
 const disk=makeStorage(),p=places[0];
 const progress=new ExplorationProgress(places,disk);
 assert.ok(places.every(site=>!progress.visible(site)));
 assert.throws(()=>requireTravelDestination(progress,p),/Descubra/);
 progress.visit(-401,0);
 assert.ok(!progress.visible(p));
 progress.visit(-400,0);
 const resumed=new ExplorationProgress(places,disk);
 assert.ok(resumed.visible(p)&&!resumed.known(p));
 assert.throws(()=>requireTravelDestination(resumed,p),/Descubra/);
 resumed.visit(-24,0);
 assert.equal(resumed.discoveredCount,0);
 assert.ok(resumed.visit(-23,0));
 requireTravelDestination(resumed,p);
 assert.throws(()=>requireTravelDestination(resumed,{...p,name:'Ponto marcado'}));
 assert.ok(!disk.values.get('explored-places-v2')!.includes('@seen:'+p.name));
});

test('legacy discoveries unlock nearby services once without changing the Cub counter',()=>{
 const disk=makeStorage(),shop={name:'Oficina',x:350,z:0},other={...shop,x:900};
 disk.setItem('explored-places-v2',JSON.stringify([places[0].name]));
 const progress=new ExplorationProgress(places,disk);
 progress.addServices([shop,other]);
 requireTravelDestination(progress,places[0]);
 requireTravelDestination(progress,shop);
 assert.ok(!progress.visible(other));
 assert.equal(progress.discoveredCount,1);
 progress.visit(900,0);
 requireTravelDestination(progress,other);
 assert.equal(progress.allPlacesDiscovered,false);
 assert.ok(progress.visit(100,100));
 assert.ok(progress.allPlacesDiscovered);
});

test('swept discovery skips teleports and reload never upgrades a nearby marker for free',()=>{
 const disk=makeStorage(),shop={name:'Loja',x:300,z:0};
 const p=new ExplorationProgress(places,disk);
 p.addServices([shop]);
 p.visit(-1000,0);p.visit(1000,0);
 assert.ok(!p.visible(places[0]));
 p.visit(-30,0);p.visit(30,0);
 assert.ok(p.known(places[0]));
 const reload=new ExplorationProgress(places,disk);
 reload.addServices([shop]);
 assert.ok(reload.visible(shop)&&!reload.known(shop));
});

test('save validation and reconciliation retain discoveries and retire redundant markers',()=>{
 const a=places[0].name,b=places[1].name;
 const merged=mergeExplored([a,'@seen:'+b],[b,'@seen:'+a,'@site:12,34']);
 assert.deepEqual(validateProgress({explored:merged}).explored,[a,b,'@site:12,34']);
});
