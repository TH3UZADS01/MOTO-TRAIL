import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {bikePrices} from '../src/career';
import {getVehicle} from '../src/vehicles';
import {lots,move,type Fleet} from '../src/parking.mjs';
import {showBed} from '../src/pickup-bed';
import {applyBikePose} from '../src/bike-pose';
import {Ride} from '../src/riding';

test('Saveiro: rodas, volante, pegada externa, marcha e reflexos',()=>{
 const truck=createBike('saveiro'),pickup=truck.pickup!,rig=truck.riderRig;
 try{
  assert.equal(bikePrices.saveiro,30000);
  assert.equal(getVehicle('saveiro').audio,'saveiro');
  const [rear,front]=truck.wheels;
  truck.setSteering(.4);truck.roll(.298,false);
  assert.ok(pickup.rim.rotation.z<0);
  for(const axle of [rear,front])for(const hub of axle.children.slice(0,2)){
   assert.equal(hub.children[0].rotation.x,1);
   assert.equal(hub.rotation.y>0,axle===front);
  }
  assert.ok(front.children[0].rotation.y>front.children[1].rotation.y);
  const update=(dt:number,gear:number)=>rig.update(12,.3,dt,true,0,0,false,0,0,false,undefined,0,false,0,0,0,gear);
  const atWheel=(side:number)=>{
   const hand=rig.limbs.find(l=>l.side===side)!.hand;
   const p=pickup.rim.worldToLocal(hand.getWorldPosition(new T.Vector3()));
   return p.distanceTo(new T.Vector3(.17*side,.028,-.009))<.002;
  };
  update(1,2);assert.ok(atWheel(1)&&atWheel(-1));
  update(.24,3);assert.ok(atWheel(1)&&!atWheel(-1));
  truck.setSteering(-.32);update(.42,3);assert.ok(atWheel(1)&&atWheel(-1));
  assert.ok(pickup.rim.rotation.z>0&&front.children[0].rotation.y<0);
  assert.equal(truck.passengerSeat.position.x,-.331);
  assert.equal(truck.reflectMirrors(new T.Texture()),true);
  for(const name of ['Retrovisor esquerdo','Retrovisor direito','Retrovisor interno']){
   const glass=truck.body.getObjectByName(name) as T.Mesh;
   assert.ok(glass.geometry.attributes.position.count>60);
  }
  truck.instruments(1,24,4000,3,true,512,false,.7);
  truck.headlight!.update(1,true,true);assert.ok(truck.headlight!.light.intensity>0);
  applyBikePose(truck,0,0,0,1,0,0,2.752,false,0,1);
  assert.equal(truck.stand.visible,false);
  const before=new Set(truck.body.children);
  showBed(truck,[{id:'pop'},{id:'cub'}]);
  const pair=truck.body.children.filter(c=>!before.has(c));
  assert.equal(pair.length,2);
  assert.ok(pair[0].position.x>0&&pair[1].position.x<0);
  showBed(truck,[{id:'cub'}]);
  assert.equal(pair[0].parent,null);
  assert.equal(pair[1].position.x,0);
  assert.equal(pickup.gate.rotation.x,-Math.PI/2);
  showBed(truck);assert.equal(pickup.gate.rotation.x,0);
 }finally{disposeBike(truck)}
});

test('Saveiro entra na curva e centraliza com a caçamba vazia ou carregada',()=>{
 for(const cargo of [0,420])for(const side of [-1,1]){
  const r=new Ride();r.spec=getVehicle('saveiro');r.cargoLoad=cargo;
  const {x,z,heading}=r;
  const tick=(turn:number)=>{
   r.x=x;r.z=z;r.speed=10;r.step(1/60,0,0,turn,[]);
  };
  for(let i=0;i<60;i++)tick(side);
  assert.ok((r.heading-heading)*side>.55);
  assert.ok(r.handlebarAngle*side>0);
  for(let i=0;i<18;i++)tick(0);
  assert.ok(Math.abs(r.steer)<.2);
 }
});

