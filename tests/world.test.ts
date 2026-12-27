import {quoteTow,towArrival} from '../src/towing';
import {onProperty} from '../src/parking.mjs';
import {homePrices} from '../src/home-catalog';
import {roadPath} from '../src/navigation';
import {coastTown} from '../src/map-layout';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeWorld,obstacles} from '../src/world';
import {blocked,wallImpact} from '../src/obstacle';
import {OnFoot} from '../src/on-foot';
import {underRoof} from '../src/rain';
import {Ride} from '../src/riding';
import {routes,road,lakes,nearest,nearestRoute,stations,ground} from '../src/terrain';
// Canvas drawing is irrelevant to the geometry/collision test; no browser is emulated.
const context={
 fillStyle:'',strokeStyle:'',lineWidth:0,font:'',textAlign:'',
 fillRect(){},strokeRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},
 closePath(){},fill(){},stroke(){},quadraticCurveTo(){},translate(){},rotate(){},
};
(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};
function settle(world:ReturnType<typeof makeWorld>,x:number,z:number){world.update(x,z,0);for(let i=1;i<3000&&world.queue.pending;i++)world.update(x,z,i*1000/60);assert.ok(world.ready)}
test('fixed and streamed rocks block walkers and crossing motorcycle paths at their visible ends',()=>{
 const scene=new T.Scene(),world=makeWorld(scene);
 const site={x:lakes[1].x+lakes[1].r,z:lakes[1].z};settle(world,site.x,site.z);
 let fixed=0,streamed=0;
 scene.traverse(mesh=>{
  if(!(mesh instanceof T.Mesh)||!(mesh.geometry instanceof T.DodecahedronGeometry))return;
  const bounds=mesh.geometry.boundingBox!;
  const instanced=mesh instanceof T.InstancedMesh;
  if(instanced&&!mesh.instanceColor)assert.equal(mesh.instanceMatrix.count,mesh.count);
  for(let i=0;i<(instanced?mesh.count:1);i++){
   const matrix=new T.Matrix4();
   if(instanced)mesh.getMatrixAt(i,matrix);else mesh.updateMatrix();
   if(!instanced)matrix.copy(mesh.matrix);
   const center=new T.Vector3().setFromMatrixPosition(matrix);
   if(Math.abs(Math.round(center.x/256)-Math.round(site.x/256))>1||Math.abs(Math.round(center.z/256)-Math.round(site.z/256))>1)continue;
   const hit=obstacles.find(o=>Math.hypot(o.x-center.x,o.z-center.z)<.001);
   assert.ok(hit);
   const end=new T.Vector3(bounds.max.x*.98,0,0).applyMatrix4(matrix);
   assert.ok(blocked(hit,end.x,end.z,.23));
   const start=new T.Vector3(bounds.max.x+1,0,0).applyMatrix4(matrix);
   assert.ok(wallImpact(hit,start.x,start.z,center.x-start.x,center.z-start.z,.35)>0);
   if(instanced)streamed++;else fixed++;
  }
 });
 assert.ok(fixed>0&&streamed>0);
});
test('pasture thinning keeps seeded placements and removes discarded rock collisions',()=>{
 const scene=new T.Scene(),world=makeWorld(scene);
 settle(world,2048,-256);
 const positions:T.Vector3[]=[],matrix=new T.Matrix4();
 scene.traverse(mesh=>{
  if(!(mesh instanceof T.InstancedMesh))return;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   positions.push(new T.Vector3().setFromMatrixPosition(matrix));
  }
 });
 // Known samples from the original seed. Skipping an RNG draw moves later rocks.
 const near=(x:number,z:number)=>(p:{x:number;z:number})=>Math.hypot(p.x-x,p.z-z)<.01;
 const roadsideGrass=near(1970.305,-443.489),removedGrass=near(2085.532,-374.471);
 const keptRock=near(1948.836,-300.221),removedRock=near(2017.653,-378.745);
 assert.ok(positions.some(roadsideGrass)&&!positions.some(removedGrass));
 assert.ok(positions.some(keptRock)&&!positions.some(removedRock));
 assert.ok(obstacles.some(keptRock)&&!obstacles.some(removedRock));
});
test('expanded circuit can be completed with actual world obstacles',()=>{
 const scene=new T.Scene();const world=makeWorld(scene);const r=new Ride();r.x=road[0].x;r.z=road[0].z;r.recover();
 const length=road.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(road[i]),0);
 assert.ok(length>20000);let maxDeviation=0;
 for(let i=0;i<60*2200&&r.distance<length+50;i++){
  world.update(r.x,r.z,i*1000/60);
  const n=nearest(r.x,r.z),p=road[(n.index+4)%(road.length-1)],target=Math.atan2(p.x-r.x,p.z-r.z),error=Math.atan2(Math.sin(target-r.heading),Math.cos(target-r.heading));
  r.step(1/60,r.speed<10?1:.1,r.speed>12?1:0,Math.max(-1,Math.min(1,error*3)),obstacles);maxDeviation=Math.max(maxDeviation,n.distance);
 }
 assert.ok(r.distance>length,`stopped after ${r.distance.toFixed(1)} m of ${length.toFixed(1)} m at ${r.x},${r.z}; nearby ${JSON.stringify(obstacles.filter(o=>Math.hypot(o.x-r.x,o.z-r.z)<10))}`);assert.ok(maxDeviation<4,`maximum road deviation ${maxDeviation}`);
 settle(world,-310,0);const order=(a:any,b:any)=>a.x-b.x||a.z-b.z;const first=obstacles.map(o=>({...o})).sort(order);const second=makeWorld(new T.Scene());settle(second,-310,0);assert.deepEqual([...obstacles].sort(order),first,'seeded world must be reproducible without duplicated obstacles');
});

