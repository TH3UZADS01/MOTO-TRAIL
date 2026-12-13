import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CrashBody,CrashState} from '../src/crash';
import {Ride} from '../src/riding';
import {createBike,disposeBike} from '../src/vehicle-models';
import {CrashView} from '../src/crash-view';
import {OnFoot} from '../src/on-foot';
import {ground} from '../src/terrain';
import {getVehicle} from '../src/vehicles';

for(const speed of [3,65])test(`loop-out preserves momentum at ${speed} m/s`,()=>{
 const r=new Ride();r.speed=speed;r.wheelie=1.7;(r as any).wheelieAngularVelocity=2;
 r.beginCrash('loop-out');const c=r.crash!;
 assert.ok(Math.abs(Math.hypot(c.incoming.x,c.incoming.z)-speed)<1e-8);
 assert.ok(c.bike.angular.length()>1.99);
 const p=c.bike.position.clone(),q=c.bike.orientation.clone();r.step(1/60,0,0,0,[]);
 assert.ok(c.bike.position.distanceTo(p)>.01);assert.ok(q.angleTo(c.bike.orientation)>.001);
});
for(const [name,floor] of [['flat',()=>0],['downhill',(x:number,z:number)=>-.15*z],['cross slope',(x:number,z:number)=>.2*x],['chunk seam',(x:number,z:number)=>.1*Math.abs(z-16)]] as const){
 for(const fps of [30,60,144])test(`crash terrain support ${name} at ${fps} FPS`,()=>{
  const b=new CrashBody(new T.Vector3(.4,.85,.4));b.position.set(0,2,15);b.velocity.set(8,0,45);b.angular.set(2,.3,1);
  for(let i=0;i<fps*30;i++){b.step(1/fps,[],floor,()=>.45);assert.ok(b.clearance(floor)>-1e-6)}
  assert.ok(b.velocity.length()<1,`speed ${b.velocity.length()}`);assert.ok(Number.isFinite(b.position.y));
 });
}
test('distance depends on speed and surface, with consistent FPS',()=>{
 function slide(speed:number,mu:number,fps=60){const b=new CrashBody();b.position.y=.65;b.velocity.z=speed;for(let i=0;i<fps*20;i++)b.step(1/fps,[],()=>0,()=>mu);assert.ok(b.sleeping);return b.position.z}
 assert.ok(slide(30,.45)>slide(10,.45)*5);assert.ok(slide(20,.25)>slide(20,.5)*1.8);
 assert.ok(Math.abs(slide(20,.45,30)-slide(20,.45,144))<.2);
});
test('bike and rider tip during the slide, stay supported and stop promptly on grass',()=>{
 const floor=()=>0;
 for(const fps of [30,60,120])for(const pitch of [0,1.45]){
  const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,0,0));
  const c=new CrashState('slide',new T.Vector3(),q,new T.Vector3(0,0,22),new T.Vector3(pitch?1:0,0,0));
  const rider=c.detach(new T.Vector3(),q,new T.Vector3(0,.88,0),new T.Vector3(.4,.85,.43));
  for(const body of [c.bike,rider]){
   const start=body.position.clone();
   let touched=false,slidOnSide=false;
   for(let i=0;i<fps*3&&!body.sleeping;i++){
    body.step(1/fps,[],floor,()=>.30);
    touched ||= body.grounded;
    if(touched)assert.ok(Math.abs(body.clearance(floor))<.005);
    const bank=new T.Vector3(1,0,0).applyQuaternion(body.orientation).y;
    if((i+1)/fps<=.45&&Math.abs(bank)>.95&&body.velocity.length()>2)slidOnSide=true;
   }
   assert.ok(slidOnSide&&body.sleeping);
   const travel=Math.hypot(body.position.x-start.x,body.position.z-start.z);
   assert.ok(travel>4&&travel<(body===rider?12:17),`travel ${travel} m at ${fps} FPS`);
  }
 }
});
test('a rider landing across a fallen wheel clears the motorcycle before standing',()=>{
 const spawn=new Ride();
 for(const fps of [30,60,120]){
  const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2);
  const c=new CrashState('slide',new T.Vector3(spawn.x,spawn.y,spawn.z),q,new T.Vector3(),new T.Vector3());
  const rider=c.detach(new T.Vector3(spawn.x,spawn.y,spawn.z+.85),q,c.bike.center.clone(),new T.Vector3(.4,.85,.43));
  for(let i=0;i<fps*4;i++)c.step(1/fps,[]);
  assert.ok(c.bike.sleeping&&rider.sleeping);
  assert.ok(rider.position.z-c.bike.position.z>1.3);
  for(const body of [c.bike,rider])assert.ok(Math.abs(body.clearance())<.005);
 }
});
test('Africa Twin releases the rider sideways from the current saddle and rests on the model',()=>{
 const r=new Ride(),bike=createBike('africaTwin'),scene=new T.Scene(),view=new CrashView(),foot=new OnFoot();
 try{
  r.spec=getVehicle('africaTwin');r.speed=18;r.lean=.55;
  scene.add(bike.root);bike.root.position.set(r.x-1,r.y,r.z);
  r.beginCrash('slide');
  const c=r.crash!,saddle=bike.rider.position.clone().applyQuaternion(c.bike.orientation).add(c.bike.origin());
  view.update(bike,r,scene,foot,0);
  assert.ok(c.rider!.origin().distanceTo(saddle)<1e-5);
  const lateral=new T.Vector3(Math.cos(r.heading),0,-Math.sin(r.heading));
  assert.ok(c.rider!.velocity.dot(lateral)<-1);
  for(let i=0;i<300&&foot.riding;i++){
   r.step(1/60,0,0,0,[]);view.update(bike,r,scene,foot,1/60);
  }
  assert.equal(foot.mode,'WALKING');
  assert.ok(c.bike.sleeping&&c.rider!.sleeping);
  assert.ok(c.rider!.position.distanceTo(c.bike.position)>1.2);
  bike.rider.visible=false;
  bike.body.updateWorldMatrix(true,true);
  let lowest=Infinity;
  const p=new T.Vector3();
  bike.body.traverseVisible(o=>{
   if(!(o instanceof T.Mesh))return;
   const vertices=o.geometry.getAttribute('position');
   for(let i=0;i<vertices.count;i++){
    p.fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld);
    lowest=Math.min(lowest,p.y);
   }
  });
  assert.ok(Math.abs(lowest-ground(c.bike.position.x,c.bike.position.z))<.03);
 }finally{view.reset();disposeBike(bike)}
});
test('a tipped or inverted bike settles on the side that hit the ground',()=>{
 for(const pitch of [0,Math.PI/2,Math.PI])for(const side of [-1,1])for(const slope of [0,.12]){
  const floor=(x:number)=>slope*x,normal=new T.Vector3(-slope,1,0).normalize();
  const b=new CrashBody();b.position.y=2;
  b.orientation.setFromEuler(new T.Euler(pitch,0,side*.45,'ZXY'));
  const right=()=>new T.Vector3(1,0,0).applyQuaternion(b.orientation);
  const initialSide=Math.sign(right().dot(normal));
  for(let i=0;i<600&&!b.sleeping;i++)b.step(1/60,[],floor,()=>.48);
  assert.ok(b.sleeping);
  assert.ok(initialSide*right().dot(normal)>.999);
  assert.ok(Math.abs(b.clearance(floor))<.001);
 }
});
test('frontal and lateral obstacles resolve without tunnelling',()=>{
 for(const o of [{x:0,z:2,r:.1},{x:0,z:2,r:3,halfX:3,halfZ:.05,angle:.4}]){
  const b=new CrashBody();b.position.set(0,1,0);b.velocity.set(0,0,70);b.step(.1,[o],()=>0);
  assert.ok(b.position.z<2);assert.ok(b.velocity.z<70);
 }
 const c=new CrashState('collision',new T.Vector3(),new T.Quaternion(),new T.Vector3(0,0,30),new T.Vector3());
 c.bike.velocity.set(0,0,0);const p=c.detach(new T.Vector3(0,1,0),new T.Quaternion(),new T.Vector3(),new T.Vector3(.4,.8,.4));
 assert.equal(p.velocity.z,30);
});
test('detached rider sheds momentum quickly on contact across surfaces and frame rates',()=>{
 for(const speed of [8,20])for(const mu of [.24,.48])for(const fps of [30,120]){
  const crash=new CrashState('slide',new T.Vector3(),new T.Quaternion(),new T.Vector3(0,0,speed),new T.Vector3());
  const rider=crash.detach(new T.Vector3(),new T.Quaternion(),crash.bike.center.clone(),crash.bike.half.clone());
  for(const body of [rider,crash.bike])for(let i=0;i<fps*12;i++)body.step(1/fps,[],()=>0,()=>mu);
  assert.ok(rider.sleeping&&rider.position.z>0);
  const previousBikeDistance=speed**2/(2*mu*9.81);
  assert.ok(rider.position.z<previousBikeDistance*.45);
  assert.ok(crash.bike.sleeping&&crash.bike.position.z<previousBikeDistance*.55);
 }
});
test('visible rider touches terrain while sliding after impact',()=>{
 const r=new Ride(),bike=createBike('pop'),scene=new T.Scene(),view=new CrashView(),foot=new OnFoot();
 scene.add(bike.root);bike.root.position.set(r.x,r.y,r.z);bike.root.rotation.z=.8;
 r.speed=14;r.beginCrash('collision');view.update(bike,r,scene,foot,0);
 let contacts=0;
 for(let i=0;i<180;i++){
  r.step(1/60,0,0,0,[]);view.update(bike,r,scene,foot,1/60);
  const pilot=r.crash!.rider!;
  if(!pilot.grounded||pilot.velocity.length()<1||i%5!==0)continue;
  let gap=Infinity;const point=new T.Vector3();
  bike.rider.updateWorldMatrix(true,true);
  bike.rider.traverseVisible(o=>{
   if(!(o instanceof T.Mesh))return;
   const vertices=o.geometry.getAttribute('position');
   for(let j=0;j<vertices.count;j++){
    point.fromBufferAttribute(vertices,j).applyMatrix4(o.matrixWorld);
    gap=Math.min(gap,point.y-ground(point.x,point.z));
   }
  });
  assert.ok(gap>=0&&gap<.007);contacts++;
 }
 assert.ok(contacts>1);view.reset();disposeBike(bike);
});
test('visual detach preserves world transform and recovery restores walking and riding',()=>{
 const r=new Ride(),b=createBike('pop'),scene=new T.Scene(),view=new CrashView(),foot=new OnFoot();scene.add(b.root);
 b.root.position.set(r.x,r.y,r.z);b.root.rotation.y=r.heading;scene.updateMatrixWorld(true);
 const p=b.rider.getWorldPosition(new T.Vector3()),q=b.rider.getWorldQuaternion(new T.Quaternion());r.speed=12;r.beginCrash('collision');
 view.update(b,r,scene,foot,0);
 assert.equal(b.rider.parent,scene);assert.ok(b.rider.position.distanceTo(p)<1e-6);assert.ok(b.rider.quaternion.angleTo(q)<1e-6);
 for(let i=0;i<1800&&foot.riding;i++){r.step(1/60,0,0,0,[]);view.update(b,r,scene,foot,1/60)}
 assert.equal(foot.mode,'WALKING');assert.ok(foot.y>=ground(foot.x,foot.z));assert.equal(b.rider.parent,b.body);
 const end={x:r.x,z:r.z};view.reset();r.liftHere();assert.equal(r.fallen,false);assert.deepEqual({x:r.x,z:r.z},end);
 foot.reset();r.step(1/60,1,0,0,[]);assert.ok(Number.isFinite(r.speed));disposeBike(b);
});

