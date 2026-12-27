import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Box3,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {Ride} from '../src/riding';
import {getVehicle} from '../src/vehicles';

test('R15 uses its own idle, acceleration and coast loops without the GSX',async()=>{
 const {Sound}=await import('../src/audio');
 const sound=new Sound();
 Object.assign(sound,{ready:true,ctx:{currentTime:0},vehicle:'r15',volume:1,requestIdleAudio:()=>{}});
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const layers=['idle','on','off','gsx'].map(mode=>({
  bank:mode==='gsx'?'gsx750':'r15',idle:mode==='idle',idleSound:'r15-idle',load:mode==='on'||mode==='gsx',
  source:{playbackRate:param()},filter:{frequency:param()},gain:{gain:param()}
 }));
 sound.layers=layers as unknown as typeof sound.layers;
 for(const i of [0,1,2]){
  sound.update(i?15:0,i?2:1,i===1?1:0,false,0,{ratio:i?.75:0});
  layers.forEach((layer,j)=>assert.equal(layer.gain.gain.value>0,i===j));
 }
 const ride=new Ride();ride.spec=getVehicle('r15');
 const gains=new Set<number>();
 for(let i=0;i<120;i++){
  ride.step(1/60,1,1,0,[]);
  sound.update(ride.speed,ride.gear,ride.engineThrottle,false,ride.audioBrakeInput,ride.engine);
  if(ride.engine.limiting)gains.add(layers[1].gain.gain.value);
 }
 assert.ok(Math.min(...gains)>0&&Math.max(...gains)>Math.min(...gains));
 assert.notDeepEqual(getVehicle('r15').gearRatios,getVehicle('gsx750').gearRatios);
});

test('R15 wheel contacts, suspension and headlamp follow the imported mounts',()=>{
 const bike=createBike('r15');
 bike.root.updateMatrixWorld(true);
 const [rear,front]=bike.wheels;
 const center=(wheel:typeof rear)=>wheel.getWorldPosition(new Vector3());
 for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel,true).min.y)<.003);
 assert.ok(Math.abs(center(front).z-center(rear).z-getVehicle('r15').wheelbase)<.001);
 assert.equal(bike.headlight.lens.parent,bike.body);
 assert.equal(bike.brakeLight.lens.name,'Body_TailLens');
 const before=center(front);
 bike.setSuspension(.06,.04);
 assert.ok(Math.abs(center(front).y-before.y-.06)<.001);
 assert.ok(center(front).z<before.z);
 assert.ok(center(rear).y>.32);
});

test('R15 keeps its mirrors on the fairing and clears the rear light',()=>{
 const bike=createBike('r15');
 const mounts=bike.body.children.filter(o=>o.name==='FactoryMirror');
 assert.equal(mounts.length,2);
 const mirrors=mounts.map(m=>m.getObjectByName('R15 mirror glass')!);
 const positions=mirrors.map(m=>m.getWorldPosition(new Vector3()));
 bike.setSteering(.45);
 for(const [i,mirror] of mirrors.entries()){
  assert.ok(mirror.getWorldPosition(new Vector3()).distanceTo(positions[i])<1e-6);
  const normal=mirror.localToWorld(new Vector3(0,0,-1)).sub(positions[i]).normalize();
  assert.ok(normal.x*positions[i].x<0&&normal.y>.4&&normal.z<-.65);
  assert.ok(positions[i].y>1.1);
  assert.ok(Math.abs(positions[i].x)>.27);
 }
 bike.applyStyle({mirrors:'r1200gs'});
 assert.ok(mounts.every(m=>!m.visible));
 bike.applyStyle({});
 assert.ok(mounts.every(m=>m.visible));
 const plate=new Box3().setFromObject(bike.licensePlate.frame,true);
 const light=new Box3().setFromObject(bike.brakeLight.lens,true);
 const signals=new Box3().setFromObject(bike.body.getObjectByName('Clear indicators')!,true);
 assert.ok(plate.max.y<signals.min.y&&signals.max.y<light.min.y);
 assert.ok(signals.min.x<plate.min.x&&signals.max.x>plate.max.x);
 assert.ok(plate.max.z<light.min.z);
});

test('R15 lifts in first gear with rearward input and clutch release',()=>{
 const ride=new Ride();ride.spec=getVehicle('r15');
 let peak=0;
 for(let i=0;i<120;i++){
  ride.step(1/60,1,0,0,[],false,-1,false,false,i<30?1:0);
  peak=Math.max(peak,ride.wheelie);
 }
 assert.ok(peak>.25&&!ride.fallen);
});

test('R15 GPS sits above the steering stem like a dashboard',()=>{
 const bike=createBike('r15');
 bike.applyStyle({kit:{gps:'on'}});
 const mount=bike.steering.getObjectByName('kit-gps')!;
 const cradle=mount.children.find(child=>child.type==='Group')!;
 const center=cradle.getWorldPosition(new Vector3());
 assert.ok(Math.abs(center.x)<1e-6);
 assert.ok(center.y>.94&&center.y<1&&center.z>.38&&center.z<.45);
 bike.applyStyle({});
 assert.equal(mount.visible,false);
 disposeBike(bike);
});

test('R15 hands follow the clip-on centres and axes through steering and throttle',()=>{
 const bike=createBike('r15');
 try{
  for(const angle of [-.42,0,.42])for(const throttle of [0,1]){
   bike.setSteering(angle);
   for(let i=0;i<60;i++)bike.riderRig.update(8,angle,1/60,true,0,throttle);
   for(const {hand,side} of bike.riderRig.limbs){
    const center=bike.steering.worldToLocal(hand.getWorldPosition(new Vector3()));
    const axis=bike.steering.worldToLocal(hand.localToWorld(new Vector3(side,0,0))).sub(center).normalize();
    // Cross sections of the imported rubber at 250 and 290 mm from the stem.
    const inner=new Vector3(side*.25,.046,-.040);
    const outer=new Vector3(side*.29,.030,-.066);
    assert.ok(center.distanceTo(inner.clone().lerp(outer,.5))<.004);
    assert.ok(axis.angleTo(outer.sub(inner))<.03);
   }
  }
 }finally{disposeBike(bike)}
});

test('R15 can lift in second with a pull and clutch release but stays planted with neutral posture',()=>{
 for(const kmh of [30,40,50])for(const lean of [-1,0]){
  const ride=new Ride();ride.spec=getVehicle('r15');ride.gear=2;ride.speed=kmh/3.6;
  let peak=0;
  for(let i=0;i<120;i++){
   ride.step(1/60,1,0,0,[],false,lean,false,false,i<30?1:0);
   peak=Math.max(peak,ride.wheelie);
  }
  assert.equal(ride.gear,2);
  assert.ok(!ride.fallen);
  // Less RPM headroom remains for the clutch release near the gear limit.
  assert.ok(lean===0?peak===0:peak>(kmh===50?.08:.25),kmh+' km/h, lean '+lean+', lift '+peak);
 }
});
