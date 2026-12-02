import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { routes, ground, nearest, nearestRoute } from '../src/terrain';
import { TrafficView } from '../src/traffic-view';
import { RoomTraffic } from '../server/traffic.mjs';

function spawn(side: number) {
  const room = new RoomTraffic(1);
  room.nextId = side ? 1 : 2;
  const section=room.route.sections.find(s=>s.road==='main' && s.dir===(side?-1:1));
  const segment=section.start+10;
  const [x,y,z]=room.route.lane[segment];
  room.step([{x,z}], 1000);
  assert.equal(room.cars.length, 1);
  Object.assign(room.cars[0],{segment,x,y,z,offset:0});
  return room;
}

test('both directions slow before a bend, recover, and follow the 3D lane for a lap', () => {
  for (const side of [0,1]) {
    const room = spawn(side);
    const car = room.cars[0], lane = room.route.lane;
    const dir = 1;
    let slowed = false, recovered = false, anticipated = false, travelled = 0;
    for (let tick = 1; travelled < room.route.path.total; tick++) {
      assert.ok(tick < 360000);
      const before = car.speed;
      room.step([car], 1000 + tick * 100);
      assert.equal(room.cars[0].id, car.id);
      assert.ok(car.speed >= 6 && car.speed <= 19);
      assert.ok(car.speed - before <= car.acceleration * .1 + 1e-9);
      assert.ok(before - car.speed <= car.braking * .1 + 1e-9);
      slowed ||= car.speed < 12;
      recovered ||= slowed && car.speed > 15;
      const start = lane[car.segment], next = lane[(car.segment + dir + lane.length) % lane.length];
      const length = Math.hypot(next[0]-start[0], next[1]-start[1], next[2]-start[2]);
      for (const [k,value] of [car.x,car.y,car.z].entries())
        assert.ok(Math.abs(value - start[k] - (next[k]-start[k])*car.offset/length) < 1e-8);
      assert.ok(Math.sin(car.heading)*(next[0]-start[0]) + Math.cos(car.heading)*(next[2]-start[2]) > 0);
      if (before > car.speed && car.speed > 12) {
        const limits = room.route.path.limits;
        const upcoming = limits[(car.segment + dir*5 + lane.length) % lane.length];
        anticipated ||= upcoming < car.speed - 1;
      }
      travelled += car.speed * .1;
    }
    assert.ok(slowed && recovered && anticipated);
  }
});

test('following works across the loop seam and ignores the opposite lane', () => {
  for (const side of [0,1]) {
    const room = spawn(side);
    const follower = room.cars[0], lane = room.route.lane;
    const dir = 1;
    Object.assign(follower,{segment:(lane.length-dir*6)%lane.length,offset:0,speed:16});
    const leader = {...follower,id:10,segment:0,speed:7,preference:.4};
    const opposite = {...leader,id:11,segment:room.route.sections.find(s=>s.road===room.route.sections[0].road && s.dir!==room.route.sections[0].dir).end-10};
    room.cars.push(leader,opposite);
    assert.ok(!room.following().has(opposite.id));
    assert.equal(room.following().get(follower.id).speed, 7);
    for (let tick=1; tick<=200; tick++) {
      room.step(room.cars,1000+tick*100);
      assert.ok(room.following().get(follower.id).gap >= room.minGap-1e-8);
    }
    assert.ok(follower.speed < 10);
    room.cars=[follower];
    const before=follower.speed;
    room.step([follower],21100);
    assert.ok(follower.speed >= before && follower.speed <= before+follower.acceleration*.1+1e-9);
  }
});

test('the existing Three.js view interpolates successive authoritative positions', () => {
  const room = spawn(0), car=room.cars[0];
  const scene=new Scene(), view=new TrafficView(scene);
  const first=room.packet();
  view.receive(first);
  room.step([car],1100);
  const second=room.packet();
  view.receive(second);
  view.render(1170,new Vector3(car.x,car.y,car.z));
  const visible=scene.children.filter(group=>group.visible);
  assert.equal(visible.length,1);
  const expected=first.cars[0].slice(2,5).map((n:number,i:number)=>(n+second.cars[0][i+2])/2);
  assert.ok(visible[0].position.distanceTo(new Vector3(...expected))<1e-8);
  view.clear();
});

test('all mapped roads have continuous lanes in both directions over the real pavement',()=>{
 const room=new RoomTraffic(1);
 const {lane,lengths,sections}=room.route;
 const signatures=new Set(sections.map(s=>s.road+':'+s.dir));
 for(const road of routes)for(const dir of [-1,1])assert.ok(signatures.has(road.id+':'+dir));
 assert.equal(signatures.size,2*routes.length);
 for(let i=0;i<lane.length;i++){
  const [x,y,z]=lane[i];
  const pavement=nearestRoute(x,z,15);
  if(pavement.distance+.88>pavement.track.width/2+.05){
   // At junctions a narrower branch can be nearest while the car is on the wider deck.
   assert.ok(routes.some(r=>nearest(x,z,r.points).distance+.88<=r.width/2+.05),'outside pavement at '+i);
  }
  assert.ok(Math.abs(ground(x,z)-y)<.06);
  assert.ok(lengths[i]>0 && lengths[i]<9,'disconnected at '+i);
 }
 // Compare kilometres in each direction to the source, including interior branches.
 for(const road of routes){
  const expected=road.points.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(road.points[i]),0);
  for(const dir of [1,-1]){
   const distance=sections.filter(s=>s.road===road.id && s.dir===dir)
     .reduce((sum,s)=>sum+lengths.slice(s.start,s.end+1).reduce((a,b)=>a+b,0),0);
   assert.ok(Math.abs(distance-expected)<.015*expected,road.id);
  }
 }
});

test('remote road regions spawn shared traffic outside view and retain cars near either player',()=>{
 const room=new RoomTraffic(10,{regionLimit:2});
 const players=['main','rodovia-poente','serra-cobre','vale-milho'].map(id=>{
  const road=routes.find(r=>r.id===id)!;
  return road.points[Math.floor(road.points.length*.5)];
 });
 for(let i=0;i<4;i++)room.step(players,1000+i*100);
 for(const p of players){
  const local=room.cars.filter(c=>Math.hypot(c.x-p.x,c.z-p.z)<1150);
  assert.equal(local.length,2);
  assert.ok(local.every(c=>Math.hypot(c.x-p.x,c.z-p.z)>650));
 }
 const ids=room.cars.map(c=>c.id);
 assert.equal(new Set(ids).size,8);
 for(let i=0;i<170;i++)room.step([players[2],players[2]],1400+i*100);
 assert.ok(room.cars.length<=2);
 assert.ok(room.cars.every(c=>ids.includes(c.id)));
});
