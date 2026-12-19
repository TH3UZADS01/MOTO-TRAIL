import {activeRadar,speedLimit,type Radar} from './radars';
import {nearestTravelRoute,ground} from './terrain';
import {inSchool} from './driving-school';
import type {VehicleId} from './vehicles';
import type {Violation} from './fines';

type Point={x:number;y:number;z:number};
export type Patrol=Point&{id:number};
type Driver=Point&{speed:number;wheelie:number;heading:number};
export type Order={id:number;road:string;limit:number;speed:number;bike:VehicleId;reason?:Violation};

export function checkpointSites(radars:Radar[]){
 // Use alternate shifts at mobile radar sites, away from junctions and bridges.
 return radars.flatMap((r,i)=>{
  if(!r.mobile)return [];
  const side=r.track.width/2+2.2,x=r.x-r.dz*side,z=r.z+r.dx*side;
  const y=ground(x,z);
  if(Math.abs(y-r.y)>.8)return [];
  return [{r,x,y,z,id:-1-i,angle:Math.atan2(r.dx,r.dz)}];
 });
}
export type Checkpoint=ReturnType<typeof checkpointSites>[number];
export const deployed=(site:Checkpoint,day:number)=>!activeRadar(site.r,day);
export function witness(ride:Driver,bike:VehicleId,patrols:Patrol[],sites:Checkpoint[],day:number):Order|undefined{
 if(inSchool(ride.x,ride.z)||ride.speed<1||bike==='caloi')return;
 const distance=(p:Point)=>Math.hypot(p.x-ride.x,p.z-ride.z);
 const site=sites.find(s=>deployed(s,day)&&distance(s.r)<90&&
   (s.r.x-ride.x)*Math.sin(ride.heading)+(s.r.z-ride.z)*Math.cos(ride.heading)>0);
 const near=patrols.filter(p=>distance(p)<55&&Math.abs(p.y-ride.y)<4);
 if(!site&&!near.length)return;
 const route=nearestTravelRoute(ride.x,ride.z,ride.y),track=route.track,limit=speedLimit(track);
 if(!limit||track.surface!=='asfalto'||route.distance>track.width/2)return;
 const speed=Math.round(ride.speed*3.6);
 const reason=ride.wheelie>.32?'wheelie':speed>limit+5?'patrol':undefined;
 const road=track.name;
 if(site&&site.r.track.id===track.id)return {id:site.id,road,limit,speed,bike,reason};
 if(!reason)return;
 const car=near.find(p=>nearestTravelRoute(p.x,p.z,p.y).track.id===track.id);
 if(car)return {id:car.id,road,limit,speed,bike,reason};
}

export class TrafficStop{
 order?:Order;
 remaining=0;
 stopped=0;
 cooldown=0;
 reset(){this.order=undefined;this.cooldown=this.remaining=this.stopped=0}
 start(order:Order){
  if(this.order||this.cooldown>0)return false;
  this.order=order;this.remaining=20;this.stopped=0;return true;
 }
 tick(dt:number,stationary:boolean){
  this.cooldown=Math.max(0,this.cooldown-dt);
  if(!this.order)return;
  if(stationary)this.stopped+=dt;
  else{this.stopped=0;this.remaining-=dt}
  if(this.remaining>1e-8&&this.stopped<3-1e-8)return;
  const result={order:this.order,escaped:this.remaining<=1e-8};
  this.order=undefined;
  this.cooldown=60;
  return result;
 }
}
