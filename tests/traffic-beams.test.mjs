import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTrafficRoute,TrafficSimulation} from '../server/traffic-core.mjs';

const vehicle=(z,heading=0)=>({id:2,x:0,y:0,z,heading,speed:14,segment:0,offset:z});
const straight=[[0,0,0],[0,0,250],[300,0,250],[300,0,0]];
function scene(cars,lane=straight,sections=[]){
 const simulation=new TrafficSimulation(buildTrafficRoute({lane,sections}));
 simulation.cars=cars;
 return (players,time)=>simulation.updateBeams(players,time);
}

test('traffic flashes immediately and repeatedly for a wrong-way rider in its lane',()=>{
 const car=vehicle(0),step=scene([car]),bike={...vehicle(65,Math.PI),speed:0,highBeam:false};
 const players=[vehicle(-30),bike];
 for(const [time,mode] of [[1000,2],[1200,2],[1250,0],[1500,2],[1750,0],[2000,2]]){
  step(players,time);assert.equal(car.beamMode,mode);
 }
 Object.assign(bike,{x:3,z:40});step(players,2050);assert.equal(car.beamMode,0);
 Object.assign(bike,{x:0,heading:Math.PI/2});step(players,2060);assert.notEqual(car.beamMode,2);
 Object.assign(bike,{heading:0,speed:5});step(players,2070);assert.equal(car.beamMode,0);
 bike.speed=-1;step(players,2080);assert.equal(car.beamMode,2);
 bike.z=-10;step(players,2090);assert.equal(car.beamMode,1);
});

test('pedestrians and fallen riders do not trigger the wrong-way signal',()=>{
 const car=vehicle(0),step=scene([car]),player=vehicle(20,Math.PI);
 step([{...player,walker:player}],1000);assert.notEqual(car.beamMode,2);
 step([{...player,fallen:true}],1010);assert.notEqual(car.beamMode,2);
});

test('same-lane detection follows the bend and accounts for the road height',()=>{
 const car=vehicle(0),step=scene([car],[[0,0,0],[0,0,45],[50,5,70],[130,5,70],[180,5,0]]);
 const player={...vehicle(60,-Math.PI/2),x:30,y:3};
 step([player],1000);assert.equal(car.beamMode,2);
 player.y+=5;
 step([player],1030);assert.notEqual(car.beamMode,2);
});

test('the road centre separates the warning lane from legal oncoming traffic',()=>{
 const car=vehicle(0),step=scene([car],straight,[{start:0,end:0,width:10}]);
 const bike={...vehicle(40,Math.PI),x:2.3};
 step([bike],10);assert.equal(car.beamMode,2);
 bike.x=2.5;
 step([bike],20);assert.equal(car.beamMode,0);
});

test('following, oncoming traffic, grade separation and release margin',()=>{
 const a=vehicle(0),b=vehicle(50),step=scene([a,b]);
 step([],0);assert.equal(a.beamMode,0);assert.equal(b.beamMode,1);
 b.z=75;step([],100);assert.equal(a.beamMode,0);
 b.z=90;step([],200);assert.equal(a.beamMode,1);
 b.heading=Math.PI;step([],300);assert.equal(a.beamMode,0);assert.equal(b.beamMode,0);
 b.y=12;step([],400);assert.equal(a.beamMode,1);
 step([vehicle(45)],500);assert.equal(a.beamMode,0);
 step([{...vehicle(45),x:25}],600);assert.equal(a.beamMode,1);
});

test('drivers dip at different times based on stable ID and may keep high beam',()=>{
 const polite=vehicle(0),slow={...vehicle(0),id:12},stubborn={...vehicle(0),id:15};
 const bike={...vehicle(48,Math.PI),x:4};
 const steps=[polite,slow,stubborn].map(car=>scene([car]));
 for(const step of steps)step([bike],1000);
 assert.deepEqual([polite.beamMode,slow.beamMode,stubborn.beamMode],[0,1,1]);
 for(const step of steps)step([bike],2600);
 assert.deepEqual([polite.beamMode,slow.beamMode,stubborn.beamMode],[0,0,1]);
});

test('some drivers respond to a sustained oncoming high beam with one flash and a cooldown',()=>{
 const car={...vehicle(0),id:1},step=scene([car]);
 const bike={...vehicle(48,Math.PI),x:4,highBeam:true};
 for(const [time,expected] of [[1000,1],[1550,1],[1700,0],[1800,2],[2100,0],[9000,0]]){
  step([bike],time);assert.equal(car.beamMode,expected);
 }
 bike.heading=0;
 step([bike],9100);
 assert.notEqual(car.beamMode,2);
 bike.heading=Math.PI;
 step([bike],9200);step([bike],10000);assert.equal(car.beamMode,2);
});
