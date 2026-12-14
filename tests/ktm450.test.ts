import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Vector3} from 'three';
import {createBike} from '../src/vehicle-models';
import {getVehicle} from '../src/vehicles';

test('KTM uses separate copies of the three temporary Sahara samples',()=>{
 const {audio}=getVehicle('ktm450');
 assert.equal(audio,'ktm450');
 for(const sound of ['idle','on-high','off-high']){
  const sample=(bank:string)=>readFileSync(new URL('../public/audio/'+bank+'-'+sound+'.wav',import.meta.url));
  assert.ok(sample(audio).equals(sample('sahara')));
 }
});

test('KTM wheels meet the ground, move with suspension and use the enduro wheelbase',()=>{
 const bike=createBike('ktm450');
 bike.root.updateMatrixWorld(true);
 const [rear,front]=bike.wheels;
 const center=(wheel:typeof rear)=>wheel.getWorldPosition(new Vector3());
 for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel).min.y)<.003);
 assert.ok(Math.abs(center(front).z-center(rear).z-getVehicle('ktm450').wheelbase)<.001);
 assert.equal(bike.headlight.lens.parent,bike.steering);
 assert.equal(bike.brakeLight.lens.name,'Body_TailLens');
 const before=center(front);
 bike.setSuspension(.06,.04);
 assert.ok(Math.abs(center(front).y-before.y-.06)<.001);
 assert.ok(center(front).z<before.z);
 assert.ok(center(rear).y>.37);
});
