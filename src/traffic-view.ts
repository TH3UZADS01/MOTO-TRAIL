import * as T from 'three';
import {loadTrafficCar, type prepareTrafficCar} from './traffic-car';
import type {Obstacle} from './obstacle';
import {qualityPresets,type Quality} from './graphics-quality';
type Car = [number,number,number,number,number,number,number,number];
type Frame = {at:number;cars:Car[];beams?:number[];brakes?:boolean[]};
const carRenderDistance=650;
const highBeamGlareGain=5;
const highBeamGlareDistance=575;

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

export class TrafficView {
 private pool:T.Group[]=[];
 private frames:Frame[]=[];
 private template?:ReturnType<typeof prepareTrafficCar>;
 private models:ReturnType<ReturnType<typeof prepareTrafficCar>['create']>[]=[];
 private beams:T.SpotLight[]=[];
 private beamCars:T.Group[]=[];
 private glows:{material:T.SpriteMaterial;sprites:T.Sprite[];dazzle:T.Sprite;carId:number}[]=[];
 private glowTexture?:T.DataTexture;
 private lightProfile:typeof qualityPresets[Exclude<Quality,'personalizado'>]['trafficLights']=qualityPresets.medio.trafficLights;
 private toEye=new T.Vector3();
 private forward=new T.Vector3();
 private previousClock=0;
 constructor(private scene:T.Scene){}
 setQuality(quality:Quality){
  this.lightProfile=qualityPresets[quality==='personalizado'?'medio':quality].trafficLights;
 }
 private prepare(){
  this.glowTexture=headlampGlowTexture();
  for(let i=0;i<10;i++){
   const group=new T.Group();group.visible=false;this.pool.push(group);this.scene.add(group);
   const material=new T.SpriteMaterial({map:this.glowTexture,color:0xffe5bd,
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
  const pool=this.pool;
  if(typeof window!=='undefined')void loadTrafficCar().then(template=>{
   if(this.pool!==pool)return;
   this.template=template;
   this.models=pool.map(group=>{const car=template.create();group.add(car.model);return car});
  }).catch(error=>console.error('Falha ao carregar o carro do tráfego',error));
 }
 receive(packet:{at?:unknown;cars?:unknown;beams?:unknown;brakes?:unknown}){
  if(typeof packet.at!=='number'||!Number.isFinite(packet.at)||!Array.isArray(packet.cars)||packet.cars.length>10)return;
  const cars=packet.cars;
  if(!cars.every(c=>Array.isArray(c)&&c.length===8&&c.every(Number.isFinite)&&Number.isSafeInteger(c[0])&&c[0]>0&&Number.isInteger(c[1])&&c[1]>=0&&c[1]<3))return;
  if(new Set(cars.map(c=>c[0])).size!==cars.length)return;
  if(this.frames.length&&packet.at<=this.frames[this.frames.length-1].at)return;
  if(!this.pool.length)this.prepare();
  const {beams,brakes}=packet;
  this.frames.push({at:packet.at,cars,
   beams:Array.isArray(beams)&&beams.length===cars.length&&beams.every(v=>v===0||v===1||v===2)?beams:undefined,
   brakes:Array.isArray(brakes)&&brakes.length===cars.length&&brakes.every(v=>typeof v==='boolean')?brakes:undefined,
  });
  if(this.frames.length>4)this.frames.shift();
 }
 render(clock:number,eye:T.Vector3,night=0){
  if(!this.frames.length)return;
  const time=clock-120;
  while(this.frames.length>2&&this.frames[1].at<=time)this.frames.shift();
  const a=this.frames[0],b=this.frames[1]??a;
  const t=T.MathUtils.clamp((time-a.at)/Math.max(1,b.at-a.at),0,1);
  const dt=this.previousClock?Math.max(0,Math.min(.2,(clock-this.previousClock)/1000)):0;
  this.previousClock=clock;
  const profile=this.lightProfile;
  const beamCars=this.beamCars;
  beamCars.length=0;

  this.pool.forEach((group,i)=>{
   const car=b.cars[i];group.visible=!!car&&Math.hypot(car[2]-eye.x,car[4]-eye.z)<Math.max(carRenderDistance,profile.glow);
   if(!group.visible)return;
   const old=a.cars.find(c=>c[0]===car[0])??car;
   group.position.set(T.MathUtils.lerp(old[2],car[2],t),T.MathUtils.lerp(old[3],car[3],t),T.MathUtils.lerp(old[4],car[4],t));
   const delta=car[5]-old[5];
   group.rotation.set(T.MathUtils.lerp(old[6],car[6],t),old[5]+Math.atan2(Math.sin(delta),Math.cos(delta))*t,0,'YXZ');
   group.userData.speed=T.MathUtils.lerp(old[7],car[7],t);
   const mode=b.beams?.[i]??0;
   group.userData.beamMode=mode;
   const difference=this.toEye.subVectors(eye,group.position);
   const distance=difference.length();
   if(night>.05&&distance<profile.spot){
    group.userData.beamDistance=distance;
    beamCars.push(group);
   }
   const facing=this.forward.set(0,0,1).applyQuaternion(group.quaternion).dot(difference)/Math.max(1,distance);
   const glow=this.glows[i];
   if(glow.carId!==car[0]){
    glow.carId=car[0];
    glow.dazzle.material.opacity=0;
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
   const visual=this.models[i];
   if(!visual || !this.template)return;
   visual.model.visible=distance<carRenderDistance;
   if(!visual.model.visible)return;
   visual.lamps.emissiveIntensity=mode===2?3+night*4:.03+night*(mode===1?4:1.5);
   visual.brakeLamps.emissiveIntensity=night*.4+(b.brakes?.[i]?4:0);
   visual.body.material=this.template.paints[car[0]%this.template.paints.length];
   const spin=T.MathUtils.lerp(old[7],car[7],t)*dt/visual.radius;
   for(const wheel of visual.wheels)wheel.rotateX(spin);
  });
  beamCars.sort((a,b)=>a.userData.beamDistance-b.userData.beamDistance);
  const beamCount=Math.min(profile.groundBeams,beamCars.length);
  for(let i=0;i<beamCount;i++){
   const car=beamCars[i];
   let beam=this.beams[i];
   if(!beam){
    beam=new T.SpotLight(0xffeed4,0,35,.45,.5,1);
    beam.name='npc-ground-headlight';
    this.beams.push(beam);
    this.scene.add(beam,beam.target);
   }
   beam.visible=true;
   beam.position.set(0,.52,1.98).applyQuaternion(car.quaternion).add(car.position);
   beam.target.position.set(0,-.35,18).applyQuaternion(car.quaternion).add(car.position);
   const high=car.userData.beamMode!==0;
   beam.distance=high?profile.high:profile.low;
   const fade=1-T.MathUtils.smoothstep(car.userData.beamDistance,profile.spot*.75,profile.spot);
   beam.intensity=night*(high?74:25)*fade;
  }
  for(let i=beamCount;i<this.beams.length;i++)this.beams[i].visible=false;
 }
 hasCarNear(x:number,z:number,range:number){
  return this.frames.at(-1)?.cars.some(car=>Math.hypot(car[2]-x,car[4]-z)<range)??false;
 }
 crashObstacles():Obstacle[]{
  return this.pool.filter(g=>g.visible).map(g=>{
   const {x,y,z}=g.position,h=g.rotation.y,speed=g.userData.speed;
   return {x,z,angle:h,r:2.2,halfX:.875,halfZ:2,moving:{
    floor:y,roof:y+1.2,vx:Math.sin(h)*speed,vz:Math.cos(h)*speed
   }};
  });
 }
 clear(){
  for(const group of this.pool)this.scene.remove(group);
  for(const beam of this.beams){this.scene.remove(beam,beam.target);beam.dispose()}
  this.beams=[];this.beamCars.length=0;
  for(const car of this.models){car.lamps.dispose();car.brakeLamps.dispose()}
  for(const glow of this.glows){glow.material.dispose();glow.dazzle.material.dispose()}
  this.glowTexture?.dispose();
  this.glowTexture=undefined;this.glows=[];
  this.pool=[];this.models=[];this.template=undefined;this.frames=[];this.previousClock=0;
 }
}