test('walking after a loop-out keeps shoulders, hips and helmet upright',()=>{
 const r=new Ride(),bike=createBike('pop'),scene=new T.Scene(),view=new CrashView(),foot=new OnFoot();
 const rig=bike.riderRig;
 scene.add(bike.root);bike.root.position.set(r.x,r.y,r.z);
 r.speed=5;r.wheelie=1.7;r.lean=.3;r.bodyLean=-1;
 bike.body.rotation.set(-r.wheelie,0,r.lean);
 const seatedPose=()=>rig.update(r.speed,.4,1/60,false,r.bodyLean,0,false,r.wheelie,r.lean);
 for(let i=0;i<120;i++)seatedPose();
 r.beginCrash('loop-out');view.update(bike,r,scene,foot,0);
 for(let i=0;i<1800&&foot.riding;i++){r.step(1/60,0,0,0,[]);view.update(bike,r,scene,foot,1/60)}
 assert.equal(foot.mode,'WALKING');
 for(const stride of [0,1]){
  seatedPose();rig.onFoot(foot.x,foot.y,foot.z,foot.heading,1,foot.side,.8,stride,0);
  for(const joint of [rig.hips,rig.torso,rig.head]){
   const up=new T.Vector3(0,1,0).applyQuaternion(joint.getWorldQuaternion(new T.Quaternion()));
   assert.ok(up.y>.9999);
   assert.ok(Math.abs(joint.position.x)<.001);
  }
 }
 view.reset();disposeBike(bike);
});

