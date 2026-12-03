import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {Box3,Mesh,MeshStandardMaterial,Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareTrafficTruck,truckHeadlamps} from '../src/traffic-truck';
import {TRAFFIC_TRUCK,TRUCK_PAINTS,TRUCK_TYPE} from '../server/traffic-vehicles.mjs';
import {TrafficView} from '../src/traffic-view';
import {trafficContact,TrafficContacts} from '../server/traffic-contacts.mjs';
import {RoomTraffic} from '../server/traffic.mjs';

test('the truck keeps its original cargo and materials and rolls on six correctly placed hubs',async()=>{
 const file=readFileSync(new URL('../public/models/low_poly_truck.glb',import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'');
 const material=(name:string)=> (scene.getObjectByName(name) as Mesh<never,MeshStandardMaterial>).material;
 const cargo=material('Box_Box_0'),glass=material('Cab_Glass_0'),originalPaint=material('Cab_Paint2_0');
 const template=prepareTrafficTruck(scene),a=template.create(),b=template.create();
 const part=(model:typeof a.model,name:string)=>model.getObjectByName(name) as Mesh<never,MeshStandardMaterial>;
 a.setPaint(1);b.setPaint(3);
 assert.equal(part(a.model,'Cab_Paint2_0').material.color.getHex(),TRUCK_PAINTS[1]);
 assert.equal(part(b.model,'Cab_Paint2_0').material.color.getHex(),TRUCK_PAINTS[3]);
 assert.equal(part(a.model,'Door_Paint2_0').material,part(a.model,'Cab_Paint2_0').material);
 assert.notEqual(part(a.model,'Cab_Paint2_0').material,originalPaint);
 assert.equal(part(a.model,'Box_Box_0').material,cargo);
 assert.equal(part(b.model,'Box_Box_0').material,cargo);
 assert.equal(part(a.model,'Cab_Glass_0').material,glass);
 assert.notEqual(a.lamps,b.lamps);
 assert.notEqual(a.brakeLamps,b.brakeLamps);
 assert.ok(a.lamps.emissive.r>0&&a.brakeLamps.emissive.r>0);
 a.model.updateMatrixWorld(true);
 assert.ok(new Box3().setFromObject(part(a.model,'BumperInterior_Light_white_0'),true).containsPoint(new Vector3(truckHeadlamps.x,truckHeadlamps.y,truckHeadlamps.z-.02)));
 const extent=new Box3().setFromObject(a.model,true);
 assert.ok(Math.abs(extent.min.y)<.001);
 assert.ok(Math.abs(extent.max.z-TRAFFIC_TRUCK.l)<.001);
 assert.ok(Math.abs(extent.max.y-TRAFFIC_TRUCK.height)<.03);
 assert.equal(a.wheels.length,6);
 assert.equal(a.frontWheels.length,2);
 const hubs=a.wheels.map(wheel=>wheel.getWorldPosition(new Vector3()));
 const initial=a.wheels.map(wheel=>wheel.quaternion.clone());
 a.animate(7,.1,.32);
 a.wheels.forEach((wheel,i)=>{
  assert.ok(wheel.quaternion.angleTo(initial[i])>1);
  assert.ok(wheel.getWorldPosition(new Vector3()).distanceTo(hubs[i])<.001);
  assert.equal(wheel.parent!.rotation.y,i<2 ? .32 : 0);
  const tire=wheel.children[0] as Mesh;
  tire.updateWorldMatrix(true,false);
  const index=tire.geometry.index!,position=tire.geometry.getAttribute('position');
  const point=new Vector3();
  let bottom=Infinity;
  for(let j=0;j<index.count;j++){
   point.fromBufferAttribute(position,index.getX(j)).applyMatrix4(tire.matrixWorld);
   bottom=Math.min(bottom,point.y);
  }
  assert.ok(Math.abs(bottom)<.02);
 });
});

test('the shared simulation produces a truck less often and keeps its paint, steering and spacing in sync',()=>{
 const room=new RoomTraffic(1),sc=room.route.sections.find(s=>s.road==='main'&&s.dir===1)!;
 const [x,y,z]=room.route.lane[sc.start+10];
 const observed=[];
 for(let id=1;id<=14;id++){
  room.cars=[];
  room.nextId=id;
  room.step([{x,y,z}],1000+100*id);
  assert.equal(room.cars.length,1);
  observed.push(room.cars[0]);
 }
 const trucks=observed.filter(c=>c.type===TRUCK_TYPE);
 assert.equal(trucks.length,2);
 const truck=trucks[0],car=observed[0];
 truck.offset=0;truck.segment=sc.start+10;
 car.offset=0;car.segment=sc.start+14;
 room.cars=[truck,car];
 const leader=room.following().get(truck.id)!;
 assert.equal(leader.minimumGap,room.minGap+TRAFFIC_TRUCK.l-2);
 room.cars=[truck];
 const bend=room.route.path.limits.findIndex((limit,i)=>i>sc.start+12&&i<sc.end&&limit<8);
 assert.ok(bend>0);
 truck.segment=bend-10;
 [truck.x,truck.y,truck.z]=room.route.lane[truck.segment];
 let turned=false;
 const paint=truck.paint;
 for(let i=1;i<300;i++){
  room.step([truck],2400+100*i,undefined,[]);
  const packet=room.packet().cars.find(c=>c[0]===truck.id)!;
  assert.equal(packet[9],paint);
  assert.ok(Math.abs(packet[8])<=.55);
  turned ||= Math.abs(packet[8])>.02;
 }
 assert.ok(turned);
});

test('the truck has its own body and roof collision bounds and reuses existing headlight slots',()=>{
 const car={id:1,x:0,y:0,z:0,heading:0},truck={...car,type:TRUCK_TYPE};
 const start={x:0,y:2.3,z:-6,heading:0,speed:12,vehicleId:'pop'};
 const end={...start,z:-4};
 assert.ok(trafficContact(start,end,truck,truck,.16));
 assert.equal(trafficContact(start,end,car,car,.16),undefined);
 const contacts=new TrafficContacts();
 contacts.record([truck],1000);
 contacts.record([truck],1200);
 assert.ok(contacts.detect(start,end,1120,1280));
 const scene=new Scene(),view=new TrafficView(scene);
 const packet=[1,TRUCK_TYPE,0,0,15,0,0,12,.30,2];
 view.receive({at:1000,cars:[packet],beams:[1]});
 view.render(1120,new Vector3(0,2,22),1);
 const obstacle=view.crashObstacles()[0];
 assert.equal(obstacle.halfZ,TRAFFIC_TRUCK.l);
 assert.equal(obstacle.moving?.roof,TRAFFIC_TRUCK.height);
 const beam=scene.children.find(o=>o.name==='npc-ground-headlight')!;
 assert.ok(Math.abs(beam.position.y-truckHeadlamps.y)<.001);
 assert.ok(Math.abs(beam.position.z-(15+truckHeadlamps.z))<.001);
});
