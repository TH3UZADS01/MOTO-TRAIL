import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Box3,Mesh} from 'three';
import {createBike} from '../src/vehicle-models';
import {getVehicle} from '../src/vehicles';

test('Biz shares Pop and Cub audio and has its own four-speed transmission',()=>{
 const spec=getVehicle('biz');
 assert.equal(spec.id,'biz');
 assert.equal(spec.gears,4);
 for(const id of ['pop','cub'])assert.equal(spec.audio,getVehicle(id).audio);
});

test('Biz mirrors extend outward, follow steering and are replaced as a pair',()=>{
 const bike=createBike('biz');
 bike.root.updateMatrixWorld(true);
 const glass=bike.steering.getObjectByName('Steering_MirrorGlass') as Mesh;
 const shell=bike.steering.getObjectByName('Steering_Mirror') as Mesh;
 const box=new Box3().setFromObject(glass,true);
 assert.ok(box.min.x<-.29&&box.max.x>.29);
 assert.ok(box.max.z-box.min.z<.07);
 assert.equal(bike.headlight.lens.parent,bike.steering);
 for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel,true).min.y)<.003);
 bike.applyStyle({mirrors:'r1200gs'});
 for(const mesh of [glass,shell])assert.equal(mesh.geometry.drawRange.count,0);
 bike.applyStyle({});
 for(const mesh of [glass,shell])assert.ok(mesh.geometry.drawRange.count>0);
});
