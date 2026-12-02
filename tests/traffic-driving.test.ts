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

test('muscle car uses its original wheels, body paint and headlamp mesh',async()=>{
 const {readFileSync}=await import('node:fs');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {prepareTrafficCar}=await import('../src/traffic-car');
 const {Box3}=await import('three');
 const data=readFileSync(new URL('../public/models/classic_muscle_car.glb',import.meta.url));
 const parsed=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
 const asset=prepareTrafficCar(parsed.scene),a=asset.create(),b=asset.create();
 for(const car of [a,b])car.model.traverse(part=>{if(part.type==='Mesh')assert.ok(part.castShadow&&part.receiveShadow,part.name)});
 const bounds=new Box3().setFromObject(a.model,true);
 assert.ok(Math.abs(bounds.min.y)<.001 && Math.abs(bounds.max.z-2)<.001);
 assert.equal(new Set(a.wheels).size,4);
 for(const wheel of a.wheels){
  const p=wheel.getWorldPosition(new Vector3());wheel.rotateX(1);
  assert.ok(wheel.getWorldPosition(new Vector3()).distanceTo(p)<.001);
 }
 assert.equal(a.body.geometry,b.body.geometry);
 assert.ok(asset.headlights.emissive.r>0);
 assert.equal(new Set(asset.paints.map(m=>m.color.getHex())).size,8);
});

test('solo starts with an approaching car on the road ahead, including at the starting junction',async()=>{
 const {SoloTraffic}=await import('../src/solo-traffic.mjs');
 const {route}=new RoomTraffic();
 for(const id of ['main','rodovia-poente','serra-cobre','vale-milho']){
  const road=routes.find(r=>r.id===id)!;
  const i=id==='main'?0:Math.floor(road.points.length*.4);
  const p=road.points[i],q=road.points[i+1],heading=Math.atan2(q.x-p.x,q.z-p.z);
  const ride={...p,heading,speed:0,spec:{id:'pop'},fallen:false,applyTrafficImpact(){}};
  const solo=new SoloTraffic(route),scene=new Scene(),view=new TrafficView(scene);
  solo.update(.016,view,p,ride,true);
  view.render(solo.clock,p);
  const car=solo.simulation.cars[0];
  assert.ok(car,id);
  const dx=car.x-p.x,dz=car.z-p.z;
  assert.ok(Math.hypot(dx,dz)<210 && dx*Math.sin(heading)+dz*Math.cos(heading)>65,id);
  assert.ok(dx*Math.sin(car.heading)+dz*Math.cos(car.heading)<0,id);
  assert.ok(scene.children.some(g=>g.visible),id);
  view.clear();
 }
});

test('traffic brakes gradually for a bike in its lane, waits, and resumes when clear',()=>{
 for(const side of [0,1]){
  const room=spawn(side),car=room.cars[0],{lane}=room.route;
  const segment=car.segment+19,[x,y,z]=lane[segment],next=lane[segment+1];
  const bike={x,y,z,vehicleId:'pop',heading:Math.atan2(next[0]-x,next[2]-z),speed:0};
  let slowing=false;
  for(let tick=1;tick<=250;tick++){
   const before=car.speed;
   room.step([bike],1000+100*tick);
   slowing ||= before>car.speed;
   assert.ok(before-car.speed<=car.braking*.1+1e-8);
  }
  assert.ok(slowing);
  assert.equal(car.speed,0);
  const gap=Math.hypot(car.x-bike.x,car.z-bike.z);
  assert.ok(gap>9 && gap<11,'gap '+gap);
  const stopped=car.offset;room.step([bike],26100);assert.equal(car.offset,stopped);
  bike.x+=Math.cos(bike.heading)*4;bike.z-=Math.sin(bike.heading)*4;
  room.step([bike],26200);assert.ok(car.speed>0 && car.speed<=car.acceleration*.1+1e-8);
 }
});

test('braking effort grows with proximity and closing speed, up to finite emergency braking',async()=>{
 const {buildTrafficRoute,TrafficSimulation}=await import('../server/traffic-core.mjs');
 const lane=[[0,0,0],[0,0,150],[0,0,300],[150,0,300],[150,0,0]];
 function setup(){
  const room=new TrafficSimulation(buildTrafficRoute({lane,sections:[]}),1);
  const car={...spawn(0).cars[0],segment:0,offset:0,x:0,y:0,z:0,heading:0,speed:15};
  room.cars=[car];room.last=1000;
  return {room,car};
 }
 const bike=(z:number,speed=0)=>({x:0,y:0,z,heading:0,speed,vehicleId:'pop'});
 const {room,car}=setup();
 const far=room.bikeBraking(car,[bike(65)]),near=room.bikeBraking(car,[bike(32)]);
 const reaction=car.braking*1.45;
 assert.equal(far.speedLimit,Math.sqrt(reaction*reaction+2*car.braking*(65-5))-reaction);
 assert.ok(near.braking>far.braking && near.braking<8);
 assert.ok(room.bikeBraking(car,[bike(32,-15)]).braking>near.braking);
 assert.equal(room.bikeBraking(car,[{...bike(15,30),x:30,heading:-Math.PI/2}]).braking,9.5);
 // A crossing rider two seconds away is visible from either side.
 for(const side of [-1,1]){
  const crossing={...bike(30,18),x:side*36,heading:-side*Math.PI/2};
  assert.ok(room.bikeBraking(car,[crossing]).speedLimit<car.speed);
 }
 assert.ok(room.bikeBraking(car,[{...bike(24),x:1.55}]).speedLimit<car.speed);
 assert.equal(room.bikeBraking(car,[{...bike(24,15),x:2.7}]).speedLimit,Infinity);
 for(let i=1;i<=150;i++)room.step([bike(25)],1000+100*i);
 assert.equal(car.speed,0);assert.ok(25-car.z>=9.7);
 const late=setup(),incoming={...bike(12,25),heading:Math.PI};
 let met=false;
 for(let i=1;i<=10;i++){
  late.room.step([incoming],1000+100*i);
  incoming.z-=2.5;
  if(incoming.z-late.car.z<3){
   assert.ok(late.car.speed<15 && late.car.speed>=15-9.5*i*.1-1e-8);
   met=true;break;
  }
 }
 assert.ok(met);
});
