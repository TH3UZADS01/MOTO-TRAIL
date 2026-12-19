import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {plate} from '../src/license';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';

for(const {id} of vehicles)test(id+' displays one readable rear plate attached to the chassis',()=>{
 const code=plate('test-owner',id),bike=createBike(id,code);
 try{
  const {frame,panel}=bike.licensePlate;
  assert.equal(bike.licensePlate.code,code);
  assert.equal(frame.parent,bike.body);
  assert.equal(bike.root.getObjectsByProperty('name','Placa Mercosul').length,1);
  bike.rider.visible=false;
  bike.root.updateMatrixWorld(true);
  const meshes:T.Mesh[]=[];
  bike.body.traverseVisible(m=>{if(m instanceof T.Mesh)meshes.push(m)});
  const normal=panel.getWorldDirection(new T.Vector3());
  assert.ok(normal.z<-.8&&normal.y>0);
  const ray=new T.Raycaster();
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
