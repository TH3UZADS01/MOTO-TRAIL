import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Powertrain} from '../src/powertrain';
import {Ride} from '../src/riding';
import {routes} from '../src/terrain';
import {getVehicle} from '../src/vehicles';

test('CG 150 Titan reproduces Honda stock engine and transmission figures',()=>{
 const cg=getVehicle('cg150');
 const engine=new Powertrain();
 const torque=engine.torqueAtRpm(6500,cg)/9.80665;
 const power=engine.torqueAtRpm(8000,cg)*2*Math.PI*8000/60/735.49875;
 assert.ok(Math.abs(torque-1.35)<.001);
 assert.ok(Math.abs(power-14.2)<.001);
 assert.deepEqual(cg.gearRatios,[2.785,1.789,1.350,1.090,.937]);
 assert.equal(cg.finalDrive,3.350*2.687);
 assert.equal(cg.peakPowerRpm,8000);
});

test('stock CG 150 accelerates progressively and gains speed with the rider tucked',()=>{
 const cg=getVehicle('cg150');
 const road=routes.find(route=>route.id==='rodovia-poente')!;
 const {x,z}=road.points[400];
 function run(tuck:number){
  const ride=new Ride();
  ride.spec=cg;
  ride.sampleGround=()=>0;
  ride.sampleContact=()=> 'asfalto';
  ride.x=x;
  ride.z=z;
  ride.contact();
  let time100=0,timeToCut=0;
  for(let tick=1;tick<=60*65;tick++){
   ride.x=x;
   ride.z=z;
   ride.step(1/60,1,0,0,[],false,tuck,true);
   if(!time100&&ride.speed*3.6>=100)time100=tick/60;
   if(ride.gear===5&&ride.engine.limiting){timeToCut=tick/60;break}
  }
  assert.equal(ride.fallen,false);
  assert.equal(ride.gear,5);
  assert.ok(timeToCut>time100);
  assert.ok(Math.abs(ride.engine.rpm-9500)<1e-6);
  assert.ok(ride.speed*3.6>131&&ride.speed*3.6<132);
  return {timeToCut,time100};
 }
 const upright=run(0);
 const tucked=run(1);
 assert.ok(upright.time100>=11&&upright.time100<=15,`0–100 km/h: ${upright.time100}s`);
 assert.ok(tucked.timeToCut<upright.timeToCut);
 assert.ok(tucked.time100>0&&tucked.time100<upright.time100);
});

test('CG 150 brakes harder than Pop from equal speed',()=>{
 // Subtract free coasting to isolate brake force from each bike's drag.
 const afterStep=(id:'cg150'|'pop',brake:number)=>{
  const ride=new Ride(()=>0);ride.spec=getVehicle(id);ride.speed=20;ride.engine.stop();
  ride.sampleContact=()=> 'asfalto';ride.contact();ride.step(1/60,0,brake,0,[]);return ride.speed;
 };
 const brakingLoss=(id:'cg150'|'pop')=>afterStep(id,0)-afterStep(id,1);
 assert.ok(brakingLoss('cg150')>brakingLoss('pop'));assert.ok(getVehicle('cg150').stability!>1);
});
