import {Batch} from './courier-model';
import {CourierView} from './courier-view';
import {patrolKit} from './police-view';
import type {Patrol} from './police';
import * as T from 'three';
import {loadTrafficCar, type prepareTrafficCar} from './traffic-car';
import {loadTrafficTruck,truckHeadlamps,type prepareTrafficTruck} from './traffic-truck';
import {TRUCK_TYPE,TRUCK_PAINTS,trafficShape,isPatrol} from '../server/traffic-vehicles.mjs';
import type {Obstacle} from './obstacle';
import {qualityPresets,type Quality} from './graphics-quality';
import {maxRoomTraffic} from './traffic-density.mjs';
type Car = [number,number,number,number,number,number,number,number,number?,number?];
type Frame = {at:number;cars:Car[];beams?:number[];brakes?:boolean[];steers?:number[]};
const carRenderDistance=650;
const highBeamGlareGain=5;
const highBeamGlareDistance=575;

// Hidden pool entries keep their simulation pose for sound and collisions.
// Rebuild the complete visual rig on its first visible frame.
class TrafficRig extends T.Group {
 override updateMatrixWorld(force?:boolean){
  if(this.visible)super.updateMatrixWorld(force);
 }
}

export function trafficGlareTarget(distance:number,facing:number,night:number,high:boolean){
 if(!high)return 0;
 return T.MathUtils.smoothstep(facing,.90,.995)
  *(1-T.MathUtils.smoothstep(distance,6,highBeamGlareDistance))
  *T.MathUtils.lerp(.07,.52,T.MathUtils.clamp(night,0,1));
}

function keepDistantGlowInView(shader:{vertexShader:string}){
 // Keep depth testing so nearer scenery still hides the light.
 shader.vertexShader=shader.vertexShader.replace(
  'gl_Position = projectionMatrix * mvPosition;',
  'gl_Position = projectionMatrix * mvPosition; gl_Position.z = min(gl_Position.z, gl_Position.w * 0.9999998);'
 );
}

function headlampGlowTexture(){
 const size=32,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const r=Math.hypot((x+.5)*2/size-1,(y+.5)*2/size-1);
  const offset=(x+y*size)*4;
  pixels.fill(255,offset,offset+3);
  pixels[offset+3]=Math.round(255*Math.max(0,1-r)**3);
 }
 const texture=new T.DataTexture(pixels,size,size);
 texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearFilter;
 texture.needsUpdate=true;
 return texture;
}

