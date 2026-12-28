import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {Ignition} from '../src/ignition';
import {createBike,disposeBike} from '../src/vehicle-models';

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
