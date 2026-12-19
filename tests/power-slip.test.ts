import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {getVehicle,type VehicleId} from '../src/vehicles';

function launch(id:VehicleId,surface:'terra'|'asfalto',throttle=1){
 const ride=new Ride(()=>0);
 ride.spec=getVehicle(id);
 ride.x=-310;ride.z=0;ride.heading=0;ride.gear=1;
 ride.sampleContact=()=>surface;
 ride.contact();
 let lift=0,slide=0,spin=0,offset=0;
 for(let i=0;i<240;i++){
  ride.step(1/60,throttle,0,0,[]);
  lift=Math.max(lift,ride.wheelie);
  slide=Math.max(slide,Math.abs(ride.drift.slip));
  spin=Math.max(spin,ride.rearContact.slipRatio);
  offset=Math.max(offset,Math.abs(ride.x+310));
 }
 assert.ok(!ride.fallen);
 return {ride,lift,slide,spin,offset};
}

test('power alone lifts the front on asphalt only with sufficient drive torque',()=>{
 for(const id of ['gsx750','ktm450','r1200gs','africaTwin'] as const){
  const full=launch(id,'asfalto');
  assert.ok(full.lift>.1&&full.lift<.65,id);
  assert.equal(full.slide,0);
  assert.equal(launch(id,'asfalto',.4).lift,0);
 }
 for(const id of ['pop','cg150'] as const)assert.equal(launch(id,'asfalto').lift,0);
});

test('loose ground turns excess drive into recoverable wheelspin and lateral motion',()=>{
 for(const id of ['gsx750','ktm450'] as const){
  const {ride,slide,spin,lift,offset}=launch(id,'terra');
  assert.ok(spin>.2&&slide>.06&&slide<=.32&&offset>.02,id);
  assert.equal(lift,0);
  assert.equal(launch(id,'terra',.4).slide,0);
  for(let i=0;i<60;i++)ride.step(1/60,0,0,0,[]);
  assert.ok(Math.abs(ride.drift.slip)<.001);
 }
});
