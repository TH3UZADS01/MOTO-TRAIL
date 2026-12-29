import {remainingMs,tripRoute,type Carrier,type Trip} from './carrier';
import {angleDelta,courierLane,wallIndex} from './courier-lane';
import type {Courier,Delivery} from './couriers.mjs';
import {freightPath,type MapPoint,type RoadPath} from './navigation';
import {blocked,overlapsHeight,type Obstacle} from './obstacle';
import {ground} from './terrain';

const acceleration=3.1,braking=4.6;
function segment(values:Float64Array,value:number){
 let lo=0,hi=values.length-1;
 while(lo+1<hi){
  const mid=(lo+hi)>>1;
  if(values[mid]<=value)lo=mid;else hi=mid;
 }
 return lo;
}

export function deliveryRoute(from:MapPoint,path:RoadPath,seconds=0,hit?:ReturnType<typeof wallIndex>){
 const {lane,metres,angles,stop}=courierLane(from,path,hit);
 const n=lane.length-1,length=metres[n],speed=new Float64Array(n+1),time=new Float64Array(n+1);
 // Integrate v² = u² + 2as from each end. A bend limits the approach
 // before the rider reaches it, and the exit still requires acceleration.
 function profile(cruise:number){
  for(let i=1;i<n;i++)speed[i]=Math.min(cruise,lane[i].limit,
   Math.sqrt(speed[i-1]**2+2*acceleration*(metres[i]-metres[i-1])));
  for(let i=n-1;i>0;i--)speed[i]=Math.min(speed[i],
   Math.sqrt(speed[i+1]**2+2*braking*(metres[i+1]-metres[i])));
  for(let i=1;i<=n;i++)time[i]=time[i-1]+2*(metres[i]-metres[i-1])/Math.max(.1,speed[i-1]+speed[i]);
  return time[n];
 }
 // Spend spare time cruising more slowly, never by speeding through turns.
 let low=0,high=30;
 if(profile(high)<seconds){
  for(let i=0;i<14;i++){
   const v=(low+high)/2;
   if(profile(v)>seconds)low=v;else high=v;
  }
  profile(high);
 }
 const duration=time[n];
 function sample(m:number){
  const i=segment(metres,m),a=lane[i],b=lane[i+1];
  const f=(m-metres[i])/(metres[i+1]-metres[i]||1);
  const yaw=angles[i]+angleDelta(angles[i],angles[i+1])*f;
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,
   y:a.y===undefined||b.y===undefined?a.y??b.y:a.y+(b.y-a.y)*f,
   heading:Math.atan2(Math.sin(yaw),Math.cos(yaw)),
   speed:Math.sqrt(Math.max(0,speed[i]**2*(1-f)+speed[i+1]**2*f))};
 }
 function distanceAt(t:number){
  if(t>=duration)return length;
  const i=segment(time,t),dt=Math.max(0,t-time[i]);
  const a=(speed[i+1]-speed[i])/(time[i+1]-time[i]||1);
  return metres[i]+speed[i]*dt+.5*a*dt*dt;
 }
 return {length,clearUntil:metres[stop],duration,sample,distanceAt,at:(progress:number)=>sample(Math.max(0,Math.min(1,progress))*length)};
}

type Route=ReturnType<typeof deliveryRoute>;
export type Motion={path:Route;metres:number;speed:number};
type Run=Motion&{start:number;elapsed:number;pose:Delivery};

