import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capacities} from '../src/fuel';
import {Ride} from '../src/riding';
import {getVehicle} from '../src/vehicles';
import model from '../src/assets/ml125-model.json';
import * as T from 'three';
import {bindInstruments} from '../src/instruments';
import {createBike,disposeBike} from '../src/vehicle-models';

test('stock dials, odometer and lamps refresh independently without a generic overlay',()=>{
 const bars=new T.Group(),angles:number[]=[],labels:string[]=[];
 const faces=[1,2,3].map(i=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial());
  mesh.name='Steering_PAINEL_'+i;
  mesh.material.map=new T.Texture({width:361,height:361} as HTMLImageElement);
  bars.add(mesh);
  return mesh.material;
 });
 const ctx={
  drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(361*361*4)}),putImageData(){},
  save(){},restore(){},translate(){},scale(){},rotate(a:number){angles.push(a)},
  beginPath(){},moveTo(){},lineTo(){},fill(){},arc(){},fillRect(){},fillText(s:string){labels.push(s)}
 };
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}});
 try{
  const update=bindInstruments('urban',new T.Group(),bars);
  update(1,0,1500,0,false,1234);
  assert.equal(bars.children.length,3);
  assert.deepEqual(angles,[-.16,.35]);
  assert.equal(labels[0],'001234');
  const revisions=()=>faces.map(m=>m.map!.version);
  const [tach,speed,lights]=revisions();
  update(.4,0,1500,0,false,1234);
  assert.deepEqual(revisions(),[tach,speed,lights]);
  update(1,0,8000,1,false,1234);
  assert.deepEqual(revisions(),[tach+1,speed,lights+1]);
  update(1,80/3.6,8000,1,true,1234.2);
  assert.deepEqual(revisions(),[tach+1,speed+1,lights+2]);
  assert.deepEqual(angles.slice(-2),[-2.45,-1.86]);
  assert.equal(labels.at(-1),'2');
  update(0,0,0,0,false,1234.2);
  assert.ok(faces.every(m=>m.emissiveIntensity===0));
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
 }
});

test('ML has only the two moving levers, with no second chrome blade at either grip',()=>{
 const bike=createBike('urban');
 try{
  assert.equal(bike.levers.length,2);
  const chrome=bike.steering.getObjectByName('Steering_CROMADO') as T.Mesh;
  const {index,attributes:{position:p}}=chrome.geometry;
  let tube=false;
  for(let i=0;i<index!.count;i+=3){
   const a=index!.getX(i),b=index!.getX(i+1),c=index!.getX(i+2);
   if(a===b&&b===c)continue;
   const x=Math.abs(p.getX(a)+p.getX(b)+p.getX(c))/3;
   const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3+.305;
   const y=(p.getY(a)+p.getY(b)+p.getY(c))/3+.9;
   if(x>.27&&y>1){
    assert.ok(z<.21,'static blade in front of grip');
    tube=true;
   }
  }
  assert.ok(tube);
 }finally{disposeBike(bike)}
});

test('ML bag sits on tank and the GPS clears both factory dials',()=>{
 const bike=createBike('urban');
 try{
  bike.applyStyle({kit:{tankBag:'on',gps:'on',guards:'on',barEnds:'pcx',baggage:'roll',topCase:'aluminium'}});
  bike.root.updateMatrixWorld(true);
  const bounds=(name:string)=>new T.Box3().setFromObject(bike.body.getObjectByName(name)!,true);
  const tank=bounds('Body_Paint'),bag=bounds('kit-tankBag');
  assert.ok(bag.min.y<tank.max.y && bag.max.y>tank.max.y+.08 && bag.min.y>tank.max.y-.04);
  const gps=bounds('kit-gps');
  assert.ok(gps.min.x>bounds('Steering_PAINEL_1').max.x);
  assert.ok(gps.max.x<.30);
  for(const turn of [-.55,0,.55]){
   bike.setSteering(turn);
   bike.root.updateMatrixWorld(true);
   for(const name of ['kit-gps','kit-guards','kit-pcx']){
    const point=new T.Vector3();
    bike.body.getObjectByName(name)!.traverseVisible(o=>{
     if(!(o instanceof T.Mesh))return;
     const p=o.geometry.attributes.position;
     for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      assert.ok(!bag.containsPoint(point),name+' touches the bag at '+turn);
     }
    });
   }
  }
 }finally{disposeBike(bike)}
});

test('ML 125 retains the urban garage slot and engine sound',()=>{
 const spec=getVehicle('urban');
 assert.match(spec.name,/Honda ML 125/);
 assert.deepEqual([spec.audio,spec.pitch,spec.filter],['engine',1.12,2300]);
 assert.equal(capacities.urban,12);
 assert.equal(spec.mass,110);
 const curve=spec.torqueCurve;
 assert.equal(Math.max(...curve.map(p=>p.torqueNm)),.94*9.80665);
 assert.equal(curve.find(p=>p.rpm===7500)?.torqueNm,.94*9.80665);
 assert.equal(spec.peakPowerRpm,9000);
 const power=curve.map(p=>p.rpm*p.torqueNm*Math.PI/30/735.49875);
 assert.ok(Math.abs(Math.max(...power)-11)<.01);
});

test('ML 125 reaches the specified speed range in each gear',()=>{
 const spec=getVehicle('urban'),ride=new Ride();
 assert.equal(spec.redlineRpm,10000);
 assert.equal(spec.gears,5);
 assert.deepEqual(spec.gearRatios,[2.769,1.882,1.4,1.13,.96]);
 [40,59,79,98,115].forEach((target,i)=>{
  const speed=ride.engine.speedAtRedline(spec,i+1)*3.6;
  assert.ok(Math.abs(speed-target)<1, String(speed));
 });
});

test('ML wheels, fork and swingarm have independent meshes',()=>{
 for(const name of ['Body','Steering','FrontSuspension','RearSuspension','FrontWheel','RearWheel']){
  const part=model.parts.find(p=>p.name===name);
  assert.ok(part?.meshes.length,name);
  for(const m of part.meshes){
   const count=Buffer.from(m.positions,'base64').length/12;
   assert.ok(count>0 && Buffer.from(m.normals,'base64').length===count*6);
   const indices=Buffer.from(m.indices,'base64');
   assert.ok(indices.length>0 && indices.length%12===0);
   for(let i=0;i<indices.length;i+=4)assert.ok(indices.readUInt32LE(i)<count);
  }
 }
});
