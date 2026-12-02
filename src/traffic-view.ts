import * as T from 'three';
import {loadTrafficCar, type prepareTrafficCar} from './traffic-car';
import type {Obstacle} from './obstacle';
type Car = [number,number,number,number,number,number,number,number];
type Frame = {at:number;cars:Car[];beams?:number[]};

export class TrafficView {
 private pool:T.Group[]=[];
 private frames:Frame[]=[];
 private template?:ReturnType<typeof prepareTrafficCar>;
 private models:ReturnType<ReturnType<typeof prepareTrafficCar>['create']>[]=[];
 private beam?:T.SpotLight;
 private previousClock=0;
 constructor(private scene:T.Scene){}
 private prepare(){
  for(let i=0;i<10;i++){
   const group=new T.Group();group.visible=false;this.pool.push(group);this.scene.add(group);
  }
  const pool=this.pool;
  if(typeof window!=='undefined')void loadTrafficCar().then(template=>{
   if(this.pool!==pool)return;
   this.template=template;
   this.models=pool.map(group=>{const car=template.create();group.add(car.model);return car});
  }).catch(error=>console.error('Falha ao carregar o carro do tráfego',error));
 }
 receive(packet:{at?:unknown;cars?:unknown;beams?:unknown}){
  if(typeof packet.at!=='number'||!Number.isFinite(packet.at)||!Array.isArray(packet.cars)||packet.cars.length>10)return;
  const cars=packet.cars;
  if(!cars.every(c=>Array.isArray(c)&&c.length===8&&c.every(Number.isFinite)&&Number.isSafeInteger(c[0])&&c[0]>0&&Number.isInteger(c[1])&&c[1]>=0&&c[1]<3))return;
  if(new Set(cars.map(c=>c[0])).size!==cars.length)return;
  if(this.frames.length&&packet.at<=this.frames[this.frames.length-1].at)return;
  if(!this.pool.length)this.prepare();
  const beams=packet.beams;
  this.frames.push({at:packet.at,cars,beams:Array.isArray(beams)&&beams.length===cars.length&&beams.every(v=>v===0||v===1||v===2)?beams:undefined});if(this.frames.length>4)this.frames.shift();
 }
 render(clock:number,eye:T.Vector3,night=0){
  if(!this.frames.length)return;
  const time=clock-120;
  while(this.frames.length>2&&this.frames[1].at<=time)this.frames.shift();
  const a=this.frames[0],b=this.frames[1]??a;
  const t=T.MathUtils.clamp((time-a.at)/Math.max(1,b.at-a.at),0,1);
  const dt=this.previousClock?Math.max(0,Math.min(.2,(clock-this.previousClock)/1000)):0;
  this.previousClock=clock;
  let nearest=90,lit:T.Group|undefined;

  this.pool.forEach((group,i)=>{
   const car=b.cars[i];group.visible=!!car&&Math.hypot(car[2]-eye.x,car[4]-eye.z)<650;
   if(!group.visible)return;
   const old=a.cars.find(c=>c[0]===car[0])??car;
   group.position.set(T.MathUtils.lerp(old[2],car[2],t),T.MathUtils.lerp(old[3],car[3],t),T.MathUtils.lerp(old[4],car[4],t));
   const delta=car[5]-old[5];
   group.rotation.set(T.MathUtils.lerp(old[6],car[6],t),old[5]+Math.atan2(Math.sin(delta),Math.cos(delta))*t,0,'YXZ');
   group.userData.speed=T.MathUtils.lerp(old[7],car[7],t);
   const visual=this.models[i];
   if(!visual || !this.template)return;
   const mode=b.beams?.[i]??0;
   group.userData.beamMode=mode;
   visual.lamps.emissiveIntensity=.03+night*(mode===2?7:mode===1?4:1.5);
   visual.body.material=this.template.paints[car[0]%this.template.paints.length];
   const spin=T.MathUtils.lerp(old[7],car[7],t)*dt/visual.radius;
   for(const wheel of visual.wheels)wheel.rotateX(spin);
   const distance=group.position.distanceTo(eye);
   if(night>.05 && distance<nearest){nearest=distance;lit=group}
  });
  if(lit){
   if(!this.beam){
    this.beam=new T.SpotLight(0xffeed4,0,35,.45,.5,1);
    this.scene.add(this.beam,this.beam.target);
   }
   this.beam.position.set(0,.52,1.98).applyQuaternion(lit.quaternion).add(lit.position);
   this.beam.target.position.set(0,-.35,18).applyQuaternion(lit.quaternion).add(lit.position);
   const high=lit.userData.beamMode!==0;
   this.beam.distance=high?68:35;
   this.beam.intensity=night*(high?46:25);
  }else if(this.beam)this.beam.intensity=0;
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
  if(this.beam){this.scene.remove(this.beam,this.beam.target);this.beam.dispose();this.beam=undefined;}
  for(const car of this.models)car.lamps.dispose();
  this.pool=[];this.models=[];this.template=undefined;this.frames=[];this.previousClock=0;
 }
}