test('Caçamba transporta uma moto da garagem ou estacionada, sem duplicar',()=>{
 const active={...lots[0][0],id:'saveiro' as const};
 const p:Fleet={owner:'solo',name:'Eu',active,list:[]};
 const run=(action:'load'|'unload')=>move([p],p.owner,active,{action,home:0,id:'pop'});
 assert.throws(()=>run('unload'));
 Object.assign(p,run('load'));
 assert.throws(()=>run('load'));
 active.z+=500;
 const unloaded=run('unload');
 assert.equal(unloaded.list.length,1);
 assert.equal(unloaded.list[0].id,'pop');
 assert.ok(Math.abs(Math.hypot(unloaded.list[0].x-active.x,unloaded.list[0].z-active.z)-3.7)<.001);
 p.bed=undefined;p.list=unloaded.list;
 assert.equal(run('load').list.length,0);
 active.z+=100;assert.throws(()=>run('load'));
});

test('Duas motos saem em qualquer ordem sem mover a Saveiro',()=>{
 for(const first of ['pop','cub'] as const){
  const active={...lots[0][0],id:'saveiro' as const};
  const p:Fleet={owner:'solo',name:'Eu',active,list:[]};
  const run=(action:'load'|'unload',id:'pop'|'cub'|'xj6')=>
   Object.assign(p,move([p],p.owner,active,{action,home:0,id}));
  run('load','pop');
  assert.throws(()=>run('load','pop'),/já está/);
  run('load','cub');
  assert.throws(()=>run('load','xj6'),/cheia/);
  active.z+=500;
  const second=first==='cub'?'pop':'cub';
  run('unload',first);
  assert.equal(p.bed?.[0].id,second);
  run('unload',second);
  assert.equal(p.bed,undefined);
  assert.deepEqual(p.list.map(v=>v.id),[first,second]);
  assert.ok(Math.abs(p.list[0].z-p.list[1].z)>2);
  run('load',second);
  run('load',first);
  assert.equal(p.list.length,0);
 }
});

test('Passageiro entra e sai pela direita mesmo com a moto longe ou na caçamba',async()=>{
 const {CabinPassenger}=await import('../src/cabin-passenger');
 const truck=createBike('saveiro'),guest=createBike('pop');
 try{
  truck.root.position.set(-276,8,78);
  truck.root.rotation.y=1.37;
  guest.root.position.set(800,14,-620);
  guest.root.rotation.y=-.8;
  const [left,right]=truck.pickup!.doors;
  const outside=truck.root.localToWorld(new T.Vector3(-1.26,0,-.38));
  const seat=truck.passengerSeat.getWorldPosition(new T.Vector3());
  const position=()=>guest.rider.getWorldPosition(new T.Vector3());
  for(const carrying of [false,true]){
   const animation=new CabinPassenger();
   const walker=carrying?truck.root.localToWorld(new T.Vector3(1.3,0,.1)):outside;
   let opened=false;
   for(let i=0;i<330;i++){
    truck.riderRig.update(0,0,1/60);
    guest.riderRig.update(0,0,1/60);
    assert.ok(animation.pose(1/60,guest.riderRig,'host',truck,walker,carrying));
    assert.equal(left.hinge.rotation.y,0);
    if(right.hinge.rotation.y>.9)opened=true;
    if(carrying&&i===45){
     const p=truck.root.worldToLocal(position());
     assert.ok(Math.abs(p.x)>1||Math.abs(p.z)>2.3);
    }
   }
   assert.ok(opened);
   assert.ok(position().distanceTo(seat)<.001);
   assert.ok(Math.abs(right.hinge.rotation.y)<.001);
   assert.equal(guest.riderRig.head.visible,!carrying);
   let previous=position();
   // Delivery moves the bike between rendered frames, before the next rider pose.
   if(carrying)guest.root.position.copy(truck.root.position);
   opened=false;
   for(let i=0;i<135;i++){
    truck.riderRig.update(0,0,1/60);
    guest.riderRig.update(0,0,1/60);
    if(!animation.pose(1/60,guest.riderRig,undefined,truck,outside))break;
    if(right.hinge.rotation.y>.9)opened=true;
    assert.ok(position().distanceTo(previous)<.07);
    previous=position();
   }
   assert.ok(opened);
   assert.equal(animation.driver,undefined);
   assert.ok(previous.distanceTo(outside)<.01);
   assert.ok(Math.abs(right.hinge.rotation.y)<.001);
  }
 }finally{disposeBike(guest);disposeBike(truck)}
});
