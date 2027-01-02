import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {Ignition} from '../src/ignition';
import {beamIndicator,bindInstruments,instrumentReading} from '../src/instruments';
import {createBike,disposeBike} from '../src/vehicle-models';
import {RESERVE_RATIO} from '../src/fuel';

test('Tiger 660: reserva e farol baixo/alto são independentes mesmo com as mesmas barras',()=>{
 const body=new T.Group(),glass=new T.Mesh();
 glass.name='Body_Display';body.add(glass);
 const update=bindInstruments('tiger660',body,new T.Group());
 const lamps=new Map<number,string>();
 let x=0;
 const context={
  fillStyle:'',arc(left:number){x=left},fill(){lamps.set(x,this.fillStyle)},
  resetTransform(){},setTransform(){},fillRect(){},fillText(){},beginPath(){},stroke(){},
  save(){},restore(){},translate(){},transform(){},moveTo(){},lineTo(){}
 };
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 const path=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}});
 Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {}});
 try{
  for(const fuel of [.21,.19,0,.2])for(const [on,high,color] of [
   [false,false,'#101519'],[true,false,'#63ed79'],[true,true,'#378fff'],[false,true,'#101519']
  ] as const){
   update(1,10,3000,2,beamIndicator('tiger660',on,high),0,fuel<RESERVE_RATIO,fuel,12,0,on);
   assert.equal(lamps.get(94),fuel<.2?'#ffaa16':'#101519');
   assert.equal(lamps.get(546),color);
  }
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document');
  if(path)Object.defineProperty(globalThis,'Path2D',path);else Reflect.deleteProperty(globalThis,'Path2D');
  glass.material.dispose();glass.geometry.dispose();
 }
});

test('cluster follows HUD units, neutral, gear changes and rolling with engine off',()=>{
 assert.deepEqual(instrumentReading(0,1400,0),{kmh:0,rpm:1400,gear:'N'});
 assert.deepEqual(instrumentReading(20,6255,3),{kmh:72,rpm:6300,gear:'3'});
 assert.deepEqual(instrumentReading(20,4832,4),{kmh:72,rpm:4800,gear:'4'});
 assert.deepEqual(instrumentReading(-1,0,0),{kmh:4,rpm:0,gear:'N'});
});

test('Pop shows only the speed scale and three lamps, independent of RPM',()=>{
 const body=new T.Group();
 const update=bindInstruments('pop',body,new T.Group());
 const face=body.getObjectByName('Instrument') as T.Mesh<T.ShapeGeometry,T.MeshBasicMaterial>;
 const labels:string[]=[],fills:string[]=[],angles:number[]=[];
 const context={
  fillStyle:'',beginPath(){},arc(){},save(){},restore(){},translate(){},fillRect(){},
  strokeRect(){},scale(){},stroke(){},moveTo(){},lineTo(){},closePath(){},bezierCurveTo(){},
  fill(){fills.push(this.fillStyle)},rotate(a:number){angles.push(a)},
  fillText(value:string){labels.push(value)}
 };
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>context})
 }});
 try{
  update(1,10,4000,0);
  assert.deepEqual(labels,['0','20','40','60','80','100','km/h','N']);
  assert.ok(Math.abs(angles.at(-1)!-Math.PI*1.3048)<1e-10);
  const off='#272a30';
  assert.deepEqual(fills.slice(-3),['#009c55',off,off]);
  update(1,10,4000,1);
  assert.deepEqual(fills.slice(-3),[off,off,off]);
  labels.length=0;
  update(1,10,6000,2);
  assert.deepEqual(labels,[]);
  update(1,10,6000,2,beamIndicator('pop',true,false));
  assert.deepEqual(fills.slice(-3),[off,'#016aff',off]);
  update(1,10,6000,2,beamIndicator('pop',false,true));
  assert.deepEqual(fills.slice(-3),[off,off,off]);
  update(1,10,6000,2,beamIndicator('pop',true,true));
  assert.deepEqual(fills.slice(-3),[off,'#016aff',off]);
  assert.equal(beamIndicator('urban',true,false),false);
  assert.equal(beamIndicator('urban',true,true),true);
  update(1,10,6000,2,true,0,true);
  assert.deepEqual(fills.slice(-3),[off,'#016aff','#e57900']);
  update(0,10,6000,0,true,0,true);
  assert.deepEqual(fills.slice(-3),[off,off,off]);
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
  face.geometry.dispose();face.material.dispose();
 }
});

