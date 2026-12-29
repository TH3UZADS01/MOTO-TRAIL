import {remainingMs,tripRoute,type Carrier,type Trip} from './carrier';
import type {Courier,Delivery} from './couriers.mjs';
import {freightPath,type MapPoint,type RoadPath} from './navigation';
import {ground} from './terrain';

// Sample the GPS polyline by distance, not by waypoint count. Reopening the map,
// changing cameras and restoring a save never move the departure time.
export function deliveryRoute(from:MapPoint,path:RoadPath){
 const points=[from,...path.points];
 const lengths=new Float64Array(points.length);
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  lengths[i]=lengths[i-1]+Math.hypot(b.x-a.x,b.z-a.z);
 }
 const length=lengths[lengths.length-1];
 function sample(m:number){
  let lo=0,hi=lengths.length-1;
  while(lo+1<hi){
   const mid=(lo+hi)>>1;
   if(lengths[mid]<=m)lo=mid;else hi=mid;
  }
  const a=points[lo],b=points[hi],t=(m-lengths[lo])/(lengths[hi]-lengths[lo]||1);
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
   y:a.y===undefined||b.y===undefined?a.y??b.y:a.y+(b.y-a.y)*t};
 }
 return {length,at(progress:number){
  const m=Math.min(1,Math.max(0,progress))*length;
  const p=sample(m),ahead=sample(Math.min(length,m+3)),behind=sample(Math.max(0,m-3));
  const heading=Math.atan2(ahead.x-behind.x,ahead.z-behind.z);
  // Ease into the right lane at the depot and back to the delivery point.
  const offset=Math.min(1.25,m/10,(length-m)/10);
  p.x-=Math.cos(heading)*offset;p.z+=Math.sin(heading)*offset;
  return {...p,heading};
 }};
}

type Route=ReturnType<typeof deliveryRoute>;
type Run={start:number;path:Route;pose:Delivery};
export class CourierRoutes{
 private runs=new Map<string,Run|null>();
 readonly poses:Delivery[]=[];
 constructor(private appearance:(bike:Courier['bike'])=>Omit<Courier,'name'|'vest'>){}
 private prepare(t:Trip,rider:Courier){
  const route=tripRoute(t);
  if(!route)return;
  const {from,to,start}=route,road=freightPath(from,to);
  if(!road)return;
  const path=deliveryRoute(from,road);
  const pose={id:t.id,rider,x:from.x,y:0,z:from.z,heading:0,speed:path.length*1000/(t.due-start)};
  return {path,start,pose};
 }
 update(c:Carrier|undefined,now:number,wallTime=Date.now()){
  this.poses.length=0;
  if(!c&&!this.runs.size)return;
  for(const id of this.runs.keys())if(!c?.crew.some(w=>w.trip?.id===id))this.runs.delete(id);
  if(!c)return;
  for(const {bike,trip} of c.crew){
   if(!trip)continue;
   const left=remainingMs(trip,now,wallTime);
   if(left<=0)continue;
   let run=this.runs.get(trip.id);
   if(run===undefined){
    run=this.prepare(trip,{...this.appearance(bike),name:c.name,vest:c.color})??null;
    this.runs.set(trip.id,run);
   }
   if(!run)continue;
   const {start,path,pose}=run;
   const p=path.at(1-left/(trip.due-start));
   pose.x=p.x;pose.z=p.z;pose.y=ground(p.x,p.z,p.y);pose.heading=p.heading;
   this.poses.push(pose);
  }
 }
}
