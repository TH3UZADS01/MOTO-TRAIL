import {activeRadar,speedLimit,type Radar} from './radars';
import {nearestTravelRoute,ground} from './terrain';
import {inSchool} from './driving-school';
import {competitionBike,type VehicleId} from './vehicles';

type Point={x:number;y:number;z:number};
export type Patrol=Point&{id:number};
type Driver=Point&{speed:number;wheelie:number;heading:number;pushing?:boolean};
export type Order={id:number;road:string;limit:number;speed:number;bike:VehicleId;reason?:'wheelie'|'competition';checkpoint?:Radar};
export const patrolYaw=Math.PI/4;
export const parkingOffset=3;
// Just inside the signs placed 13 m from the checkpoint on either approach.
const checkpointRange=12;

export function checkpointSites(radars:Radar[]){
 // Use alternate shifts at mobile radar sites, away from junctions and bridges.
 return radars.flatMap((r,i)=>{
  if(!r.mobile)return [];
  const side=r.track.width/2+parkingOffset,x=r.x-r.dz*side,z=r.z+r.dx*side;
  const y=ground(x,z);
  if(Math.abs(y-r.y)>.8)return [];
  return [{r,x,y,z,id:-1-i,angle:Math.atan2(r.dx,r.dz)}];
 });
}
export type Checkpoint=ReturnType<typeof checkpointSites>[number];
// Like My Summer Car: checkpoints are sparse on weekdays and busier on
// weekends. Day 0 is a Monday; each site rotates deterministically.
export const deployed=(site:Checkpoint,day:number)=>{
 if(activeRadar(site.r,day))return false;
 const slot=Math.abs(site.id)+day+2;
 return day%7>=5?slot%13<4:slot%8===0;
}; 
export function witness(ride:Driver,bike:VehicleId,patrols:Patrol[],sites:Checkpoint[],day:number):Order|undefined{
 if(inSchool(ride.x,ride.z)||bike==='caloi')return;
 const distance=(p:Point)=>Math.hypot(p.x-ride.x,p.z-ride.z);
 const site=sites.find(s=>deployed(s,day)&&distance(s.r)<checkpointRange&&
   (s.r.x-ride.x)*Math.sin(ride.heading)+(s.r.z-ride.z)*Math.cos(ride.heading)>0);
 const competition=competitionBike(bike)&&!ride.pushing&&Math.abs(ride.speed)>=.45;
 const reason=competition?'competition':ride.wheelie>.32?'wheelie':undefined;
 if(!site&&!reason)return;
 const near=reason?patrols.filter(p=>distance(p)<55&&Math.abs(p.y-ride.y)<4):[];
 if(!site&&!near.length)return;
 const route=nearestTravelRoute(ride.x,ride.z,ride.y),track=route.track,limit=speedLimit(track);
 if(!limit||(!competition&&track.surface!=='asfalto'))return;
 if(competition&&route.distance>track.width/2)return;
 const speed=Math.round(Math.abs(ride.speed)*3.6);
 const road=track.name;
 if(site&&site.r.track.id===track.id&&route.distance<=track.width/2+parkingOffset)
  return {id:site.id,road,limit,speed,bike,reason,checkpoint:site.r};
 if(!reason||route.distance>track.width/2)return;
 const car=near.find(p=>nearestTravelRoute(p.x,p.z,p.y).track.id===track.id);
 if(car)return {id:car.id,road,limit,speed,bike,reason};
}

export class TrafficStop{
 order?:Order;
 remaining=0;
 stopped=0;
 cooldown=0;
 private cleared?:Radar;
 reset(){this.order=undefined;this.cleared=undefined;this.cooldown=this.remaining=this.stopped=0}
 updatePosition(p:Pick<Point,'x'|'z'>){
  if(this.cleared&&Math.hypot(p.x-this.cleared.x,p.z-this.cleared.z)>110)this.cleared=undefined;
 }
 start(order:Order){
  if(this.order||(order.checkpoint?this.cleared===order.checkpoint:this.cooldown>0))return false;
  this.order=order;this.remaining=20;this.stopped=0;return true;
 }
 tick(dt:number,stationary:boolean){
  this.cooldown=Math.max(0,this.cooldown-dt);
  if(!this.order)return;
  if(stationary)this.stopped+=dt;
  else{this.stopped=0;this.remaining-=dt}
  if(this.remaining>1e-8&&this.stopped<3-1e-8)return;
  const result={order:this.order,escaped:this.remaining<=1e-8};
  if(this.order.checkpoint)this.cleared=this.order.checkpoint;
  this.order=undefined;
  this.cooldown=60;
  return result;
 }
}
