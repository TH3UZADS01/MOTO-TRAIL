import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {capacity,weightLimit,factory} from '../src/career';
import {getVehicle} from '../src/vehicles';
test('Africa Twin uses its touring model, manual drivetrain and factory luggage',()=>{
 const spec=getVehicle('africaTwin'),bike=createBike(spec.id);
 try{
  assert.equal(spec.gears,6);assert.equal(spec.mass,226);
  const hubs=bike.wheels.map(w=>w.getWorldPosition(new Vector3()));
  assert.ok(Math.abs(hubs[1].z-hubs[0].z-1.575)<.001);
  assert.ok(bike.body.getObjectByName('Body_TailLens'));bike.headlight.update(1,true,true);
  bike.roll(1,false);assert.notEqual(bike.wheels[0].rotation.x,0);
  const gear=factory();
  assert.equal(capacity(gear,spec.id),58);const limit=weightLimit(gear,spec.id);
  gear.box=true;assert.equal(capacity(gear,spec.id),70);assert.ok(weightLimit(gear,spec.id)>limit);
 }finally{disposeBike(bike)}
});

test('Africa Twin stock grips clear the fork at maximum trail suspension compression',()=>{
 const bike=createBike('africaTwin');
 try{
  const sliders=bike.steering.getObjectByName('FrontSuspension')!;
  const grips=bike.steering.getObjectByName('Steering_grip')!;
  const caps=bike.steering.getObjectByName('UpperFork_gold')!;
  const gripBounds=new Box3().setFromObject(grips,true);
  const capHeight=new Box3().setFromObject(caps,true).max.y;
  bike.setSuspension(.135*1.15,0);
  assert.ok(new Box3().setFromObject(sliders,true).min.z-gripBounds.max.z>.10);
  assert.ok(Math.abs(gripBounds.min.y-capHeight-.068)<.002);
  assert.equal(new Box3().setFromObject(caps,true).max.y,capHeight);
 }finally{disposeBike(bike)}
});

test('Africa Twin crown and outer tubes turn with the bars while the sliders follow the axle',()=>{
 const bike=createBike('africaTwin');
 try{
  const upper=bike.steering.getObjectByName('UpperFork')!;
  const sliders=bike.steering.getObjectByName('FrontSuspension')!;
  const grips=bike.steering.getObjectByName('Steering_grip')!;
  assert.equal(upper.parent,bike.steering);
  assert.ok(upper.getObjectByName('UpperFork_gray80')); // Triple clamp
  assert.ok(upper.getObjectByName('UpperFork_gold.001')); // Outer tubes
  assert.equal(sliders.getObjectByName('FrontSuspension_gray80.002'),undefined); // Accessory crown
  const marker=new Vector3(.09,.04,.08);
  const relativeToGrip=()=>grips.worldToLocal(upper.localToWorld(marker.clone()));
  const fixed=relativeToGrip();
  for(const turn of [-.55,0,.55]){
   bike.setSteering(turn);
   bike.setSuspension(0,0);
   const axle=bike.wheels[1].getWorldPosition(new Vector3());
   const lower=sliders.getWorldPosition(new Vector3());
   for(const travel of [-.075,.08,.155]){
    bike.setSuspension(travel,0);
    assert.ok(relativeToGrip().distanceTo(fixed)<1e-7);
    const movement=bike.wheels[1].getWorldPosition(new Vector3()).sub(axle);
    assert.ok(movement.length()>=Math.abs(travel)-1e-7);
    assert.ok(sliders.getWorldPosition(new Vector3()).sub(lower).distanceTo(movement)<1e-7);
   }
  }
 }finally{disposeBike(bike)}
});