test('station approaches have a collision-free stopping point within refueling reach',()=>{
 const world=makeWorld(new T.Scene());for(const s of stations){world.update(s.x,s.z,0);const n=nearestRoute(s.x,s.z),d=Math.hypot(n.x-s.x,n.z-s.z),target={x:s.x+(n.x-s.x)/d*8,z:s.z+(n.z-s.z)/d*8};assert.ok(Math.hypot(target.x-s.x,target.z-s.z)<12);for(let i=0;i<=40;i++){const x=n.x+(target.x-n.x)*i/40,z=n.z+(target.z-n.z)*i/40;assert.ok(!obstacles.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+.4),s.name+' has a blocked driveway: '+JSON.stringify(obstacles.filter(o=>Math.hypot(x-o.x,z-o.z)<o.r+.4)))}}
});

test('towing reaches a free pump or workshop at each station, including fallback spots',()=>{
 const world=makeWorld(new T.Scene());
 for(const station of stations){
  world.update(station.x,station.z,0);
  assert.equal(quoteTow(station,false).station,station);
  assert.equal(quoteTow(station,true).price,40);
  assert.equal(quoteTow({x:station.x+1000,z:station.z},false).price,86);
  for(const where of ['pump','shop'] as const){
   const sites=where==='pump'?world.pumps:world.shops;
   const first=towArrival(station,where,obstacles);
   const second=towArrival(station,where,[...obstacles,{...first,r:1}]);
   assert.ok(Math.hypot(first.x-second.x,first.z-second.z)>2);
   for(const p of [first,second]){
    assert.ok(sites.some(s=>Math.hypot(p.x-s.x,p.z-s.z)<(where==='pump'?3:7)),station.name);
    assert.ok(Number.isFinite(p.y));
   }
   assert.throws(()=>towArrival(station,where,[{...station,r:25}]),/ocupada/);
  }
 }
});

test('the new service buildings keep their existing interaction points clear',()=>{
 const scene=new T.Scene(),world=makeWorld(scene);
 for(const [name,sites] of [
  ['Oficina de motos',world.shops],
  ['Loja de conveniência',world.convenienceStores],
  ['Entreposto de fretes',world.depots.filter(p=>p.name.startsWith('Fretes · '))],
 ] as const){
  const models=scene.getObjectsByProperty('name',name);
  assert.equal(models.length,stations.length);
  for(const model of models){
   const finishes=new Set(model.children.map(child=>child instanceof T.Mesh?child.material.name:''));
   assert.ok(finishes.has('building-concrete')&&finishes.has('building-enamel'),name);
   const local=name==='Loja de conveniência'?new T.Vector3(0,.055,3.58):new T.Vector3(0,.03,2.8);
   const p=model.localToWorld(local);
   assert.ok(ground(p.x,p.z)>=p.y-1e-5,name+' floor');
  }
  if(sites===world.convenienceStores){
   assert.equal(sites.length,stations.length);
   for(const [i,door] of sites.entries()){
    const station=stations[i];
    assert.ok(Math.hypot(door.x-station.x,door.z-station.z)<20,station.name);
    for(const other of [...world.pumps,...world.washBays,...world.depots,...world.shops]){
     assert.ok(Math.hypot(other.x-door.x,other.z-door.z)>9.5,door.name);
    }
   }
  }
  for(const site of sites){
   world.update(site.x,site.z,0);
   const model=models.find(model=>Math.hypot(model.position.x-site.x,model.position.z-site.z)<5);
   assert.ok(model,site.name+' is missing its building');
   const forward=new T.Vector3(0,0,1).applyQuaternion(model.quaternion);
   const offset=new T.Vector3(site.x-model.position.x,0,site.z-model.position.z);
   assert.ok(offset.dot(forward)>4,site.name+' should face the interaction point');
   assert.ok(!obstacles.some(o=>blocked(o,site.x,site.z,.55)),site.name+' has a blocked interaction point');
   const rear=model.localToWorld(new T.Vector3(0,0,-2.8));
   assert.ok(obstacles.some(o=>blocked(o,rear.x,rear.z,.2)),site.name+' is missing a rear wall collider');
  }
 }
});

