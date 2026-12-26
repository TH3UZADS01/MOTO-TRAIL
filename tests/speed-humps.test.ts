import test from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {bridgeAt,deepWater,ground,nearestRoute,villages} from '../src/terrain';
import {groundWithSpeedHumps,speedHumps} from '../src/speed-humps';
import {HUMP_HEIGHT,HUMP_PASS_SPEED} from '../src/speed-hump-profile.mjs';
import {buildTrafficRoute,TrafficSimulation} from '../server/traffic-core.mjs';
import {RoomTraffic} from '../server/traffic.mjs';

test('urban approaches have physical width, two advance signs, and matching traffic lanes',()=>{
 const roads=new Set(speedHumps.map(hump=>hump.road));
 for(const id of ['main','north','rodovia-poente','estrada-capela'])assert.ok(roads.has(id),id);
 const traffic=new RoomTraffic(0);
 assert.equal(traffic.route.humpStops.length,speedHumps.length*2);
 for(const hump of speedHumps){
  assert.equal(nearestRoute(hump.x,hump.z).track.id,hump.road);
  assert.ok(!bridgeAt(hump.x,hump.z)&&!deepWater(hump.x,hump.z));
  assert.ok(villages.every(v=>Math.hypot(hump.x-v.x,hump.z-v.z)>=175));
  assert.ok(Math.abs(groundWithSpeedHumps(hump.x,hump.z)-ground(hump.x,hump.z)-HUMP_HEIGHT)<1e-6);
  const shoulder={x:hump.x+Math.cos(hump.angle)*hump.width,z:hump.z-Math.sin(hump.angle)*hump.width};
  assert.equal(groundWithSpeedHumps(shoulder.x,shoulder.z),ground(shoulder.x,shoulder.z));
  const advance=hump.signs.filter(sign=>sign.advance);
  assert.equal(advance.length,2);
  assert.equal(hump.signs.length,4);
  for(const sign of advance)assert.ok(Math.abs(Math.hypot(sign.x-hump.x,sign.z-hump.z)-150)<20);
  assert.ok(Math.cos(advance[0].angle-advance[1].angle)<-.7);
 }
});

test('the same road relief compresses motorcycle suspension more at higher speed',()=>{
 const hump=speedHumps[0],s=Math.sin(hump.angle),c=Math.cos(hump.angle);
 const peaks=[];
 for(const speed of [20/3.6,80/3.6]){
  const ride=new Ride();

  ride.x=hump.x-s*11;ride.z=hump.z-c*11;ride.heading=hump.angle;
  ride.speed=speed;ride.contact();
  let peak=0,progress=-11;
  for(let i=0;i<360&&progress<8;i++){
   // Isolate suspension travel from engine braking on the approach.
   ride.speed=speed;
   ride.step(1/60,0,0,0,[],false,0,false,false,1);
   peak=Math.max(peak,Math.abs(ride.suspension.front.compression),Math.abs(ride.suspension.rear.compression));
   progress=(ride.x-hump.x)*s+(ride.z-hump.z)*c;
   assert.equal(ride.fallen,false);
  }
  assert.ok(progress>=8);
  peaks.push(peak);
 }
 assert.ok(peaks[0]>.004&&peaks[1]>peaks[0]*2);
});

test('NPCs slow, lift each axle, and recover speed in both directions without bunching',()=>{
 const lane=[[-2,0,0],[-2,0,430],[2,0,430],[2,0,0]];
 const sim=new TrafficSimulation(buildTrafficRoute({lane,sections:[],humps:[{x:0,z:220,angle:0,width:8}]}),4);
 const car=(id:number,segment:number,offset:number)=>({id,segment,offset,x:lane[segment][0],y:0,
  z:segment===0?offset:430-offset,seen:1000,speed:16,preference:1,acceleration:1.2,braking:2.5,headway:1.3});
 const north=[car(1,0,115),car(2,0,89)],south=[car(3,2,105),car(4,2,79)];
 sim.cars=[...north,...south];sim.last=1000;
 const passed=new Set<number>(),resumed=new Set<number>();
 for(let tick=1;tick<=220;tick++){
  sim.step([{x:40,z:220}],1000+tick*100);
  assert.ok(north[0].z-north[1].z>=sim.minGap-.01);
  assert.ok(south[1].z-south[0].z>=sim.minGap-.01);
  for(const c of sim.cars){
   if(Math.abs(c.z-220)<1.5){
    assert.ok(c.speed>0&&c.speed<=HUMP_PASS_SPEED+.12);
    if(c.y>.02)passed.add(c.id);
   }
   if((c.id<3?c.z-220:220-c.z)>32&&c.speed>10)resumed.add(c.id);
  }
 }
 assert.equal(passed.size,4);
 assert.equal(resumed.size,4);
});
