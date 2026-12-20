import {roadPath,type MapPoint} from './navigation';
import {nearestRoute} from './terrain';
import {speedLimit} from './radars';
import type {RoadNotice} from './road-events';
import {corridor,mergeEnd} from './work-zone.mjs';
import {distance,type Site} from './career';

type Point={x:number;z:number;at:number;side:number;limit:number};
type Blocked=(x:number,z:number)=>boolean;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const cruise=70/3.6;
// Signed change of heading per metre, including turns through north.
const curvature=(a:number,b:number,span:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))/span;

// Sample the GPS polyline by travelled metres. Keep the station approach off the pumps.
export class Outing {
 private points:Point[]=[];
 length=0;
 metres:number;
 speed=0;
 lean=0;
 limit=0;
 yaw=0;
 position:Site={x:0,z:0,name:'Seu Firmino'};
 private wait=0;
 private side=0;
 private nextCheck=0;
 private target=0;
 private enabled=true;
 private notice?:RoadNotice;
 private detour?:{zone:RoadNotice;at:number;s:number;c:number};
 constructor(public step:number,from:Site,to:Site,resume=0){
  const path=roadPath(from,to);
  if(!path)throw Error('Trecho indisponível · '+to.name);
  const points=[from,...path.points];
  for(let i=0;i<points.length;i++){
   const p=points[i],last=this.points.at(-1);
   if(last){
    const len=distance(last,p);if(len<.01)continue;
    this.length+=len;
   }
   const track=nearestRoute(p.x,p.z,14).track;
   this.points.push({x:p.x,z:p.z,at:this.length,limit:(speedLimit(track)??30)/3.6,
    side:i&&i<points.length-1?Math.min(1.7,track.width*.21):0});
  }
  this.metres=Math.min(resume,this.length);
  const p=this.sample(this.metres);
  this.position.x=p.x;this.position.z=p.z;this.yaw=p.yaw;
 }
 // Keep save distances on the original route, even when resuming inside the cones.
 private updateWorks(zone?:RoadNotice){
  if(this.notice===zone)return;
  if(this.detour&&Math.abs(this.metres-this.detour.at)<mergeEnd+5)return;
  this.notice=zone;
  this.nextCheck=0;
  this.detour=undefined;
  if(!zone)return;
  const s=Math.sin(zone.angle),c=Math.cos(zone.angle);
  for(let i=1;i<this.points.length;i++){
   const a=this.points[i-1],b=this.points[i];
   if(b.at<this.metres-mergeEnd)continue;
   const dx=b.x-a.x,dz=b.z-a.z,along=dx*s+dz*c;
   if(Math.abs(along)<.75*(b.at-a.at))continue;
   const u=((zone.x-a.x)*s+(zone.z-a.z)*c)/along;
   if(u<0||u>1)continue;
   if(Math.abs((a.x+dx*u-zone.x)*c-(a.z+dz*u-zone.z)*s)>(zone.width??9.6)/2)continue;
   this.detour={zone,at:a.at+u*(b.at-a.at),s,c};
   break;
  }
 }
 private sample(m:number,extra=0){
  const pts=this.points;
  let lo=0,hi=pts.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(pts[mid].at<=m)lo=mid;else hi=mid}
  const a=pts[lo],b=pts[hi],d=b.at-a.at,u=clamp((m-a.at)/d);
  const dx=b.x-a.x,dz=b.z-a.z;
  const shift=(a.side*(1-u)+b.side*u+extra*clamp(Math.min(m,this.length-m)/12))/d;
  const p={x:a.x+dx*u-shift*dz,z:a.z+dz*u+shift*dx,yaw:Math.atan2(dx,dz),limit:a.limit};
  if(this.detour&&Math.abs(m-this.detour.at)<mergeEnd+5){
   const {zone,s,c}=this.detour,width=zone.width??9.6;
   const z=(p.x-zone.x)*s+(p.z-zone.z)*c,x=(p.x-zone.x)*c-(p.z-zone.z)*s;
   if(Math.abs(z)<mergeEnd){
    const delta=corridor(width,z,x)-x,slope=Math.tan(p.yaw-zone.angle);
    const tangent=corridor(width,z+.5,x+.5*slope)-corridor(width,z-.5,x-.5*slope);
    p.x+=delta*c;p.z-=delta*s;
    p.yaw+=Math.atan(tangent)-Math.atan(slope);
   }
  }
  return p;
 }
 private ahead(player:MapPoint){
  for(let i=this.points.length-1;i>0;i--){
   const b=this.points[i],a=this.points[i-1];if(b.at<this.metres)break;
   const dx=b.x-a.x,dz=b.z-a.z;
   const t=clamp(((player.x-a.x)*dx+(player.z-a.z)*dz)/(dx*dx+dz*dz));
   if(Math.hypot(a.x+t*dx-player.x,a.z+t*dz-player.z)<16)return true;
  }
  return false;
 }
 tick(dt:number,player:MapPoint,traffic:Blocked,blocked:Blocked,closures:readonly RoadNotice[]=[]){
  this.updateWorks(closures[0]);
  this.nextCheck-=dt;
  const gap=distance(this.position,player);
  if(this.nextCheck<=0){
   this.nextCheck=.18;
   const aheadOfMe=gap>25&&this.ahead(player);
   this.enabled=gap<55||aheadOfMe;
   const p=this.sample(this.metres);
   this.limit=p.limit;
   this.target=Math.min(cruise,p.limit);
   // Brake before lower limits, the shared work lane and the final approach.
   const approach=(speed:number,remaining:number)=>Math.sqrt(speed**2+12*Math.max(0,remaining-7));
   // Limit lateral acceleration to 3 m/s² and brake before entering the bend.
   let previous=this.sample(Math.max(0,this.metres-8));
   for(let d=0;d<=56;d+=8){
    const ahead=d===0?p:this.sample(this.metres+d);
    const bend=Math.abs(curvature(previous.yaw,ahead.yaw,8));
    const cornerSpeed=Math.sqrt(3/Math.max(.001,bend));
    this.target=Math.min(this.target,approach(Math.min(cornerSpeed,ahead.limit),d-8));
    previous=ahead;
   }
   if(this.detour&&this.metres<this.detour.at+mergeEnd)
    this.target=Math.min(this.target,approach(6,this.detour.at-this.metres-mergeEnd));
   this.target=Math.min(this.target,approach(4,this.length-this.metres-15));
   if(this.metres<24)this.target=Math.min(this.target,4);
   if(!this.enabled)this.target=0;
   else if(gap>40&&!aheadOfMe)this.target=Math.min(this.target,Math.min(cruise,this.limit)*(55-gap)/15);
   const probe=(offset:number)=>{
    for(let d=1;d<=Math.max(3,this.speed*.75);d+=1){
     const q=this.sample(this.metres+d,offset);
     if(blocked(q.x,q.z))return true;
    }
    return false;
   };
   this.wait=this.enabled?0:1.2;
   if(probe(this.wait)){
    const bypass=[-1.6,1.6,-3.1,3.1].find(side=>!probe(side));
    if(bypass===undefined)this.target=0;
    else{this.wait=bypass;this.target=Math.min(4,this.target)}
   }
   const car=this.sample(this.metres+5,this.side);
   if(traffic(car.x,car.z))this.target=0;
  }
  this.side+=Math.max(-dt*2,Math.min(dt*2,this.wait-this.side));
  this.speed=Math.max(this.speed-dt*9,Math.min(this.target,this.speed+dt*3));
  const next=Math.min(this.length,this.metres+dt*this.speed);
  const q=this.sample(next,this.side);
  const turn=curvature(this.sample(Math.max(0,next-6),this.side).yaw,this.sample(next+6,this.side).yaw,12);
  const bank=-Math.atan(this.speed**2*turn/9.81);
  this.lean+=(Math.max(-.52,Math.min(.52,bank))-this.lean)*(1-Math.exp(-7*dt));
  if(blocked(q.x,q.z)||distance(q,player)<1.65&&distance(q,player)<gap){
   this.speed=0;
   return false;
  }
  this.metres=next;
  this.position.x=q.x;this.position.z=q.z;
  this.yaw+=Math.atan2(Math.sin(q.yaw-this.yaw),Math.cos(q.yaw-this.yaw))*Math.min(1,dt*7);
  return next>=this.length;
 }
}
