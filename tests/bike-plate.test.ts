import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {plate} from '../src/license';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';
import {showBed} from '../src/pickup-bed';

test('the Saveiro keeps its own plate when loading unregistered race bikes',()=>{
 const truck=createBike('saveiro');
 try{
  for(const id of ['crf450r','yz450f'] as const){
   showBed(truck,[{id:'ktm450'},{id,registration:'ABC1D23',passenger:true}]);
   const plates=truck.root.getObjectsByProperty('name','Placa Mercosul');
   assert.equal(plates.length,1);
   assert.equal(plates[0],truck.licensePlate!.frame);
  }
 }finally{showBed(truck);disposeBike(truck)}
});

for(const {id} of vehicles)test(id+' uses the correct rear plate setup',()=>{
 const code=plate('test-owner',id),bike=createBike(id,code);
 try{
  if(['ktm450','yz450f','crf450r'].includes(id)){
   assert.equal(bike.licensePlate,undefined);
   assert.equal(bike.root.getObjectByName('Placa Mercosul'),undefined);
   assert.equal(bike.root.getObjectByName('Suporte da placa'),undefined);
   return;
  }
  assert.ok(bike.licensePlate);
  const {frame,panel}=bike.licensePlate;
  assert.equal(bike.licensePlate.code,code);
  assert.equal(frame.parent,bike.body);
  const added=['sahara','gsx750','caloi'].includes(id);
  assert.equal(frame.children.length,added?3:2);
  assert.equal(!!frame.getObjectByName('Suporte da placa'),added);
  assert.equal(bike.root.getObjectsByProperty('name','Placa Mercosul').length,1);
  bike.rider.visible=false;
  bike.root.updateMatrixWorld(true);
  const meshes:T.Mesh[]=[];
  bike.body.traverseVisible(m=>{if(m instanceof T.Mesh)meshes.push(m)});
  const normal=panel.getWorldDirection(new T.Vector3());
  assert.ok(normal.z<-.8&&(id==='saveiro'?Math.abs(normal.y)<1e-6:normal.y>0));
  const ray=new T.Raycaster();
  if(!added){
   // The frame is 14 mm thick. Its back must meet the stock tail.
   const stock=meshes.filter(m=>m.parent!==frame&&!bike.wheels[0].getObjectById(m.id));
   const contact=[[0,0],[0,-.06],[0,.05],[.03,-.03],[0,.08],[-.08,.08],[-.08,-.01]].some(([x,y])=>{
    ray.set(frame.localToWorld(new T.Vector3(x,y,.02)),normal.clone().negate());
    return ray.intersectObjects(stock,false)[0]?.distance<=.027;
   });
   assert.ok(contact,id+' frame must touch the original tail');
  }
  for(const name of ['Body_Placa-Mercosul-Moto.003','Body_vehicle_licenseplate','Body_logo','Body_motor.003']){
   if(id!=='twister'&&id!=='africaTwin')continue;
   const original=bike.body.getObjectByName(name) as T.Mesh;
   if(!original)continue;
   assert.ok(original.visible);
   const position=original.geometry.attributes.position;
   const matrix=frame.matrixWorld.clone().invert().multiply(original.matrixWorld);
   for(let i=0;i<position.count;i++){
    const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix);
    assert.ok(Math.abs(p.x)<.105&&Math.abs(p.y)<.087&&p.z<panel.position.z,id+' must cover '+name);
   }
  }
  for(const x of [-.075,0,.075])for(const y of [-.065,0,.065]){
   const point=panel.localToWorld(new T.Vector3(x,y,0));
   ray.set(point.addScaledVector(normal,.4),normal.clone().negate());
   const first=ray.intersectObjects(meshes,false)[0]?.object;
   assert.ok(first===panel,id+' blocked by '+first?.name+' at '+x+','+y);
  }
  const other=plate('another-owner',id);
  bike.licensePlate.setPlate(other);
  assert.equal(bike.licensePlate.code,other);
  assert.equal(frame,bike.licensePlate.frame);
 }finally{disposeBike(bike)}
});
