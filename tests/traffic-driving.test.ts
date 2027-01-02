import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, Scene, SpotLight, Sprite, Vector3 } from 'three';
import { routes, groundOnRoute, nearest, nearestRoute } from '../src/terrain';
import { BRISA_VIADUCT } from '../src/map-layout';
import { TrafficView, trafficGlareTarget } from '../src/traffic-view';
import {courierTraffic} from '../src/couriers.mjs';
import { RoomTraffic } from '../server/traffic.mjs';
import {HUMP_HEIGHT} from '../src/speed-hump-profile.mjs';
import {isPatrol,TRUCK_TYPE,trafficShape} from '../server/traffic-vehicles.mjs';
import {works} from '../src/road-scenes';

test('patrol density drops 80 percent over the full truck and patrol cycle',()=>{
 let previous=0,current=0;
 for(let id=0;id<175;id++){
  const type=id%7===3?TRUCK_TYPE:id%3;
  if(type!==TRUCK_TYPE&&id%5===1)previous++;
  if(isPatrol(id,type))current++;
  assert.ok(!isPatrol(id,TRUCK_TYPE));
 }
 assert.equal(current,previous*.2);
});

test('only the responding patrol brakes, holds during inspection and resumes without pursuit',()=>{
 for(const solo of [false,true]){
  const room=spawn(1),car=room.cars[0];
  assert.equal(car.id,1);
  car.speed=14;
  const rider={x:car.x,y:car.y,z:car.z,patrolId:car.id,speed:12};
  let now=1000;
  const tick=()=>room.step([rider],now+=100,solo?car.heading:undefined,[rider]);
  for(let i=0;i<15;i++)tick();
  assert.ok(car.speed<=2.01);
  rider.speed=0;
  for(let i=0;i<3;i++)tick();
  assert.equal(car.speed,0);
  const position=[car.x,car.z];
  for(let i=0;i<25;i++)tick();
  assert.deepEqual([car.x,car.z],position);
  assert.equal(car.brakeLit,true);
  rider.patrolId=-1;
  tick();
  assert.ok(car.speed>0);
  rider.patrolId=car.id;rider.x+=400;
  tick();
  assert.equal(car.inspecting,false);
 }
 const room=spawn(0),car=room.cars[0];
 const rider={x:car.x,y:car.y,z:car.z,patrolId:car.id,speed:0};
 room.step([rider],1100);
 assert.ok(!car.inspecting);
});

function spawn(side: number) {
  const room = new RoomTraffic(1,{maxSpeed:19});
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
      const {path,humpStops}=room.route;
      const along=path.starts[car.segment]+car.offset;
      const nearHump=humpStops.some(stop=>Math.min(Math.abs(stop-along),path.total-Math.abs(stop-along))<6);
      assert.ok(car.speed > 0 && car.speed <= 19);
      assert.ok(car.speed - before <= car.acceleration * .1 + 1e-9);
      assert.ok(before - car.speed <= car.braking * .1 + 1e-9);
      slowed ||= car.speed < 12;
      recovered ||= slowed && car.speed > 15;
      const start = lane[car.segment], next = lane[(car.segment + dir + lane.length) % lane.length];
      const length = Math.hypot(next[0]-start[0], next[1]-start[1], next[2]-start[2]);
      for (const [k,value] of [car.x,car.y,car.z].entries()){
        const base=start[k]+(next[k]-start[k])*car.offset/length;
        const relief=nearHump&&k===1?HUMP_HEIGHT:0;
        assert.ok(value>=base-1e-8&&value<=base+relief+1e-8);
      }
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
    const follower = room.cars[0], {lane,path}=room.route;
    let segment=lane.length-1;
    while(path.total-path.starts[segment]<24)segment--;
    const [x,y,z]=lane[segment];
    Object.assign(follower,{segment,x,y,z,offset:0,speed:16,nextPassAt:Infinity});
    const leader = {...follower,id:10,segment:0,speed:7,acceleration:0};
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
    assert.ok(!room.following().has(follower.id));
    assert.ok(follower.speed >= before-follower.braking*.1-1e-9 && follower.speed <= before+follower.acceleration*.1+1e-9);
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
  const visible=scene.children.filter(group=>group instanceof Group&&group.visible);
  assert.equal(visible.length,1);
  const expected=first.cars[0].slice(2,5).map((n:number,i:number)=>(n+second.cars[0][i+2])/2);
  assert.ok(visible[0].position.distanceTo(new Vector3(...expected))<1e-8);
  view.clear();
});

