import type {Track} from './map-layout';
import {competitionBike,type VehicleId} from './vehicles';
import {bridgeAt,deepWater,nearestTravelRoute,onCreekDeck,pois,routes} from './terrain';
import {speedHumps} from './speed-humps';
import {inSaoBento} from './alem-da-rodovia';

type Point={x:number;z:number};
export const isDriver=(riding:boolean,passenger:boolean,fallen:boolean,bike:VehicleId)=>
 riding&&!passenger&&!fallen&&bike!=='caloi';
export function speedLimit(t:Track){
 if(t.privateAccess||t.roadClass==='trilha'||t.name.startsWith('Trilha'))return;
 if(t.id==='estrada-capela')return 120;
 if(t.roadClass==='urbana'||t.surface==='terra')return 60;
 if(t.roadClass==='central'||t.id==='rodovia-poente')return 120;
 return t.id==='main'||t.name.startsWith('Rodovia')?100:80; 
}
export type Radar=Point&{y:number;dx:number;dz:number;track:Track;limit:number;mobile:boolean;shift:number;name:string;index:number};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function enforcementSites(){
 const result:Radar[]=[];
 for(const track of routes){
  const limit=speedLimit(track);
  if(!limit||track.surface!=='asfalto'||track.id.includes('viaduto'))continue;
  const urban=track.roadClass==='urbana',points=track.points;
  let remaining=urban?130:Math.min(650,points.length*1.5),count=0;
  for(let i=1;i<points.length-1;i++){
   const p=points[i],next=points[i+1];
   remaining-=distance(p,points[i-1]);
   if(remaining>0)continue;
   remaining=24;
   if(distance(p,points[0])<100||distance(p,points.at(-1)!)<100||
      result.some(r=>distance(p,r)<(urban?400:950))||pois.some(q=>distance(p,q)<65)||
      speedHumps.some(q=>distance(p,q)<180)||bridgeAt(p.x,p.z)||onCreekDeck(p.x,p.z)||deepWater(p.x,p.z))continue;
   const len=distance(p,next);
   if(!len||Math.abs(next.y-p.y)>len*.1)continue;
   const dx=(next.x-p.x)/len,dz=(next.z-p.z)/len;
   if(routes.some(t=>t.id!==track.id&&t.points.some(q=>Math.abs(p.x-q.x)<45&&distance(p,q)<45)))continue;
   const mobile=count++%3===1||urban&&track.id.endsWith('3');
   result.push({x:p.x,y:p.y,z:p.z,dx,dz,track,limit,mobile,index:i,shift:result.length%2,
    name:'Radar '+(mobile?'móvel':'fixo')+' · '+limit+' km/h · '+track.name+' · '+count});
   remaining=urban?850:3200;
  }
 }
 return result;
}
// Keep checkpoint locations and shifts independent of the camera density.
export function placeRadars(sites=enforcementSites()){
 return sites.filter(r=>!inSaoBento(r)).filter((_,index)=>index%2===0);
}
export const activeRadar=(r:Radar,day:number)=>!r.mobile||day%2===r.shift;
export function radarCapture(r:Radar,from:Point,to:Point&{y:number},bike:VehicleId){
 if(competitionBike(bike))return;
 return crossing(r,from,to);
}
export function crossing(r:Radar,from:Point,to:Point&{y:number}){
 if(Math.abs(to.x-r.x)>26||Math.abs(to.z-r.z)>26||Math.abs(to.y-r.y)>4)return;
 const a=(from.x-r.x)*r.dx+(from.z-r.z)*r.dz,b=(to.x-r.x)*r.dx+(to.z-r.z)*r.dz;
 if((a<0)===(b<0)||distance(from,to)>5)return;
 const t=a/(a-b),x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
 const offset=Math.hypot(x-r.x,z-r.z);
 if(offset>r.track.width/2+16||nearestTravelRoute(x,z,to.y).track.id!==r.track.id)return;
 return offset>r.track.width/2?'outside':'road';
}
export const crosses=(r:Radar,from:Point,to:Point&{y:number})=>crossing(r,from,to)==='road';
export function approaching(r:Radar,p:Point,heading:number,bike:VehicleId){
 if(competitionBike(bike))return false;
 const along=(r.x-p.x)*r.dx+(r.z-p.z)*r.dz;
 return along*(Math.sin(heading)*r.dx+Math.cos(heading)*r.dz)>0&&distance(p,r)<=200;
}