test('each village has four accessible hiring counters separate from regular freight',()=>{
 const world=makeWorld(new T.Scene());
 assert.equal(world.workplaces.length,24);
 assert.equal(world.workplaces.filter(w=>w.name.endsWith(coastTown.name)).length,4);
 settle(world,coastTown.x,coastTown.z);
 const streets=routes.filter(t=>t.id.startsWith('brisa-'));
 assert.equal(streets.length,5);
 for(const street of streets)for(const p of street.points){
  assert.ok(!obstacles.some(o=>blocked(o,p.x,p.z,street.width/2)),street.name+' · '+p.x+', '+p.z);
 }
 const villa=world.homes[6];
 assert.ok(roadPath(stations[0],coastTown));
 assert.ok(roadPath(coastTown,villa.entry));
 assert.ok(roadPath(stations[0],villa.garage));
 for(const w of world.workplaces){
  settle(world,w.x,w.z);
  for(let i=0;i<=9;i++){
   assert.ok(!obstacles.some(o=>blocked(o,w.x+i*.5,w.z,.6)),w.name+' blocked at '+i);
  }
  assert.ok(world.depots.every(d=>Math.hypot(d.x-w.x,d.z-w.z)>12),w.name);
 }
});

test('visits open the gate without giving ownership and close it after the host leaves',()=>{
 const world=makeWorld(new T.Scene());
 for(const home of world.homes){
  assert.ok(onProperty(home.index,home.bedside));
  assert.ok(onProperty(home.index,home.bay));
  assert.ok(!onProperty(home.index,home.entry));
  if(!home.index)continue;
  const {x,z}=home.entry;
  world.setHomeAccess(i=>i===0,i=>i===home.index);
  world.update(x,z,1000*home.index);
  assert.ok(home.visiting&&!home.owned);
  assert.ok(home.doorsOpen);
  assert.ok(!obstacles.includes(home.barrier));
  world.setHomeAccess(i=>i===0);
  world.update(x,z,1000*home.index+100);
  assert.ok(!home.doorsOpen&&!home.visiting&&!home.owned);
  assert.ok(obstacles.includes(home.barrier));
 }
});

