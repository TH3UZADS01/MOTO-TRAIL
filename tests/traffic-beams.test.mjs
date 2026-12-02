import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TrafficSimulation} from '../server/traffic-core.mjs';

const vehicle=(z,heading=0)=>({x:0,y:0,z,heading,speed:14});
function scene(...cars){
 const simulation=Object.create(TrafficSimulation.prototype);
 simulation.cars=cars;
 return (players,time)=>simulation.updateBeams(players,time);
}

test('only the approaching high-beam rider triggers repeated courtesy flashes until dimming or passing',()=>{
 const car=vehicle(0),step=scene(car),bike={...vehicle(85,Math.PI),highBeam:true};
 const players=[vehicle(-30),bike];
 for(const [time,mode] of [[1000,0],[1500,2],[1850,0],[3000,2],[3400,0],[4500,2]]){
  step(players,time);assert.equal(car.beamMode,mode);
 }
 bike.highBeam=false;step(players,4510);assert.equal(car.beamMode,0);
 step(players,6050);assert.equal(car.beamMode,0);
 bike.highBeam=true;step(players,6100);step(players,6600);assert.equal(car.beamMode,2);
 bike.z=-10;step(players,6610);assert.equal(car.beamMode,1);
 bike.z=90;bike.highBeam=false;step(players,12200);step(players,12700);assert.equal(car.beamMode,0);
});

test('following, oncoming traffic, grade separation and release margin',()=>{
 const a=vehicle(0),b=vehicle(50),step=scene(a,b);
 step([],0);assert.equal(a.beamMode,0);assert.equal(b.beamMode,1);
 b.z=75;step([],100);assert.equal(a.beamMode,0);
 b.z=90;step([],200);assert.equal(a.beamMode,1);
 b.heading=Math.PI;step([],300);assert.equal(a.beamMode,0);assert.equal(b.beamMode,0);
 b.y=12;step([],400);assert.equal(a.beamMode,1);
 step([vehicle(45)],500);assert.equal(a.beamMode,0);
 step([{...vehicle(45),x:25}],600);assert.equal(a.beamMode,1);
});