test('distant headlight glows respect the graphics setting, facing and flash mode',()=>{
 const scene=new Scene(),view=new TrafficView(scene);
 const car=[1,0,0,0,0,0,0,15];
 view.receive({at:1000,cars:[car],beams:[1]});
 const eye=new Vector3(0,1,800);
 const glows=scene.children[0].children.filter(node=>node instanceof Sprite&&node.name==='npc-headlight-glow');
 assert.equal(glows.length,2);
 view.setQuality('ultra-baixo');
 view.render(1120,eye,1);
 assert.ok(glows.every(glow=>!glow.visible));
 view.setQuality('baixo');
 view.render(1120,eye,1);
 assert.ok(glows.every(glow=>glow.visible));
 eye.z=1450;
 view.setQuality('personalizado');
 view.render(1120,eye,1);
 assert.ok(!scene.children[0].visible);
 view.setQuality('alto');
 view.render(1120,eye,1);
 assert.ok(!scene.children[0].visible);
 eye.z=1000;
 view.render(1120,eye,1);
 assert.ok(glows.every(glow=>glow.visible));
 view.render(1120,eye.negate(),1);
 assert.ok(glows.every(glow=>!glow.visible));
 eye.set(0,1,250);
 view.render(1120,eye,0);
 assert.ok(glows.every(glow=>!glow.visible));
 view.receive({at:1200,cars:[car],beams:[2]});
 view.render(1320,eye,0);
 assert.ok(glows.every(glow=>glow.visible));
 view.clear();
 assert.ok(scene.children.filter(node=>node instanceof Group).every(node=>!node.visible));
});

test('direct high beam glare fades in and out and is strongest close up at night',()=>{
 const peak=trafficGlareTarget(12,1,1,true);
 assert.ok(peak<=.52&&peak>.4);
 assert.ok(peak>trafficGlareTarget(65,1,1,true));
 assert.ok(trafficGlareTarget(450,1,1,true)>.05);
 assert.equal(trafficGlareTarget(575,1,1,true),0);
 assert.ok(peak>trafficGlareTarget(12,.94,1,true));
 assert.ok(peak>trafficGlareTarget(12,1,0,true)*5);
 assert.equal(trafficGlareTarget(12,1,1,false),0);
 assert.equal(trafficGlareTarget(12,.7,1,true),0);
 const scene=new Scene(),view=new TrafficView(scene),eye=new Vector3(0,1,15);
 const car=[1,0,0,0,0,0,0,15];
 view.receive({at:1000,cars:[car],beams:[1]});
 const halo=scene.children[0].getObjectByName('npc-high-beam-glare') as Sprite;
 view.render(1120,eye,1);
 assert.equal(halo.material.opacity,0);
 view.render(1170,eye,1);
 const attack=halo.material.opacity;
 assert.ok(attack>0&&attack<peak*.5);
 view.render(1270,eye,1);
 const bright=halo.material.opacity;
 assert.ok(bright>attack);
 eye.z=-15;
 view.render(1320,eye,1);
 assert.ok(halo.material.opacity>0&&halo.material.opacity<bright);
 for(let i=0;i<30;i++)view.render(1420+i*100,eye,1);
 assert.equal(halo.visible,false);
 eye.z=500;
 view.setQuality('ultra-baixo');
 for(let i=0;i<10;i++)view.render(4420+i*100,eye,1);
 assert.equal(halo.visible,true);
 view.clear();
});

test('multiple NPCs project independent beams and respect the quality budget',()=>{
 const scene=new Scene(),view=new TrafficView(scene),eye=new Vector3(0,1,0);
 const cars=Array.from({length:7},(_,i)=>[i+1,0,i*4,0,25+i,0,0,12]);
 view.receive({at:1000,cars,beams:cars.map((_,i)=>i%2)});
 const lights=()=>scene.children.filter((node):node is SpotLight=>node instanceof SpotLight&&node.visible);
 const lit=()=>lights().filter(beam=>beam.intensity>0);
 view.setQuality('alto');view.render(1120,eye,1);
 assert.equal(lights().length,6);
 assert.equal(lit().length,6);
 assert.equal(new Set(lit().map(beam=>beam.position.x)).size,6);
 assert.ok(lit().every(beam=>beam.intensity>0));
 view.setQuality('ultra-baixo');view.render(1120,eye,1);
 const pool=lights();
 assert.equal(pool.length,3);
 assert.equal(lit().length,3);
 assert.deepEqual(lit().map(beam=>beam.position.x),[0,4,8]);
 view.render(1120,eye,0);
 assert.equal(lit().length,0);
 assert.deepEqual(lights(),pool);
 view.render(1120,eye.set(0,1,-1000),1);
 assert.equal(lit().length,0);
 assert.deepEqual(lights(),pool);
 view.clear();
 view.receive({at:1200,cars,beams:[1,1,1,1,1,1,1]});
 view.render(1320,eye.set(0,1,0),1);
 assert.equal(lit().length,3);
 assert.deepEqual(lights(),pool);
});