test('seven furnished homes have a walkable front door, inside passage and rideable garage',()=>{
 const scene=new T.Scene(),world=makeWorld(scene);
 assert.equal(world.homes.length,7);
 for(const home of world.homes){
  const finishes=new Set<string>();
  home.group.traverse(child=>{if(child instanceof T.Mesh)finishes.add(child.material.name)});
  for(const kind of ['stucco','timber','enamel','concrete'])assert.ok(finishes.has('building-'+kind),home.entry.name+' '+kind);
  if(home.index===0)assert.ok(finishes.has('building-terracotta'));
 }
 const ordered=[...world.homes].sort((a,b)=>homePrices[a.index]-homePrices[b.index]);
 for(let i=1;i<ordered.length;i++){
  const area=(h:typeof villa)=>h.halfWidth*h.halfDepth;
  assert.ok(area(ordered[i])>area(ordered[i-1]),ordered[i].entry.name+' floor area');
 }
 const lamp=scene.getObjectByName('Luz residencial') as T.PointLight;
 const lightCount=()=>{
  let count=0;
  scene.traverseVisible(o=>{if(o instanceof T.PointLight)count++});
  return count;
 };
 const initialLights=lightCount();
 const villa=world.homes[6];
 assert.equal(villa.entry.name,'Casa · Costa da Brisa · À venda');
 assert.equal(villa.bays.length,2);
 assert.ok(villa.halfWidth>world.homes[5].halfWidth);
 assert.equal(nearestRoute(villa.x-18,villa.z).track.name,'Avenida Beira-Mar');
 const city=world.homes[5];
 assert.equal(city.entry.name,'Casa · São Bento do Horizonte · À venda');
 assert.equal(city.garage.name,'Garagem · São Bento do Horizonte · Fechada');
 assert.equal(nearestRoute(city.x-14,city.bay.z).track.name,'Avenida do Agreste');
 for(const home of world.homes){
  const {entry,bay,x,z,bedside}=home;
  const {x:sx,z:sz}=home.group.scale;
  settle(world,x,z);
  assert.equal(home.owned,home.index===0);
  assert.equal(home.atEntrance(entry),true);
  assert.equal(home.byBed(bedside),true);
  assert.equal(home.byBed({x,z:z-3}),false);
  for(const front of [entry,...home.bays]){
   assert.equal(obstacles.some(o=>blocked(o,entry.x+2.1,front.z,.23)),home.index!==0);
  }
  world.setHomeAccess(i=>i===0||i===home.index);
  settle(world,x,z);
  for(const d of [500,30,23,17,15,12,6,0]){
   world.update(x-d,z,1000+(500-d)*100);
   assert.equal(lightCount(),initialLights,entry.name+' · lights at '+d+' m');
   if(d>=26)assert.equal(lamp.intensity,0);
   else if(d>16)assert.ok(lamp.intensity>0&&lamp.intensity<12);
   else assert.equal(lamp.intensity,12);
  }
  assert.ok(lamp.position.distanceTo(home.lampPosition)<1e-6);
  settle(world,x,z);
  assert.ok(underRoof(home,bay.x,bay.z));
  assert.ok(!underRoof(home,entry.x,entry.z));
  const free=(a:number,b:number,r:number)=>!obstacles.some(o=>blocked(o,a,b,r));
  assert.ok(!free(x+4.5*sz,z,.23),'rear wall');
  assert.ok(!free(x-1.74*sz,z-5.23*sx,.23),'sofa');
  for(let i=0;i<=100;i++){
   const t=i/100;
   assert.ok(free(entry.x+(x-entry.x-.2)*t,entry.z,.23),entry.name+' door');
   assert.ok(free(x-.25,z-1.3+3.5*t,.23),entry.name+' hallway');
   assert.ok(free(x-.25+(bedside.x-x+.25)*t,z-1.3,.23),entry.name+' bedroom entrance');
   assert.ok(free(bedside.x,z-1.3+(bedside.z-z+1.3)*t,.23),entry.name+' bed');
   for(const slot of home.bays)assert.ok(free(slot.x+1.3-(home.index===6?19:13)*t,slot.z,.58),entry.name+' driveway');
  }
  const b=new Ride(),f=new OnFoot();
  home.group.updateMatrixWorld(true);
  const floorAt=(px:number,pz:number)=>{
   const ray=new T.Raycaster(new T.Vector3(px,home.y+.15,pz),new T.Vector3(0,-1,0),0,.3);
   const hit=ray.intersectObject(home.group,true)[0];
   assert.ok(hit,entry.name+' missing floor mesh');
   return hit.point.y;
  };
  for(const slot of home.bays){
   Object.assign(b,slot);b.contact();
   const floor=floorAt(slot.x,slot.z);
   assert.ok(Math.abs(b.y-floor)<1e-4,entry.name+' tyre contact');
   assert.ok(Math.abs(ground(slot.x,slot.z)-floor)<1e-4,entry.name+' parked bike');
   const arrival=new Ride();
   arrival.x=slot.x-15;arrival.z=slot.z;arrival.heading=Math.PI/2;arrival.contact();
   for(let i=0;i<180;i++){
    arrival.speed=5;arrival.step(1/60,0,0,0,[]);
    assert.ok(!arrival.airborne,entry.name+' driveway launch');
   }
   assert.ok(Math.abs(arrival.y-floor)<1e-4,entry.name+' arrival height');
  }
  b.x=bay.x;b.z=bay.z;b.heading=bay.heading;b.contact();
  f.disembark(bay.x,bay.z-1.08,0,obstacles,b.y);
  assert.ok(Math.abs(f.y-floorAt(f.x,f.z))<1e-4,entry.name+' foot contact');
  assert.ok(home.inGarage(f)&&f.near(b),entry.name);
  assert.ok(f.mount(b,obstacles));
  for(let i=0;i<120;i++)f.step(1/60,b,0,0,obstacles);
  assert.ok(f.riding);
  const camera=new T.PerspectiveCamera();
  camera.position.set(x+8,2+home.y,z+2);
  home.cameraLimit(camera,new T.Vector3(x,home.y+1,z+2));
  assert.ok(camera.position.x<x+4.5*sz);
 }
});
