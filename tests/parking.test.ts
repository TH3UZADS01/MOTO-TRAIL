import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {move,lots,occupants,fee,type Fleet} from '../src/parking.mjs';
import {createBike,disposeBike} from '../src/vehicle-models';
import {applyBikePose} from '../src/bike-pose';
import {vehicles} from '../src/vehicles';
import {validateCareer} from '../src/save-schema';
import {initial} from '../src/finance';

test('solo: both beach bays, vacancy on departure, return, transfer and storage',()=>{
 const p:Fleet={name:'Ana',owner:'a',list:[],active:null};
 const [a,b]=lots[6],dest=lots[0][0];
 const apply=(request:Parameters<typeof move>[3],at=a)=>Object.assign(p,move([p],'a',at,request));
 apply({action:'draw',home:6,id:'pop'});
 apply({action:'draw',home:6,id:'ktm450'});
 assert.deepEqual(p.list.map(v=>v.slot),[0,1]);
 assert.throws(()=>apply({action:'draw',home:6,id:'cg150'}),/Garagem ocupada/);
 assert.throws(()=>apply({action:'draw',home:0,id:'pop'},dest));
 apply({action:'take',home:6,id:'ktm450'},b);
 assert.ok(occupants(6,[p]).every(Boolean));
 p.active!.x+=4;
 assert.equal(occupants(6,[p])[1],undefined);
 p.active!.x-=4;
 apply({action:'park',home:6,id:'ktm450'},b);
 const before=structuredClone(p.list);
 assert.throws(()=>apply({action:'transport',home:0,id:'pop',fee:0},dest));
 assert.deepEqual(p.list,before);
 const cost=fee(a,dest);
 assert.equal(apply({action:'transport',home:0,id:'pop',fee:cost},dest).charge,cost);
 assert.throws(()=>apply({action:'transport',home:0,id:'pop',fee:cost},dest));
 assert.equal(p.list.length,2);
 const finance=initial({});
 finance.parking={list:p.list,stored:true};
 const saved=validateCareer({owned:['pop','ktm450'],homes:[6],finance});
 assert.deepEqual(saved.finance!.parking!.list.map(v=>[v.id,v.home,v.slot]),[['ktm450',6,1],['pop',0,0]]);
 apply({action:'store',home:0,id:'pop'},dest);
 assert.equal(p.list.length,1);
});
test('every parked model rests on the stand and retracts it for riding',()=>{
 for(const spec of vehicles){
  const b=createBike(spec.id);
  applyBikePose(b,0,0,0,0,0,0,spec.wheelbase,false,0,1);
  assert.ok(b.stand.visible,spec.id);
  b.root.updateMatrixWorld(true);
  const pad=new T.Box3().setFromObject(b.stand.children[1],true);
  assert.ok(Math.abs(pad.min.y)<.001,spec.id+' stand '+pad.min.y);
  for(const wheel of b.wheels){
   const bottom=new T.Box3().setFromObject(wheel,true).min.y;
   assert.ok(Math.abs(bottom)<.001,spec.id+' tyre '+bottom);
  }
  applyBikePose(b,0,0,0);
  assert.equal(b.stand.visible,false);
  disposeBike(b);
 }
});