test('all mapped roads have continuous lanes in both directions over the real pavement',()=>{
 const room=new RoomTraffic(1);
 const {lane,lengths,sections}=room.route;
 const signatures=new Set(sections.map(s=>s.road+':'+s.dir));
 const publicRoads=routes.filter(r=>!r.privateAccess&&r.roadClass!=='trilha');
 for(const road of publicRoads)for(const dir of [-1,1])assert.ok(signatures.has(road.id+':'+dir));
 assert.equal(signatures.size,2*publicRoads.length);
 let section=0;
 for(let i=0;i<lane.length;i++){
  if(i>sections[section].end)section++;
  const [x,y,z]=lane[i];
  const pavement=nearestRoute(x,z,15);
  if(pavement.distance+.88>pavement.track.width/2+.05){
   // At junctions a narrower branch can be nearest while the car is on the wider deck.
   assert.ok(routes.some(r=>nearest(x,z,r.points).distance+.88<=r.width/2+.05),'outside pavement at '+i);
  }
  assert.ok(Math.abs(groundOnRoute(x,z,sections[section].road)-y)<.06);
  assert.ok(lengths[i]>0 && lengths[i]<9,'disconnected at '+i);
 }
 // Compare kilometres in each direction to the source, including interior branches.
 for(const road of publicRoads){
  const expected=road.points.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(road.points[i]),0);
  for(const dir of [1,-1]){
   const visited=new Set<string>();
   const distance=sections.filter(s=>{
    if(s.road!==road.id||s.dir!==dir)return false;
    if(s.sharedAt===undefined)return true;
    const sample=lane[s.sharedAt].join(',');
    if(visited.has(sample))return false;
    visited.add(sample);return true;
   })
     .reduce((sum,s)=>sum+lengths.slice(s.start,s.end+1).reduce((a,b)=>a+b,0),0);
   // The inner lane of the short flyover is shorter than its centreline,
   // and each adjoining section owns one of the tapered transitions.
   // Each block can end in a filleted turn inside the cross street.
   const blockTurns=road.roadClass==='urbana'?sections.filter(s=>s.road===road.id&&s.dir===dir).length:0;
   const tolerance=.015*expected+(road.id===BRISA_VIADUCT?3*road.width:blockTurns*road.width);
   assert.ok(Math.abs(distance-expected)<tolerance,road.id);
  }
 }
});

