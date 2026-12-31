import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {getVehicle} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';
import {capacities} from '../src/fuel';
import {hideVehicle} from '../src/parked-bikes';
import {applyBikePose} from '../src/bike-pose';

for(const [id,tank] of [['yz450f',6.2],['crf450r',6.3]] as const){
 test(id+' uses the KTM bank, five gears, articulated wheels and no headlamp',()=>{
  const spec=getVehicle(id),bike=createBike(id);
  try{
   assert.equal(spec.audio,'ktm450');
   assert.equal(spec.gears,5);
   assert.equal(spec.gearRatios.length,spec.gears);
   assert.equal(capacities[id],tank);
   bike.applyStyle({kit:{lamp:'ice',screen:'clear'}});
   assert.equal(bike.headlight,undefined);
   assert.equal(bike.root.getObjectByProperty('type','SpotLight'),undefined);
   hideVehicle(bike,true);hideVehicle(bike,false);
   const [rear,front]=bike.wheels;
   const hub=(wheel:typeof rear)=>wheel.getWorldPosition(new Vector3());
   assert.ok(Math.abs(hub(front).z-hub(rear).z-spec.wheelbase)<.001);
   applyBikePose(bike,0,0,0,0,0,0,spec.wheelbase,false,0,1);
   bike.root.updateMatrixWorld(true);
   for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel,true).min.y)<.001);
   applyBikePose(bike,0,0,0);
   const before=hub(front);
   bike.setSuspension(.06,.04);
   assert.ok(hub(front).z<before.z&&hub(front).y>before.y);
   bike.roll(1,true);
   assert.ok(front.rotation.x>0&&rear.rotation.x===0);
  }finally{disposeBike(bike)}
 });
}
