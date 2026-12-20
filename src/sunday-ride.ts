import {roadPath,type MapPoint} from './navigation';
import {ground,nearestRoute} from './terrain';
import {distance,type Site} from './career';

type Point={x:number;z:number;at:number;side:number};
type Blocked=(x:number,z:number)=>boolean;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

// Sample the GPS polyline by travelled metres. Keep the station approach off the pumps.
export class Outing {
 private points:Point[]=[];
 length=0;
 metres:number;
 speed=0;
 yaw=0;
 position:Site={x:0,z:0,name:'Seu Firmino'};
 private wait=0;
 private side=0;
 private nextCheck=0;
 private target=0;
 private enabled=true;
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
   const width=nearestRoute(p.x,p.z,14).track.width;
   this.points.push({x:p.x,z:p.z,at:this.length,side:i&&i<points.length-1?Math.min(1.7,width*.21):0});
  }
  this.metres=Math.min(resume,this.length);
  const p=this.sample(this.metres);
  this.position.x=p.x;this.position.z=p.z;this.yaw=p.yaw;
 }
 private sample(m:number,extra=0){
  const pts=this.points;
  let lo=0,hi=pts.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(pts[mid].at<=m)lo=mid;else hi=mid}
  const a=pts[lo],b=pts[hi],d=b.at-a.at,u=clamp((m-a.at)/d);
  const dx=b.x-a.x,dz=b.z-a.z;
  const shift=(a.side*(1-u)+b.side*u+extra*clamp(Math.min(m,this.length-m)/12))/d;
  return {x:a.x+dx*u-shift*dz,z:a.z+dz*u+shift*dx,yaw:Math.atan2(dx,dz)};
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
 tick(dt:number,player:MapPoint,traffic:Blocked,blocked:Blocked){
  this.nextCheck-=dt;
  const gap=distance(this.position,player);
  if(this.nextCheck<=0){
   this.nextCheck=.18;
   const aheadOfMe=gap>25&&this.ahead(player);
   this.enabled=gap<55||aheadOfMe;
   const p=this.sample(this.metres),ahead=this.sample(this.metres+12);
   const bend=Math.abs(Math.sin((ahead.yaw-p.yaw)/2)),rise=Math.abs(ground(p.x,p.z)-ground(ahead.x,ahead.z));
   this.target=Math.max(8.4,13-13*bend-rise*1.7);
   if(this.metres<24||this.length-this.metres<34)this.target=4;
   if(!this.enabled)this.target=0;
   else if(gap>25&&!aheadOfMe)this.target=6;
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