test('traffic separates a light contact and strong hits use the existing crash and recovery',()=>{
 const r=new Ride(()=>0);
 const hit={id:1,carId:2,playerId:'rider',kind:'side' as const,x:2,z:1,nx:1,nz:0,
   speed:2,vx:3,vz:2,intensity:2,fallen:false};
 r.applyTrafficImpact(hit);
 assert.equal(r.x,2);assert.equal(r.speed,2);assert.equal(r.fallen,false);
 r.applyTrafficImpact({...hit,intensity:14,fallen:true});
 assert.ok(r.crash instanceof CrashState);
 assert.equal(r.crash.bike.velocity.x,3);
 assert.equal(r.crash.bike.velocity.z,2);
 assert.ok(r.fallen);
 r.liftHere();assert.equal(r.fallen,false);assert.equal(r.crash,undefined);
});

test('a moving traffic car separates a fallen bike without hitting one above its roof',()=>{
 const car={x:0,z:0,angle:0,r:2.2,halfX:.875,halfZ:2,moving:{floor:0,roof:1.2,vx:0,vz:8}};
 const bike=new CrashBody();
 bike.position.set(0,.65,2.05);bike.sleeping=true;
 bike.step(1/60,[car],()=>0,()=>.48);
 assert.ok(bike.position.z>=2.37 && bike.velocity.z>0 && !bike.sleeping);
 bike.position.set(0,4,2.05);bike.sleeping=true;
 bike.step(1/60,[car],()=>0,()=>.48);
 assert.equal(bike.position.z,2.05);assert.equal(bike.sleeping,true);
});
