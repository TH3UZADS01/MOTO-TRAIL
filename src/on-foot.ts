import {cliffAt,ground,nearestRoute,SIZE} from './terrain';
import {blocked,overlapsHeight,type Obstacle} from './obstacle';
import type {Ride} from './riding';
import {boostSpeed} from './assistance-rules.mjs';

export type TravelMode='RIDING'|'DISMOUNTING'|'WALKING'|'PUSHING'|'MOUNTING';
export const PUSH_STANCE={lateral:.54,forward:-.40};
type Point={x:number;z:number};
const smooth=(v:number)=>v*v*(3-2*v);
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
const approach=(a:number,b:number,k:number)=>a+(b-a)*k;
const face=(a:number,b:number,dt:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*(1-Math.exp(-12*dt));
export class OnFoot {
 mode:TravelMode='RIDING';x=0;y=0;z=0;heading=0;side=1;phase=0;stride=0;blend=0;hold=0;
 private clock=0;private velocity=0;private vertical=0;private anchor={x:0,z:0};
 get riding(){return this.mode==='RIDING'}
 private clear(x:number,z:number,r:number,obs:readonly Obstacle[],y=this.y){
  return Math.max(Math.abs(x),Math.abs(z))<SIZE/2-30&&!cliffAt(x,z)&&!obs.some(o=>overlapsHeight(o,y,y+1.7)&&blocked(o,x,z,r));
 }
 private beside(b:Ride,side=this.side,heading=b.heading,x=b.x,z=b.z,pushing=false){
  const lateral=b.spec.id==="saveiro"?1.26:pushing?PUSH_STANCE.lateral:.72,forward=b.spec.id==="saveiro"?-.38:pushing?PUSH_STANCE.forward:b.spec.wheelbase*.09;
  return {x:x+side*lateral*Math.cos(heading)+forward*Math.sin(heading),z:z-side*lateral*Math.sin(heading)+forward*Math.cos(heading)};
 }
 stored=false;
 near(b:Ride){return !this.stored&&Math.abs(this.y-b.y)<.8&&Math.hypot(this.x-b.x,this.z-b.z)<1.55}
 private passage(b:Ride,end:Point,obs:readonly Obstacle[]){
  for(let i=1;i<=6;i++){const t=i/6;if(!this.clear(approach(b.x,end.x,t),approach(b.z,end.z,t),.23,obs,b.y))return false}return true;
 }
 mount(b:Ride,obs:readonly Obstacle[]){
  // All sampled points lie between the bike, the walker and the saddle approach.
  // Keep large rotated walls by including their bounding radius in this pass.
  const nearby=()=>{
   const reach=Math.max(1.55,Math.hypot(.72,b.spec.wheelbase*.09))+.23;
   return obs.filter(o=>Math.abs(o.x-b.x)<=o.r+reach&&Math.abs(o.z-b.z)<=o.r+reach);
  };
  if(this.riding){
   if(Math.abs(b.speed)>.12||b.fallen||b.burnoutSpeed>.2)return false;
   obs=nearby();
   for(const side of [1,-1]){
    const p=this.beside(b,side);if(!this.passage(b,p,obs)||Math.abs(ground(p.x,p.z,b.y)-b.y)>.5)continue;
    this.side=side;this.anchor=p;this.mode='DISMOUNTING';this.clock=0;this.x=b.x;this.z=b.z;this.y=b.y;this.heading=b.heading;
    b.speed=0;b.lean=0;b.brakeInput=0;b.resetBody();return true;
   }
  }else if(this.mode==='WALKING'&&this.near(b)){
   obs=nearby();
   if(!this.passage(b,this,obs))return false;
   this.side=(this.x-b.x)*Math.cos(b.heading)-(this.z-b.z)*Math.sin(b.heading)>=0?1:-1;
   // Approach the side of the saddle before lifting a leg, even when the
   // player pressed mount beside the rear wheel or after pushing the bike.
   const start=this.beside(b);
   const clearPath=Math.hypot(start.x-this.x,start.z-this.z)<.001||
    this.passage(b,start,obs)&&Math.abs(ground(start.x,start.z,b.y)-b.y)<.5&&
    [1,2,3,4,5].every(i=>this.clear(approach(this.x,start.x,i/6),approach(this.z,start.z,i/6),.23,obs));
   if(b.spec.id==='saveiro'&&!clearPath)return false;
   this.anchor=clearPath?start:{x:this.x,z:this.z};
   this.mode='MOUNTING';this.clock=1;this.stride=this.hold=0;return true;
  }
  return false;
 }
 push(b:Ride,obs:readonly Obstacle[]){
  if(b.spec.id==="saveiro")return false;
  if(this.mode==='PUSHING'){this.mode='WALKING';this.velocity=0;b.speed=0;return true}
  if(this.mode!=='WALKING'||!this.near(b))return false;
  this.side=(this.x-b.x)*Math.cos(b.heading)-(this.z-b.z)*Math.sin(b.heading)>=0?1:-1;
  const p=this.beside(b,this.side,b.heading,b.x,b.z,true);if(!this.passage(b,p,obs)||Math.hypot(p.x-this.x,p.z-this.z)>1.1)return false;
  for(let i=1;i<=5;i++)if(!this.clear(approach(this.x,p.x,i/5),approach(this.z,p.z,i/5),.23,obs))return false;
  this.anchor={x:this.x,z:this.z};this.clock=0;this.hold=0;this.mode='PUSHING';return true;
 }
 step(dt:number,b:Ride,forward:number,turn:number,obs:readonly Obstacle[],orbit=0,firstPerson=false,impulse=false,assisted=false){
  if(this.riding)return;
  if(this.mode==='DISMOUNTING'||this.mode==='MOUNTING'){
   if(this.mode==='MOUNTING'&&this.clock===1){
    const distance=Math.hypot(this.anchor.x-this.x,this.anchor.z-this.z);
    if(distance>.001){
     const ds=Math.min(2.25*dt,distance);
     this.x=approach(this.x,this.anchor.x,ds/distance);this.z=approach(this.z,this.anchor.z,ds/distance);
     this.y=ground(this.x,this.z,b.y);this.heading=face(this.heading,b.heading,dt);
     this.phase+=ds*6;this.stride=smooth(Math.min(1,(distance-ds)/.35));return;
    }
   }
   const car=b.spec.id==='saveiro';
   this.clock=clamp(this.clock+dt/(car?2.15:1.35)*(this.mode==='DISMOUNTING'?1:-1),0,1);
   this.blend=car?this.clock:smooth(this.clock);
   this.heading=face(this.heading,b.heading,dt);
   this.x=approach(b.x,this.anchor.x,this.blend);this.z=approach(b.z,this.anchor.z,this.blend);this.y=ground(this.x,this.z,b.y);
   if(this.clock===1)this.mode='WALKING';if(this.clock===0){this.mode='RIDING';this.hold=0}return;
  }
  let travel=0;
  if(this.mode==='PUSHING'){

   this.clock=Math.min(1,this.clock+dt/.45);this.hold=smooth(this.clock);this.heading=face(this.heading,b.heading,dt);
   const p=this.beside(b,this.side,b.heading,b.x,b.z,true);
   if(this.clock<1){this.x=approach(this.anchor.x,p.x,this.hold);this.z=approach(this.anchor.z,p.z,this.hold)}
   else{
    const mass=(b.spec.mass??100)+b.cargoLoad,grade=Math.sin(b.pitch)*Math.sign(forward);
    const speed=forward*(forward>0?(assisted?boostSpeed:impulse?2:1.35):.75)*clamp(1-grade*mass/34,.12,1.2);
    this.velocity=approach(this.velocity,speed,1-Math.exp(-dt*(forward?assisted?4.8:3:7)));
    b.steer=approach(b.steer,turn,1-Math.exp(-6*dt));
    const ds=this.velocity*dt,h=b.heading+ds*Math.tan(.52*b.steer)/b.spec.wheelbase;
    const x=b.x+Math.sin(h)*ds,z=b.z+Math.cos(h)*ds,walker=this.beside(b,this.side,h,x,z,true);
    const fits=[-.45,0,.45].every(t=>this.clear(x+Math.sin(h)*t*b.spec.wheelbase,z+Math.cos(h)*t*b.spec.wheelbase,.25,obs));
    if(fits&&this.clear(walker.x,walker.z,.23,obs)){b.x=x;b.z=z;b.heading=h;b.speed=this.velocity;b.contact();this.x=walker.x;this.z=walker.z;this.heading=h;travel=ds}
    else{b.speed=0;this.velocity=0}
   }
  }else{
   this.hold=Math.max(0,this.hold-dt*4);
   const h=b.heading+orbit,norm=Math.max(1,Math.hypot(turn,forward));
   const dx=(Math.sin(h)*forward+Math.cos(h)*turn)*2.25*dt/norm,dz=(Math.cos(h)*forward-Math.sin(h)*turn)*2.25*dt/norm;
   const can=(x:number,z:number)=>{const rx=x-b.x,rz=z-b.z;
    const side=rx*Math.cos(b.heading)-rz*Math.sin(b.heading),along=rx*Math.sin(b.heading)+rz*Math.cos(b.heading);
    return (this.stored||Math.abs(side)>(b.spec.id==='saveiro'?1.04:.40)||Math.abs(along)>(b.spec.id==='saveiro'?2.48:b.spec.wheelbase*.72))&&this.clear(x,z,.23,obs)&&ground(x,z,this.y)<this.y+.28};
   const prevX=this.x,prevZ=this.z;if(can(this.x+dx,this.z))this.x+=dx;if(can(this.x,this.z+dz))this.z+=dz;
   travel=Math.hypot(this.x-prevX,this.z-prevZ);
   if(firstPerson)this.heading=h;
   else if(travel>.0001)this.heading=face(this.heading,Math.atan2(dx,dz),dt);
  }
  const floor=ground(this.x,this.z,this.y);this.vertical-=9.81*dt;this.y=Math.max(floor,this.y+this.vertical*dt);if(this.y===floor)this.vertical=0;
  this.phase+=travel*6;this.stride=approach(this.stride,Math.min(1,Math.abs(travel)/dt),1-Math.exp(-12*dt));
 }
 assistPush(dt:number,bike:Point&{heading:number;y:number},side:number,forward:boolean,obs:readonly Obstacle[]){
  if(this.mode!=='WALKING'||!forward)return false;
  const sin=Math.sin(bike.heading),cos=Math.cos(bike.heading);
  const x=bike.x+side*PUSH_STANCE.lateral*cos+PUSH_STANCE.forward*sin;
  const z=bike.z-side*PUSH_STANCE.lateral*sin+PUSH_STANCE.forward*cos;
  const distance=Math.hypot(x-this.x,z-this.z),t=Math.min(1,3.5*dt/Math.max(.001,distance));
  const nextX=approach(this.x,x,t),nextZ=approach(this.z,z,t);
  if(!this.clear(nextX,nextZ,.23,obs))return false;
  this.x=nextX;this.z=nextZ;this.y=ground(nextX,nextZ,this.y);
  this.heading=face(this.heading,bike.heading,dt);
  this.side=side;this.phase+=distance*t*6;
  this.stride=approach(this.stride,clamp(distance*t/Math.max(dt,.001),0,1),1-Math.exp(-12*dt));
  this.hold=approach(this.hold,distance<.85?1:0,1-Math.exp(-10*dt));
  return true;
 }
 reset(){this.mode='RIDING';this.blend=this.hold=this.velocity=this.stride=this.clock=0}
 disembark(x:number,z:number,heading:number,obstacles:readonly Obstacle[],y?:number){
  const candidates=[{x,z},{x:x+Math.cos(heading)*.65,z:z-Math.sin(heading)*.65},
   {x:x-Math.sin(heading)*1.2,z:z-Math.cos(heading)*1.2}];
  const level=ground(x,z,y);
  const point=candidates.find(p=>this.clear(p.x,p.z,.23,obstacles,level))??candidates[0];
  this.reset();this.mode='WALKING';this.blend=1;this.vertical=0;
  this.x=point.x;this.z=point.z;this.y=ground(point.x,point.z,level);this.heading=heading;
 }
 snapshot(b:Ride){return {engineRunning:b.engine.running,id:b.spec.id,bx:b.x,by:b.y,bz:b.z,bh:b.heading,x:this.x,y:this.y,z:this.z,side:this.side,walking:!this.riding}}
 restore(b:Ride,s:Omit<ReturnType<OnFoot['snapshot']>,'engineRunning'|'by'|'y'>&{engineRunning?:boolean;by?:number;y?:number},obs:readonly Obstacle[]){
  if(!s||s.id!==b.spec.id||![s.bx,s.bz,s.bh,s.x,s.z].every(Number.isFinite))return;
    let bikeY=ground(s.bx,s.bz,Number.isFinite(s.by)?s.by:undefined);
    // A previously open field can now contain a wall or the reservoir. Keep the
    // rider in that district and retain the stored vehicle, heading and ignition.
    if(s.bx<-6000&&s.bz<3500&&!this.clear(s.bx,s.bz,.25,obs,bikeY)){
     const road=nearestRoute(s.bx,s.bz);
     if(road.track.roadClass){
      s={...s,bx:road.x,bz:road.z,x:road.x,z:road.z};
      bikeY=ground(s.bx,s.bz);
     }
    }
  if(!this.clear(s.bx,s.bz,.25,obs,bikeY))return;
  b.engine.stop();if(s.engineRunning!==false&&b.equipment.motor>0&&b.fuel.get(b.spec.id)>0){b.engine.ignition='running';b.engine.rpm=b.spec.idleRpm}
  this.reset();b.x=s.bx;b.y=bikeY;b.z=s.bz;b.heading=s.bh;b.speed=0;b.contact();this.side=s.side===-1?-1:1;
  if(s.walking){const y=Number.isFinite(s.y)?s.y!:bikeY;
   const p=this.clear(s.x,s.z,.23,obs,y)&&Math.hypot(s.x-b.x,s.z-b.z)>.45?s:this.beside(b);
   if(this.clear(p.x,p.z,.23,obs,y)){this.mode='WALKING';this.blend=1;this.x=p.x;this.z=p.z;this.y=ground(p.x,p.z,y);this.heading=b.heading}}
 }
}