test('Cub keeps neutral and each gear centered inside the speedometer',()=>{
 const bars=new T.Group();
 const update=bindInstruments('cub',new T.Group(),bars);
 const face=bars.getObjectByName('Instrument') as T.Mesh<T.CircleGeometry,T.MeshBasicMaterial>;
 const center:string[]=[];
 const context={
  beginPath(){},arc(){},fill(){},save(){},restore(){},translate(){},rotate(){},fillRect(){},
  fillText(value:string,x:number,y:number){if(x===256&&y===256)center.push(value)}
 };
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>context})
 }});
 try{
  for(let gear=0;gear<=4;gear++)update(1,10,3000,gear);
  update(0,10,3000,4);
  assert.deepEqual(center,['N','1','2','3','4']);
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
  face.geometry.dispose();face.material.dispose();
 }
});

test('LCD refreshes on a gear or RPM change at constant speed and blanks with the key off',()=>{
 const body=new T.Group(),bars=new T.Group();
 body.add(bars);
 const update=bindInstruments('sahara',body,bars);
 const screen=body.getObjectByName('Instrument') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 const labels:string[]=[];
 const context={fillRect(){},fillText(value:string){labels.push(value)}};
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>context})
 }});
 try{
  update(1,20,5000,3);
  assert.deepEqual(labels,['72','km/h','3','5000 RPM']);
  labels.length=0;
  update(.4,20,5000,3);
  assert.deepEqual(labels,[]);
  update(1,20,5000,4);
  assert.ok(labels.includes('4'));
  update(1,20,4200,4);
  assert.ok(labels.includes('4200 RPM'));
  update(0,20,4200,4);
  assert.ok(screen.material.color.r<.01);
  update(1,20,4200,4);
  assert.equal(screen.material.color.r,1);
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
  screen.material.dispose();screen.geometry.dispose();
 }
});

test('KTM keeps the original bars without a dashboard',()=>{
 const bike=createBike('ktm450');
 bike.instruments(1,0);
 assert.equal(bike.body.getObjectByName('Instrument'),undefined);
 disposeBike(bike);
});

test('XT display follows key contact before cranking and goes dark on removal',()=>{
 const bike=createBike('xt660r'),key=new Ignition();
 const display=(bike.steering.getObjectByName('Steering_ID42') as T.Mesh).material as T.MeshStandardMaterial;
 function frame(held=false){
  key.update(.01,held,false);
  bike.instruments(key.inserted?1:0,0);
  return display.emissiveIntensity;
 }
 assert.equal(frame(true),0);
 for(let i=0;i<60;i++)assert.equal(frame(),0);
 for(let i=0;i<90;i++)frame();
 const lit=frame();
 assert.ok(lit>0);
 bike.instruments(.4,0);
 assert.ok(display.emissiveIntensity>0&&display.emissiveIntensity<lit);
 assert.equal(frame(true),lit);
 for(let i=0;i<80;i++)frame();
 assert.equal(frame(),0);
 disposeBike(bike);
});

test('Tiger Sport display uses the recessed glass and stays fixed when steering',()=>{
 const b=createBike('tiger660');
 try{
  const screen=b.body.getObjectByName('Instrument') as T.Mesh;
  assert.equal(screen.parent,b.body);
  assert.equal(screen.geometry.index!.count,29*3);
  const p=screen.geometry.attributes.position,uv=screen.geometry.attributes.uv;
  for(let i=0;i<p.count;i++){
   const depth=.866*p.getZ(i)-.5*p.getY(i);
   assert.ok(Math.abs(depth+.062)<.003,String(depth));
   assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1);
  }
  b.root.updateMatrixWorld(true);
  const rest=screen.matrixWorld.clone();
  b.setSteering(.38);
  b.root.updateMatrixWorld(true);
  assert.ok(screen.matrixWorld.equals(rest));
 }finally{disposeBike(b)}
});
