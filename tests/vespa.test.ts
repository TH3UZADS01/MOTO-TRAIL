import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {getVehicle,economySpeed} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';

test('Vespa keeps the saved moped slot, mass, audio and economy',()=>{
 const spec=getVehicle('caloi');
 assert.equal(spec.name,'Vespa');
 assert.deepEqual([spec.mass,spec.audio,spec.pitch,spec.filter],[42,'moped',1,2600]);
 assert.equal(spec.maxSpeed,65/3.6);
 assert.equal(economySpeed(spec),57.5/3.6);
});

test('Vespa wheels rotate around their hubs and stay on the ground',()=>{
 const bike=createBike('caloi');
 try{
  for(const distance of [0,.19,.35]){
   bike.roll(distance,false);
   bike.root.updateMatrixWorld(true);
   for(const [i,wheel] of bike.wheels.entries()){
    const bounds=new Box3().setFromObject(wheel,true);
    const hub=wheel.getWorldPosition(new Vector3());
    assert.ok(Math.abs(bounds.min.y)<.004);
    assert.ok(Math.abs(hub.z-(i?.56:-.56))<.001);
    assert.ok(bounds.getCenter(new Vector3()).distanceTo(hub)<.01);
   }
  }
 }finally{disposeBike(bike)}
});

test('Vespa dial clears the GPS and stock mirror can be removed and restored',()=>{
 const bike=createBike('caloi');
 try{
  const mirror=bike.steering.getObjectByName('FactoryMirror')!;
  const dial=bike.steering.getObjectByName('Instrument')!;
  assert.equal(bike.levers.length,2);
  bike.applyStyle({mirrors:'none',kit:{gps:'on',guards:'on',tankBag:'on'}});
  assert.equal(mirror.visible,false);
  const gps=bike.steering.getObjectByName('kit-gps')!;
  for(const angle of [-.55,0,.55]){
   bike.setSteering(angle);
   bike.root.updateMatrixWorld(true);
   assert.ok(!new Box3().setFromObject(gps,true).intersectsBox(new Box3().setFromObject(dial,true)));
  }
  bike.applyStyle({});
  assert.equal(mirror.visible,true);
  assert.equal(gps.visible,false);
 }finally{disposeBike(bike)}
});
