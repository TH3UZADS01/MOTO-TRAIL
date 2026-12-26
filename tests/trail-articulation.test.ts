import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';

test('Tiger filler cap and outer ring stay on the tank through full steering travel',()=>{
 const bike=createBike('tiger800');
 try{
  bike.root.updateMatrixWorld(true);
  for(const name of ['Body_FuelCap','Body_FuelCapRing']){
   const cap=bike.body.getObjectByName(name);
   assert.ok(cap instanceof Mesh && cap.parent===bike.body);
   const rest=cap.matrixWorld.clone();
   for(const angle of [-.5,.5]){
    bike.setSteering(angle);
    bike.root.updateMatrixWorld(true);
    assert.ok(cap.matrixWorld.equals(rest));
   }
  }
  bike.setSteering(0);
  bike.steering.traverse(mesh=>{
   if(!(mesh instanceof Mesh))return;
   const p=mesh.geometry.attributes.position;
   const v=new Vector3();
   for(let i=0;i<p.count;i++){
    mesh.localToWorld(v.fromBufferAttribute(p,i));
    assert.ok(Math.abs(v.x)>.061||v.z>.206||v.y<1.13||v.y>1.153,mesh.name);
   }
  });
 }finally{disposeBike(bike)}
});

test('XT chain follows the swingarm but does not rotate with the rear sprocket',()=>{
 const bike=createBike('xt660r');
 try{
  const chain=bike.body.getObjectByName('RearSuspension_Chain');
  assert.ok(chain instanceof Mesh);
  const rear=bike.wheels[0];
  const bounds=chain.geometry.boundingBox!;
  assert.ok(bounds.min.z<rear.position.z-.11&&bounds.max.z>-.12);
  const metal=rear.getObjectByName('RearWheel_Metal');
  assert.ok(metal instanceof Mesh);
  const p=metal.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   if(p.getX(i)>.076)assert.ok(p.getZ(i)<.12,'chain link still in wheel');
  }
  const axle=rear.position.clone();
  for(const compression of [0,.06,-.035]){
   bike.setSuspension(0,compression);
   bike.root.updateMatrixWorld(true);
   const rest=chain.matrixWorld.clone(),wheel=metal.matrixWorld.clone();
   bike.roll(.5,false);
   bike.root.updateMatrixWorld(true);
   assert.ok(!metal.matrixWorld.equals(wheel));
   assert.ok(chain.matrixWorld.equals(rest));
   assert.ok(chain.localToWorld(axle.clone()).distanceTo(rear.getWorldPosition(new Vector3()))<1e-6);
  }
 }finally{disposeBike(bike)}
});