test('each mapped junction advances continuously and slows tight turns below cruising speed',()=>{
 const route=new RoomTraffic(1).route;
 const {lane,lengths,path,sections}=route;
 const turn=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 let slowTurns=0;
 for(const section of sections){
  const room=new RoomTraffic(1);
  let segment=section.end,approach=0;
  while(approach<40){segment=(segment+lane.length-1)%lane.length;approach+=lengths[segment];}
  const [x,y,z]=lane[segment],next=lane[(segment+1)%lane.length];
  const car={id:1,type:1,segment,offset:0,x,y,z,
   heading:Math.atan2(next[0]-x,next[2]-z),pitch:0,speed:Math.min(19,path.limits[segment]),
   preference:1,braking:2.5,acceleration:1.4,headway:1.4,seen:1000};
  room.cars=[car];
  room.last=1000;
  const start=path.starts[segment];
  let progress=0,lowestSpeed=car.speed;
  for(let tick=1;tick<=350&&progress<approach+12;tick++){
   const {heading,x:beforeX,z:beforeZ}=car;
   room.step([{x,z}],1000+tick*100,undefined,[]);
   const updated=(path.starts[car.segment]+car.offset-start+path.total)%path.total;
   assert.ok(updated>progress,section.road+' stalled in a junction');
   assert.ok(tick===1||turn(car.heading,heading)<Math.PI/6,section.road+' snapped its heading');
   assert.ok(turn(car.heading,Math.atan2(car.x-beforeX,car.z-beforeZ))<Math.PI/4,section.road+' moved sideways');
   progress=updated;
   lowestSpeed=Math.min(lowestSpeed,car.speed);
  }
  assert.ok(progress>=approach+12,section.road+' did not finish crossing');
  if(lowestSpeed<room.minSpeed)slowTurns++;
 }
 assert.ok(slowTurns>0);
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

test('solo fills the three density targets on the rider’s road and the view accepts a crowded room',async()=>{
 const {SoloTraffic}=await import('../src/solo-traffic.mjs');
 const route=new RoomTraffic(0).route;
 const i=route.sections.find(s=>s.road==='rodovia-poente').start+30;
 const [x,y,z]=route.lane[i],q=route.lane[i+1],heading=Math.atan2(q[0]-x,q[2]-z);
 for(const [density,count] of [['low',3],['medium',6],['high',10]] as const){
  const sim=new SoloTraffic(route,density).simulation;
  let peak=0;
  for(let tick=0;tick<300;tick++){
   sim.step([{x,y,z}],1000+tick*100,heading,[]);
   peak=Math.max(peak,sim.cars.filter(c=>Math.hypot(c.x-x,c.z-z)<540).length);
  }
  assert.equal(peak,count,density);
 }
 const view=new TrafficView(new Scene());
 const cars=Array.from({length:40},(_,i)=>[i+1,0,0,0,10+i*5,0,0,12]);
 view.receive({at:1000,cars});view.render(1120,new Vector3());
 assert.equal(view.crashObstacles().length,40);
 view.receive({at:1100,cars:cars.slice(0,2)});view.render(1290,new Vector3());
 assert.equal(view.crashObstacles().length,2);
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
 assert.equal(a.frontWheels.length,2);
 for(const pivot of a.frontWheels){
  const hub=pivot.children[0],centre=hub.getWorldPosition(new Vector3());
  assert.ok(a.wheels.includes(hub)&&centre.z>0);
  pivot.rotation.y=.25;
  assert.ok(hub.getWorldPosition(new Vector3()).distanceTo(centre)<.001);
 }
 for(const wheel of a.wheels){
  const p=wheel.getWorldPosition(new Vector3());wheel.rotateX(1);
  assert.ok(wheel.getWorldPosition(new Vector3()).distanceTo(p)<.001);
 }
 assert.equal(a.body.geometry,b.body.geometry);
 assert.equal((a.model.getObjectByName('Object_7') as import('three').Mesh).material,a.brakeLamps);
 assert.notEqual(a.brakeLamps,b.brakeLamps);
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
  assert.ok(scene.children.some(g=>g instanceof Group&&g.visible&&g.getObjectByName('npc-headlight-glow')),id);
  view.clear();
 }
});

test('traffic brakes gradually for a bike in its lane, waits, and resumes when clear',()=>{
 for(const side of [0,1]){
  const room=spawn(side),car=room.cars[0],{lane}=room.route;
  car.speed=6;
  const segment=car.segment+19,[x,y,z]=lane[segment],next=lane[segment+1];
  const bike={x,y,z,vehicleId:'pop',heading:Math.atan2(next[0]-x,next[2]-z),speed:0};
  const blockIndex=segment+2,[bx,by,bz]=lane[blockIndex];
  const blocked=[{kind:'rocks',x:bx,y:by,z:bz}];
  let slowing=false;
  let brakeLit=false;
  for(let tick=1;tick<=250;tick++){
   const before=car.speed;
   room.step([bike],1000+100*tick,undefined,[bike],blocked);
   slowing ||= before>car.speed;
   brakeLit ||= room.packet().brakes[room.cars.indexOf(car)];
   assert.ok(before-car.speed<=car.braking*.1+1e-8);
  }
  assert.ok(slowing);
  assert.ok(brakeLit);
  assert.equal(car.speed,0);
  const gap=Math.hypot(car.x-bike.x,car.z-bike.z);
  assert.ok(gap>9 && gap<11,'gap '+gap);
  const stopped=car.offset;room.step([bike],26100,undefined,[bike],blocked);assert.equal(car.offset,stopped);
  assert.equal(room.packet().brakes[room.cars.indexOf(car)],true);
  bike.x+=Math.cos(bike.heading)*4;bike.z-=Math.sin(bike.heading)*4;
  room.step([bike],26200);assert.ok(car.speed>0 && car.speed<=car.acceleration*.1+1e-8);
  assert.equal(room.packet().brakes[room.cars.indexOf(car)],false);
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
 const delivery={id:'run',x:0,y:0,z:32,heading:0,speed:0,rider:{bike:'pop' as const,name:'Vale',vest:'#ffffff'}};
 for(const owner of [undefined,'player']){
  const response=room.bikeBraking(car,[courierTraffic(delivery,owner)]);
  assert.equal(response.speedLimit,near.speedLimit);
  assert.equal(response.braking,near.braking);
 }
 assert.ok(!('vehicleId' in delivery));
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

test('cars and trucks take turns through the actual work cones and return to their lanes',async()=>{
 const {buildTrafficRoute,TrafficSimulation}=await import('../server/traffic-core.mjs');
 const seed=spawn(0).cars[0];
 for(const width of [5,9.6,12])for(const side of [1,-1]){
  const cones:{x:number,z:number}[]=[];
  works((shape,color,x,y,z)=>{
   if(shape==='cone')cones.push({x:x*side,z:z*side+150});
   return new Mesh();
  },width);
  assert.ok(cones.length>0);
  const lane=[[-2,0,-300],[-2,0,600],[2,0,600],[2,0,-300]];
  const room=new TrafficSimulation(buildTrafficRoute({lane,sections:[]}),2);
  room.cars=[0,1].map(i=>({...seed,id:i+1,type:i?TRUCK_TYPE:0,segment:2*i,offset:365,
    x:i?2:-2,y:0,z:i?235:65,heading:i*Math.PI,speed:16}));
  const zone={kind:'closure',x:0,z:150,angle:side===1?0:Math.PI,width};
  const passed=new Set();
  room.last=1000;
  for(let tick=1;tick<=650;tick++){
   room.step([{x:30,y:0,z:150}],1000+tick*100,undefined,[],[zone]);
   const [a,b]=room.cars;
   assert.ok(Math.abs(a.z-150)>43||Math.abs(b.z-150)>43);
   for(const car of room.cars){
    const {w,l}=trafficShape(car.type),s=Math.sin(car.heading),c=Math.cos(car.heading);
    for(const cone of cones){
     const x=cone.x-car.x,z=cone.z-car.z;
     assert.ok(Math.abs(x*c-z*s)>w+.29||Math.abs(x*s+z*c)>l+.29,
      JSON.stringify({width,cone,x:car.x,z:car.z}));
    }
    if(Math.abs(car.z-150)<1&&car.x*side>width/2+2)passed.add(car.id);
   }
   if(a.z>195&&b.z<105){
    assert.equal(a.x,-2);assert.equal(b.x,2);break;
   }
   assert.ok(tick<650,'traffic failed to clear the work zone');
  }
  assert.equal(passed.size,2);
 }
});

test('wildlife stops queues in both directions and traffic resumes after it expires',async()=>{
 const {buildTrafficRoute,TrafficSimulation}=await import('../server/traffic-core.mjs');
 const route=buildTrafficRoute({lane:[[-2,0,0],[-2,0,300],[2,0,300],[2,0,0]],sections:[]});
 const room=new TrafficSimulation(route,4);
 const seed=spawn(0).cars[0];
 room.cars=[
  {...seed,id:1,segment:0,offset:65,x:-2,y:0,z:65,heading:0,speed:16},
  {...seed,id:2,segment:0,offset:42,x:-2,y:0,z:42,heading:0,speed:16},
  {...seed,id:3,segment:2,offset:65,x:2,y:0,z:235,heading:Math.PI,speed:16},
  {...seed,id:4,segment:2,offset:42,x:2,y:0,z:258,heading:Math.PI,speed:16},
 ];
 const players=[{x:30,y:0,z:150}],closure={kind:'animals',x:0,z:150,angle:0,width:9.6};
 room.last=1000;
 let braking=false;
 for(let tick=1;tick<=350;tick++){
  room.step(players,1000+tick*100,undefined,[],[closure]);
  const [first,second,opposite,follower]=room.cars;
  braking ||= first.speed>0&&first.speed<15&&first.brakeLit;
  assert.ok(first.z<=142.001&&opposite.z>=157.999);
  assert.ok(first.z-second.z>=room.minGap-.001&&follower.z-opposite.z>=room.minGap-.001);
 }
 assert.ok(braking);
 assert.ok(room.cars.every(car=>car.speed===0&&car.brakeLit));
 assert.ok(Math.abs(room.cars[0].z-142)<1&&Math.abs(room.cars[2].z-158)<1);
 for(let tick=351;tick<=470;tick++)room.step(players,1000+tick*100,undefined,[],[]);
 assert.ok(room.cars.every(car=>car.speed>0));
 assert.ok(room.cars[0].z>150&&room.cars[2].z<150);
});

async function blockedRoad(){
 const {buildTrafficRoute,TrafficSimulation}=await import('../server/traffic-core.mjs');
 const lane=[[-2,0,-300],[-2,0,1200],[2,0,1200],[2,0,-300]];
 const room=new TrafficSimulation(buildTrafficRoute({lane,sections:[]}),2);
 const seed=spawn(0).cars[0];
 room.cars=[0,1].map(i=>({...seed,id:i+1,type:i?TRUCK_TYPE:0,segment:2*i,offset:i?965:365,
  x:i?2:-2,y:0,z:i?235:65,heading:i*Math.PI,speed:16}));
 room.last=1000;
 return room;
}

test('unmarked roadblocks send both directions onto the usable shoulder one at a time',async()=>{
 for(const kind of ['tree','log','rocks','slide','sand']){
  const room=await blockedRoad();
  const passed=new Set();
  for(let i=1;i<=650;i++){
   room.step([{x:30,y:0,z:150}],1000+i*100,undefined,[],[{kind,x:0,z:150,angle:0}]);
   const [a,b]=room.cars;
   assert.ok(Math.abs(a.z-150)>43||Math.abs(b.z-150)>43);
   for(const car of room.cars)if(Math.abs(car.z-150)<6){
    assert.ok(car.x*(kind==='tree'?-1:1)>5.7+trafficShape(car.type).w,kind);
    passed.add(car.id);
   }
   if(a.z>195&&b.z<105){
    assert.equal(a.x,-2);assert.equal(b.x,2);break;
   }
   assert.ok(i<650,kind);
  }
  assert.equal(passed.size,2);
 }
});

test('a reversed ambulance scene lets the oncoming truck clear first',async()=>{
 const room=await blockedRoad(),[car,truck]=room.cars;
 const zone={kind:'accident',x:0,z:150,angle:Math.PI,width:8};
 let passed=false;
 for(let i=1;i<=450;i++){
  room.step([{x:30,y:0,z:150}],1000+i*100,undefined,[],[zone]);
  if(truck.z>102)assert.equal(car.x,-2);
  if(Math.abs(truck.z-150)<43)assert.equal(truck.x,2);
  if(Math.abs(car.z-150)<9){
   assert.ok(truck.z<102&&car.x>1.5);
   passed=true;
  }
  if(car.z>195)break;
 }
 assert.ok(passed&&car.z>195&&car.x===-2);
});

test('ambulance gives priority to opposing traffic and riders before borrowing their lane',async()=>{
 const room=await blockedRoad(),[through,truck]=room.cars;
 const zone={kind:'accident',x:0,z:150,angle:0,width:8};
 const bike={vehicleId:'pop',x:-2,y:0,z:0,speed:10,heading:0};
 let waited=false,passed=false;
 for(let i=1;i<=550;i++){
  bike.z=i;
  const rider=i<198;
  room.step([{x:30,y:0,z:150}],1000+i*100,undefined,rider?[bike]:[],[zone]);
  assert.equal(through.x,-2);
  if(through.z<197||rider){
   assert.equal(truck.x,2);
   if(truck.speed<.1)waited=true;
  }
  if(Math.abs(truck.z-150)<9){
   assert.ok(through.z>198&&!rider);
   assert.ok(truck.x< -1.5);passed=true;
  }
  if(truck.z<105){assert.equal(truck.x,2);break}
  assert.ok(i<550);
 }
 assert.ok(waited&&passed);
});

test('a truck brakes for a rider entering the bypass after it starts the manoeuvre',async()=>{
 const room=await blockedRoad(),truck=room.cars[1];
 room.cars=[truck];room.limit=1;
 const zone={kind:'accident',x:0,z:150,angle:0,width:8};
 const bike={vehicleId:'pop',x:-2,y:0,z:146,speed:0,heading:0};
 let stopped=false;
 for(let i=1;i<=480;i++){
  const occupied=truck.z<185&&i<230;
  room.step([{x:30,y:0,z:150}],1000+i*100,undefined,occupied?[bike]:[],[zone]);
  if(occupied){
   assert.ok(truck.z>152);
   if(truck.speed<.1)stopped=true;
  }
  if(truck.z<105)break;
 }
 assert.ok(stopped&&truck.z<105);
});
