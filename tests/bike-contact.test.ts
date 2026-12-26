import test from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {BikeContact} from '../src/bike-contact';
import {vehicles,getVehicle} from '../src/vehicles';
import type {Obstacle} from '../src/obstacle';

function crossing(kind:'log'|'rock',radius:number,speed:number,lift=0,fps=60,offset=0){
 const ride=new Ride(()=>0);
 ride.spec=getVehicle('ktm450');ride.heading=0;ride.contact();
 const log=kind==='log',y=radius*(log?.78:.19);
 const obstacle:Obstacle={x:ride.x+offset,z:ride.z+2.1,r:1.5,halfX:log?1.3:radius,
  halfZ:log?radius:radius*1.18,floor:-.1,roof:y+radius*(log?1:.85),trail:{kind,radius,y}};
 let peak=0,air=false;
 for(let i=0;i<fps*4&&ride.z<obstacle.z+speed+2;i++){
  ride.speed=speed;
  if(lift&&ride.z<obstacle.z)ride.wheelie=lift;
  ride.step(1/fps,0,0,0,[obstacle]);
  peak=Math.max(peak,ride.y);
  air||=ride.airborne;
  if(ride.fallen||!ride.speed)break;
 }
 return {ride,peak,air,z:ride.z-obstacle.z};
}

for(const fps of [30,60,120]){
 test('small trail obstacles lift both axles without a collision at '+fps+' fps',()=>{
  for(const kind of ['rock','log'] as const)for(const speed of [3,8,16,28]){
   const {ride,peak,air,z}=crossing(kind,kind==='rock'?.38:.2,speed,0,fps);
   assert.ok(!ride.fallen&&z>2&&ride.takeImpact()===0,kind+' '+speed);
   assert.ok(peak>.1&&peak<.9&&Math.abs(ride.y)<.03);
   if(speed>=16)assert.ok(air);
  }
 });
 test('large rock requires lift and still catches a fast rear tyre at '+fps+' fps',()=>{
  const stop=crossing('rock',.55,5,0,fps);
  assert.ok(stop.z<0&&!stop.ride.fallen&&stop.ride.speed===0);
  const clear=crossing('rock',.55,6,.55,fps);
  assert.ok(clear.z>2&&!clear.ride.fallen&&clear.peak>.3);
  for(const lift of [0,.55])assert.equal(crossing('rock',.55,14,lift,fps).ride.crash?.kind,'collision');
 });
}
test('KTM clears a boulder beside the tread even inside the old handlebar margin',()=>{
 const {ride,z,peak}=crossing('rock',.55,15,0,60,.64);
 assert.ok(z>2&&!ride.fallen&&peak===0);
});
test('all models resolve a thin wall at tyre contact in either direction',()=>{
 const contact=new BikeContact();
 for(const spec of vehicles)for(const sign of [-1,1]){
  contact.reset(0,spec,0);
  contact.check({x:0,z:sign*3,r:1.1,halfX:1,halfZ:.01},0,0,0,0,sign*5,50,spec,0,0);
  const distance=5*contact.time;
  assert.ok(Math.abs(2.99-distance-spec.wheelbase/2-spec.wheelRadius)<.05,spec.id);
  assert.ok(contact.closing>49);
 }
});
test('KTM wheel has a narrow footprint and clears a low obstacle when raised',()=>{
 const spec=getVehicle('ktm450'),contact=new BikeContact();
 for(const lift of [0,.55])for(const x of [0,.09]){
  contact.reset(0,spec,0);
  contact.check({x,z:1.4,r:.02,roof:.4},0,0,0,0,.6,5,spec,0,lift);
  assert.equal(contact.time<=1,x===0&&lift===0);
 }
});