// Follow the curved lane, testing the swept bike against actual wall and vehicle
// footprints. A moving lead leaves a time gap. Predict crossing traffic as well.
export function advanceCourier(run:Motion,dt:number,hazards:readonly Obstacle[]){
 const {path,metres,speed}=run;
 const horizon=6+speed*1.3+speed*speed/(2*braking);
 const here=path.sample(metres);
 const near=hazards.filter(o=>{
  const range=horizon+o.r+(o.moving?35:1);
  return Math.abs(o.x-here.x)<range&&Math.abs(o.z-here.z)<range;
 });
 let target=path.sample(Math.min(path.length,metres+speed*dt+.5*acceleration*dt*dt)).speed;
 let clear=Math.max(0,path.clearUntil-metres);
 if(path.clearUntil<path.length)target=Math.min(target,Math.sqrt(2*braking*clear));
 if(near.length)for(let d=.6;d<=Math.min(horizon,path.length-metres);d+=.6){
  const p=path.sample(metres+d);
  let y=p.y;
  for(const o of near){
   const car=o.moving;
   if(!car&&(Math.abs(p.x-o.x)>o.r+1||Math.abs(p.z-o.z)>o.r+1))continue;
   y??=ground(p.x,p.z);
   if(car?y>=car.roof||y+1.6<=car.floor:!overlapsHeight(o,y,y+1.6))continue;
   const along=car?car.vx*Math.sin(p.heading)+car.vz*Math.cos(p.heading):0;
   const crossing=car&&Math.abs(car.vx*Math.cos(p.heading)-car.vz*Math.sin(p.heading))>2;
   const t=Math.min(1.6,d/Math.max(speed,3));
   const contact=blocked(o,p.x,p.z,.65);
   if(!contact&&!(crossing&&blocked(o,p.x-car.vx*t,p.z-car.vz*t,.85)))continue;
   const lead=crossing?0:Math.max(0,along);
   const gap=Math.max(0,d-(car?3:1.8));
   const reaction=braking*.85;
   const safe=Math.sqrt(lead*lead+reaction*reaction+2*braking*gap)-reaction;
   target=Math.min(target,safe<.15?0:safe,lead+gap*.7);
   if(contact)clear=Math.min(clear,Math.max(0,d-1.2));
  }
  if(clear<d)break;
 }
 const next=Math.max(speed-7*dt,Math.min(speed+acceleration*dt,target));
 const step=(speed+next)*dt/2;
 run.metres+=Math.min(clear,step);
 run.speed=step>=clear?0:next;
}

export class CourierRoutes{
 private runs=new Map<string,Run|null>();
 private hit?:ReturnType<typeof wallIndex>;
 readonly poses:Delivery[]=[];
 constructor(private appearance:(bike:Courier['bike'])=>Omit<Courier,'name'|'vest'>,private walls?:readonly Obstacle[]){}
 private prepare(t:Trip,rider:Courier){
  const route=tripRoute(t);
  if(!route)return;
  const {from,to,start}=route,road=freightPath(from,to);
  if(!road)return;
  if(this.walls)this.hit??=wallIndex(this.walls);
  const path=deliveryRoute(from,road,(t.due-start)/1000,this.hit);
  const pose={id:t.id,rider,x:from.x,y:0,z:from.z,heading:0,speed:0};
  return {path,start,pose,elapsed:-1,metres:0,speed:0};
 }
 update(c:Carrier|undefined,now:number,wallTime=Date.now(),hazards:readonly Obstacle[]=[]){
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
   const elapsed=Math.max(0,(trip.due-start-left)/1000),dt=elapsed-run.elapsed;
   if(run.elapsed<0||dt>1||dt<0){
    // Restore from the same speed profile after a pause or a saved game.
    run.metres=Math.min(path.clearUntil,path.distanceAt(elapsed*path.duration*1000/(trip.due-start)));
    run.speed=run.metres>=path.clearUntil?0:path.sample(run.metres).speed;
   }else if(dt>0){
    const steps=Math.ceil(dt*30);
    let nearby=hazards;
    for(const other of this.runs.values()){
     if(!other||other===run)continue;
     const p=other.pose;
     // The first dispatch has priority when both leave the same loading bay.
     if(Math.hypot(p.x-pose.x,p.z-pose.z)<2&&run===this.runs.values().next().value)continue;
     nearby=hazards.concat({x:p.x,z:p.z,r:1.2,halfX:.42,halfZ:1.05,angle:p.heading,
      moving:{floor:p.y,roof:p.y+1.7,vx:p.speed*Math.sin(p.heading),vz:p.speed*Math.cos(p.heading)}});
    }
    for(let i=0;i<steps;i++)advanceCourier(run,dt/steps,nearby);
   }
   run.elapsed=elapsed;
   const p=path.sample(run.metres);
   pose.x=p.x;pose.z=p.z;pose.y=ground(p.x,p.z,p.y);pose.heading=p.heading;pose.speed=run.speed;
   this.poses.push(pose);
  }
 }
}