// Cluster the actual car/truck once. Only the body paint varies between
// instances. Headlight sprites and patrol lights remain independent.
function distantVehicle(model:T.Group,paint:T.Material){
 const trim=new Batch(8),body=new Batch(8),origin=new T.Vector3();
 model.updateMatrixWorld(true);
 model.traverseVisible(o=>{
  if(o instanceof T.Mesh)(o.material===paint?body:trim).add(o,origin);
 });
 const base=trim.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
 const panels=body.mesh(paint);
 panels.geometry.deleteAttribute('color');
 return (group:T.Group)=>{
  const shell=base.clone(),colored=panels.clone();
  shell.add(colored);group.add(shell);
  return {shell,colored};
 };
}
type DistantFactory=ReturnType<typeof distantVehicle>;
export class TrafficView {
 private farCar?:DistantFactory;
 private farTruck?:DistantFactory;
 private distant=new Map<T.Group,ReturnType<DistantFactory>>();
 inView?:(x:number,y:number,z:number,r:number)=>boolean;
 readonly patrols:Patrol[]=[];
 responding?:number;
 private kits=new Map<number,ReturnType<typeof patrolKit>>();
 private pool:T.Group[]=[];
 private frames:Frame[]=[];
 private template?:ReturnType<typeof prepareTrafficCar>;
 private truckTemplate?:ReturnType<typeof prepareTrafficTruck>;
 private glowTexture?:T.DataTexture;
 private models:ReturnType<ReturnType<typeof prepareTrafficCar>['create']>[]=[];
 private trucks:ReturnType<ReturnType<typeof prepareTrafficTruck>['create']>[]=[];
 private beams:T.SpotLight[]=[];
 private modelLoad?:Promise<void>;
 private modelLoadFailed=false;
 private beamCars:T.Group[]=[];
 private glows:{material:T.SpriteMaterial;sprites:T.Sprite[];dazzle:T.Sprite;carId:number}[]=[];
 private lightProfile:typeof qualityPresets[Exclude<Quality,'personalizado'>]['trafficLights']=qualityPresets.medio.trafficLights;
 private toEye=new T.Vector3();
 private forward=new T.Vector3();
 private previousClock=0;
 readonly couriers:CourierView;
 constructor(private scene:T.Scene,horn=()=>{},listener=()=>({x:Infinity,z:Infinity})){
  this.couriers=new CourierView(scene,horn,listener);
 }
 setQuality(quality:Quality){
  this.lightProfile=qualityPresets[quality==='personalizado'?'medio':quality].trafficLights;
  if(this.pool.length)this.configureBeams();
 }
 private configureBeams(){
  const count=this.lightProfile.groundBeams;
  while(this.beams.length<count){
   const beam=new T.SpotLight(0xffeed4,0,35,.45,.5,1);
   beam.name='npc-ground-headlight';
   this.beams.push(beam);
   this.scene.add(beam,beam.target);
  }
  // Visibility changes Three.js's shader cache key for every lit material.
  // Keep the count stable between graphics changes, even in daylight.
  for(const [i,beam] of this.beams.entries()){
   beam.visible=i<count;
   if(!beam.visible)beam.intensity=0;
  }
 }
 async preload(renderer?:T.WebGLRenderer){
  if(!this.pool.length)this.prepare(renderer);
  if(typeof window==='undefined')return;
  this.modelLoad??=Promise.all([
   this.template?undefined:loadTrafficCar().then(template=>{
   this.template=template;
   this.models=this.pool.slice(0,10).map((group,i)=>{
    const car=template.create();
    const kit=patrolKit();
    kit.group.visible=false;group.add(kit.group);this.kits.set(i,kit);
    this.farCar??=distantVehicle(car.model,car.body.material as T.Material);
    car.body.material=template.paints[i%template.paints.length];
    group.add(car.model);
    return car;
   });
   }).catch(error=>{
   this.modelLoadFailed=true;
   console.error('Falha ao carregar o carro do tráfego',error);
   }),
   this.truckTemplate?undefined:loadTrafficTruck().then(template=>{
    this.truckTemplate=template;
    this.trucks=this.pool.slice(0,10).map((group,i)=>{
     const truck=template.create();
     this.farTruck??=distantVehicle(truck.model,truck.cabPaint);
     truck.setPaint(i%TRUCK_PAINTS.length);
     truck.model.visible=false;
     group.add(truck.model);
     return truck;
    });
   }).catch(error=>{
    this.modelLoadFailed=true;
    console.error('Falha ao carregar o caminhão do tráfego',error);
   }),
  ]).then(()=>{});
  await this.modelLoad;
 }
 stageDistant(group:T.Group){
  this.farCar?.(group);
  this.farTruck?.(group);
 }
 private prepare(renderer?:T.WebGLRenderer,count=10){
  const glowTexture=this.glowTexture??=headlampGlowTexture();
  if(!this.pool.length){renderer?.initTexture(glowTexture);}
  for(let i=this.pool.length;i<count;i++){
   const group=new TrafficRig();group.visible=false;this.pool.push(group);this.scene.add(group);
   const material=new T.SpriteMaterial({map:glowTexture,color:0xffe5bd,
    blending:T.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false});
   material.onBeforeCompile=keepDistantGlowInView;
   const sprites=[-.50,.50].map(x=>{
    const glow=new T.Sprite(material);
    glow.name='npc-headlight-glow';
    glow.position.set(x,.56,1.975);
    glow.frustumCulled=false;
    glow.visible=false;
    group.add(glow);
    return glow;
   });
   const dazzle=new T.Sprite(material.clone());
   dazzle.name='npc-high-beam-glare';
   dazzle.position.set(0,.56,1.99);
   dazzle.frustumCulled=false;
   dazzle.material.opacity=0;
   dazzle.material.onBeforeCompile=shader=>{
    keepDistantGlowInView(shader);
    shader.fragmentShader=shader.fragmentShader.replace(
     '#include <alphamap_fragment>',
     `#include <alphamap_fragment>
     diffuseColor.a = min(1.0, diffuseColor.a * ${highBeamGlareGain.toFixed(1)});`
    );
   };
   dazzle.visible=false;
   group.add(dazzle);
   this.glows.push({material,sprites,dazzle,carId:0});
  }
  this.configureBeams();
 }
 receive(packet:{deliveries?:unknown;at?:unknown;cars?:unknown;beams?:unknown;brakes?:unknown;steers?:unknown}){
  if(typeof packet.at!=='number'||!Number.isFinite(packet.at)||!Array.isArray(packet.cars)||packet.cars.length>maxRoomTraffic)return;
  const cars=packet.cars;
  if(!cars.every(c=>Array.isArray(c)&&c.every(Number.isFinite)&&Number.isSafeInteger(c[0])&&c[0]>0&&
   (c[1]===TRUCK_TYPE?c.length===10&&Math.abs(c[8])<=.55&&Number.isInteger(c[9])&&c[9]>=0&&c[9]<TRUCK_PAINTS.length:
    c.length===8&&Number.isInteger(c[1])&&c[1]>=0&&c[1]<TRUCK_TYPE)))return;
  if(new Set(cars.map(c=>c[0])).size!==cars.length)return;
  if(this.frames.length&&packet.at<=this.frames[this.frames.length-1].at)return;
  if(!this.modelLoad)void this.preload();
  if(cars.length>this.pool.length)this.prepare(undefined,cars.length);
  this.couriers.receive(packet.deliveries,packet.at);
  const {beams,brakes,steers}=packet;
  this.frames.push({at:packet.at,cars,
   steers:Array.isArray(steers)&&steers.length===cars.length&&steers.every(v=>Number.isFinite(v)&&Math.abs(v)<=.55)?steers:undefined,
   beams:Array.isArray(beams)&&beams.length===cars.length&&beams.every(v=>v===0||v===1||v===2)?beams:undefined,
   brakes:Array.isArray(brakes)&&brakes.length===cars.length&&brakes.every(v=>typeof v==='boolean')?brakes:undefined,
  });
  if(this.frames.length>4)this.frames.shift();
 }
 render(clock:number,eye:T.Vector3,night=0){
  this.patrols.length=0;
  if(!this.frames.length)return;
  const time=clock-120;
  while(this.frames.length>2&&this.frames[1].at<=time)this.frames.shift();
  const a=this.frames[0],b=this.frames[1]??a;
  const t=T.MathUtils.clamp((time-a.at)/Math.max(1,b.at-a.at),0,1);
  const dt=this.previousClock?Math.max(0,Math.min(.2,(clock-this.previousClock)/1000)):0;
  this.previousClock=clock;
  const profile=this.lightProfile;
  const renderDistance=Math.max(carRenderDistance,profile.glow);
  const beamCars=this.beamCars;
  beamCars.length=0;

  this.pool.forEach((group,i)=>{
   const car=b.cars[i];
   const dx=car?car[2]-eye.x:0,dz=car?car[4]-eye.z:0;
   group.visible=group.userData.active=!!car&&dx*dx+dz*dz<renderDistance*renderDistance;
   if(!group.visible)return;
   const old=a.cars.find(c=>c[0]===car[0])??car;
   group.position.set(T.MathUtils.lerp(old[2],car[2],t),T.MathUtils.lerp(old[3],car[3],t),T.MathUtils.lerp(old[4],car[4],t));
   const delta=car[5]-old[5];
   group.rotation.set(T.MathUtils.lerp(old[6],car[6],t),old[5]+Math.atan2(Math.sin(delta),Math.cos(delta))*t,0,'YXZ');
   const speed=T.MathUtils.lerp(old[7],car[7],t);
   group.userData.speed=speed;
   group.userData.type=car[1];
   const truck=car[1]===TRUCK_TYPE;
   const inRange=dx*dx+dz*dz<carRenderDistance*carRenderDistance;
   // Only allocate models beyond the ten warm slots at visible distances.
   if(inRange&&truck&&!this.trucks[i]&&this.truckTemplate){
    this.trucks[i]=this.truckTemplate.create();
    group.add(this.trucks[i].model);
   }else if(inRange&&!truck&&!this.models[i]&&this.template){
    this.models[i]=this.template.create();
    group.add(this.models[i].model);
   }
   const carVisual=this.models[i],truckVisual=this.trucks[i];
   const patrol=inRange&&!!carVisual&&isPatrol(car[0],car[1]);
   let kit=this.kits.get(i);
   if(patrol){
    if(!kit){kit=patrolKit();this.kits.set(i,kit);group.add(kit.group)}
    kit.flash(clock,this.responding===car[0]);
    const {x,y,z}=group.position;
    this.patrols.push({id:car[0],x,y,z});
   }
   if(kit)kit.group.visible=patrol;
   if(carVisual)carVisual.model.visible=!truck&&inRange;
   if(truckVisual)truckVisual.model.visible=truck&&inRange;
   const visual=truck?truckVisual:carVisual;
   if(inRange)visual?.settle(group,car[0],dt);
   const mode=b.beams?.[i]??0;
   group.userData.beamMode=mode;
   const difference=this.toEye.subVectors(eye,group.position);
   const distance=difference.length();
   if(night>.05&&distance<profile.spot){
    group.userData.beamDistance=distance;
    beamCars.push(group);
   }
   // Keep interpolated poses, patrols and beam selection for physics, audio
   // and lights cast from behind the rider. Skip only visual animation.
   if(this.inView&&distance>75&&!this.inView(group.position.x,group.position.y+1,group.position.z,truck?16:8)){
    group.visible=false;
    return;
   }
   const factory=truck?this.farTruck:this.farCar;
   let lod=this.distant.get(group);
   const far=!!factory&&inRange&&distance>(truck?145:100);
   if(lod&&lod.shell.userData.truck!==truck){
    lod.shell.removeFromParent();this.distant.delete(group);lod=undefined;
   }
   if(far&&visual&&factory){
    if(!lod){
     lod=factory(group);lod.shell.userData.truck=truck;this.distant.set(group,lod);
    }
    if(truck&&truckVisual){
     truckVisual.setPaint(car[9]!);lod.colored.material=truckVisual.cabPaint;
    }else if(this.template)lod.colored.material=this.template.paints[patrol?0:car[0]%this.template.paints.length];
    visual.model.visible=false;
   }
   if(lod)lod.shell.visible=far;
   const facing=this.forward.set(0,0,1).applyQuaternion(group.quaternion).dot(difference)/Math.max(1,distance);
   const glow=this.glows[i];
   if(glow.carId!==car[0]){
    glow.carId=car[0];
    glow.dazzle.material.opacity=0;
    const mount=truck?truckHeadlamps:{x:.50,y:.56,z:1.975};
    glow.sprites[0].position.set(-mount.x,mount.y,mount.z);
    glow.sprites[1].position.set(mount.x,mount.y,mount.z);
    glow.dazzle.position.set(0,mount.y,mount.z+.015);
   }
   const visibility=T.MathUtils.smoothstep(facing,.12,.62)
     *(1-T.MathUtils.smoothstep(distance,profile.glow*.8,profile.glow));
   glow.material.opacity=visibility*(mode===2?.95:night*(mode===1?.84:.56));
   const size=Math.max(.34,distance*.015);
   for(const sprite of glow.sprites){
    sprite.visible=glow.material.opacity>.01;
    if(sprite.visible)sprite.scale.set(size,size,1);
   }
   const target=trafficGlareTarget(distance,facing,night,mode!==0);
   const glare=glow.dazzle.material;
   const response=target>glare.opacity?8:4.5;
   glare.opacity=T.MathUtils.lerp(glare.opacity,target,1-Math.exp(-dt*response));
   glow.dazzle.visible=glare.opacity*highBeamGlareGain>.007;
   if(glow.dazzle.visible){
    const haloSize=Math.max(4+T.MathUtils.clamp(distance,3,115)*.07,distance*.065);
    glow.dazzle.scale.set(haloSize,haloSize,1);
   }
   if(!visual||!inRange||far)return;
   visual.lamps.emissiveIntensity=mode===2?3+night*4:.03+night*(mode===1?4:1.5);
   visual.brakeLamps.emissiveIntensity=night*.4+(b.brakes?.[i]?4:0);
   if(truck&&truckVisual){
    truckVisual.setPaint(car[9]!);
    truckVisual.animate(speed,dt,T.MathUtils.lerp(old[8]??0,car[8]??0,t));
   }else if(carVisual&&this.template){
    const steering=b.steers?.[i]??0;
    const oldSteering=a.steers?.[a.cars.indexOf(old)]??steering;
    for(const pivot of carVisual.frontWheels)pivot.rotation.y=T.MathUtils.lerp(oldSteering,steering,t);
    carVisual.body.material=this.template.paints[patrol?0:car[0]%this.template.paints.length];
    const spin=speed*dt/carVisual.radius;
    if(spin)for(const wheel of carVisual.wheels)wheel.rotateX(spin);
   }
  });
  if(beamCars.length>profile.groundBeams)beamCars.sort((a,b)=>a.userData.beamDistance-b.userData.beamDistance);
  const beamCount=Math.min(profile.groundBeams,beamCars.length);
  for(let i=0;i<beamCount;i++){
   const car=beamCars[i];
   const beam=this.beams[i];
   const truck=car.userData.type===TRUCK_TYPE;
   beam.position.set(0,truck?truckHeadlamps.y:.52,truck?truckHeadlamps.z:1.98).applyQuaternion(car.quaternion).add(car.position);
   beam.target.position.set(0,-.35,truck?22:18).applyQuaternion(car.quaternion).add(car.position);
   const high=car.userData.beamMode!==0;
   beam.distance=high?profile.high:profile.low;
   const fade=1-T.MathUtils.smoothstep(car.userData.beamDistance,profile.spot*.75,profile.spot);
   beam.intensity=night*(high?74:25)*fade;
  }
  for(let i=beamCount;i<profile.groundBeams;i++)this.beams[i].intensity=0;
 }
 private soundSlots=Array.from({length:4},()=>({position:new T.Vector3(),d2:0,speed:0,truck:false}));
 private nearby:typeof this.soundSlots=[];
 // Consumed synchronously by Sound.updateTraffic. Keep stable order on ties.
 nearbySounds(listener:{x:number;y:number;z:number}){
  const nearby=this.nearby;
  nearby.length=0;
  for(const group of this.pool){
   if(!group.userData.active)continue;
   const position=group.position;
   const d2=(listener.x-position.x)**2+(listener.y-position.y)**2+(listener.z-position.z)**2;
   if(d2>=60*60)continue;
   let index=nearby.length;
   while(index&&nearby[index-1].d2>d2)index--;
   if(index===4)continue;
   const slot=nearby.length===4?nearby.pop()!:this.soundSlots[nearby.length];
   slot.position.copy(position);slot.d2=d2;slot.speed=group.userData.speed;slot.truck=group.userData.type===TRUCK_TYPE;
   for(let i=nearby.length;i>index;i--)nearby[i]=nearby[i-1];
   nearby[index]=slot;
  }
  return nearby;
 }
 hasCarNear(x:number,z:number,range:number){
  return this.frames.at(-1)?.cars.some(car=>Math.hypot(car[2]-x,car[4]-z)<range)??false;
 }
 crashObstacles():Obstacle[]{
  return this.pool.filter(g=>g.userData.active).map(g=>{
   const {x,y,z}=g.position,h=g.rotation.y,speed=g.userData.speed;
   const shape=trafficShape(g.userData.type);
   return {x,z,angle:h,r:g.userData.type===TRUCK_TYPE?Math.hypot(shape.w,shape.l):2.2,halfX:shape.w,halfZ:shape.l,moving:{
    floor:y,roof:y+shape.height,vx:Math.sin(h)*speed,vz:Math.cos(h)*speed
   }};
  });
 }
 clear(){
  this.couriers.clear(true);
  this.patrols.length=0;
  for(const group of this.pool)group.visible=group.userData.active=false;
  for(const beam of this.beams)beam.intensity=0;
  for(const glow of this.glows){glow.carId=0;glow.dazzle.material.opacity=0}
  this.beamCars.length=0;
  this.frames.length=0;
  this.previousClock=0;
  if(this.modelLoadFailed){
   this.modelLoadFailed=false;
   this.modelLoad=undefined;
  }
 }
}
