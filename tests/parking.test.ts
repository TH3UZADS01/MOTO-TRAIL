import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {move,lots,occupants,fee,type Fleet} from '../src/parking.mjs';
import {createBike,disposeBike} from '../src/vehicle-models';
import {disableBikeLights,hideVehicle} from '../src/parked-bikes';
import {applyBikePose} from '../src/bike-pose';
import {vehicles} from '../src/vehicles';
import {validateCareer} from '../src/save-schema';
import {initial} from '../src/finance';
import {garageMenu} from '../src/garage-menu';
import type {Career} from '../src/career';

test('garage menu offers a swap and storage immediately after drawing the only bike in a bay',async()=>{
 const p:Fleet={name:'Ana',owner:'a',list:[],active:null};
 const state={owned:['pop','ktm450']} as Career;
 const buttons=new Map<string,()=>void>();
 function render(){
  buttons.clear();
  garageMenu({players:()=>[p],owner:()=>p.owner,run:async r=>{
   Object.assign(p,move([p],p.owner,lots[0][0],r));
  }},0,String,state,()=>{},(label,click)=>{
   buttons.set(label,click);
   return {after(){}} as HTMLButtonElement;
  },render);
 }
 render();
 buttons.get('Puxar moto')!();
 await Promise.resolve();
 assert.equal(p.list[0].id,'ktm450');
 assert.ok(buttons.has('Guardar moto'));
 buttons.get('Trocar moto')!();
 const choice=[...buttons.keys()].find(k=>k.startsWith('Trocar por '))!;
 buttons.get(choice)!();
 await Promise.resolve();
 assert.deepEqual(p.list.map(v=>[v.id,v.slot]),[['pop',0]]);
 buttons.get('Guardar moto')!();
 await Promise.resolve();
 assert.equal(p.list.length,0);
 assert.ok(buttons.has('Puxar moto'));
});

test('swap preserves the other beach bay and rejects stale, distant and duplicate bikes',()=>{
 const [a,b]=lots[6];
 const p:Fleet={name:'Ana',owner:'a',list:[{...a,id:'pop'},{...b,id:'cg150'}],active:null};
 const swap={action:'swap',id:'ktm450',replace:'cg150',home:6} as const;
 assert.throws(()=>move([p],'a',a,{...swap,id:'pop'}));
 Object.assign(p,move([p],'a',a,swap));
 assert.equal(p.list[0].id,'pop');
 assert.equal(p.list[1].slot,1);
 assert.throws(()=>move([p],'a',a,swap));
 p.active={...a,x:a.x+9,id:'cg150'};
 const store={action:'store',id:'cg150',home:6} as const;
 assert.throws(()=>move([p],'a',a,store));
 p.active.x=a.x+5;
 assert.equal(move([p],'a',a,store).active,null);
 assert.throws(()=>move([p],'a',a,{...swap,id:'twister'}),/Garagem ocupada/);
});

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
test('parking keeps local lights in the render pass without lighting the garage',()=>{
 const bike=createBike('cg150');
 const {light}=bike.headlight, mount=light.parent;
 const visibleLights=()=>{
  const lights:T.Light[]=[];
  bike.root.traverseVisible(o=>{if(o instanceof T.Light)lights.push(o)});
  return lights;
 };
 const before=visibleLights();
 assert.equal(before.length,2);
 bike.headlight.update(1,true);
 bike.brakeLight.update(1,1);
 for(let i=0;i<2;i++){
  hideVehicle(bike,true);
  assert.deepEqual(visibleLights().map(l=>l.id).sort(),before.map(l=>l.id).sort());
  assert.ok(before.every(l=>l.intensity===0));
 }
 hideVehicle(bike,false);
 assert.equal(light.parent,mount);
 assert.equal(light.target.parent,mount);
 bike.headlight.update(1,true);
 assert.ok(light.intensity>0);
 disableBikeLights(bike);
 hideVehicle(bike,true);
 hideVehicle(bike,false);
 assert.equal(visibleLights().length,0);
 disposeBike(bike);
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
  hideVehicle(b,true);
  assert.equal(b.stand.visible,false,spec.id+' stored');
  assert.equal(b.rider.visible,true);
  applyBikePose(b,0,0,0);
  hideVehicle(b,false);
  assert.equal(b.stand.visible,false);
  disposeBike(b);
 }
});
