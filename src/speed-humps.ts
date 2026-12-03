import {Vector3} from 'three';
import {bridgeAt,deepWater,ground,nearest,onCreekDeck,pois,roadBed,routes,villages} from './terrain';
import {HUMP_HALF_LENGTH,humpProfile} from './speed-hump-profile.mjs';

type Point={x:number;z:number;angle:number};
export type SpeedHump=Point&{road:string;width:number;signs:(Point&{advance:boolean})[]};
const sites=[
 {village:0,road:'main',offsets:[-245,285]},
 {village:0,road:'rodovia-poente',offsets:[345]},
 {village:1,road:'main',offsets:[-260,225]},
 {village:2,road:'north',offsets:[-310]},
 {village:3,road:'main',offsets:[-245,290]},
 {village:4,road:'estrada-capela',offsets:[-250,300]},
];
const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const roadPoint=new Vector3();

function sampleRoad(points:Vector3[],index:number,offset:number,loop:boolean):Point|undefined{
 const count=points.length-1+(loop?0:1),sign=Math.sign(offset)||1;
 let remaining=Math.abs(offset);
 while(Number.isFinite(remaining)){
  const next=loop?(index+sign+count)%count:index+sign;
  if(next<0||next>=count)return;
  const a=points[index],b=points[next],length=distance(a,b);
  if(length>0&&remaining<=length){
   const point=roadPoint.copy(a).lerp(b,remaining/length);
   return {x:point.x,z:point.z,angle:Math.atan2((b.x-a.x)*sign,(b.z-a.z)*sign)};
  }
  remaining-=length;
  index=next;
 }
}

function placeHumps(){
 const result:SpeedHump[]=[];
 for(const site of sites){
  const route=routes.find(r=>r.id===site.road)!;
  const {points,width}=route,loop=route.id==='main',village=villages[site.village];
  const anchor=nearest(village.x,village.z,points).index;
  for(const planned of site.offsets){
   for(const shift of [0,22,-22,47,-47,78,-78,112]){
    const offset=planned+shift*Math.sign(planned);
    const center=sampleRoad(points,anchor,offset,loop);
    const before=sampleRoad(points,anchor,offset-16,loop),after=sampleRoad(points,anchor,offset+16,loop);
    if(!center||!before||!after||Math.cos(before.angle-after.angle)<.992)continue;
    const level=roadBed(center.x,center.z);
    if(Math.max(Math.abs(roadBed(before.x,before.z)-level),Math.abs(roadBed(after.x,after.z)-level))>16*.045)continue;
    if([before,center,after].some(p=>bridgeAt(p.x,p.z)||onCreekDeck(p.x,p.z)||deepWater(p.x,p.z)))continue;
    if(villages.some(other=>distance(center,other)<175)||result.some(other=>distance(center,other)<260)||
      pois.some(other=>other.kind!=='village'&&distance(center,other)<55))continue;
    if(routes.some(other=>other.id!==route.id&&other.points.some(p=>distance(p,center)<36)))continue;
    const signs:SpeedHump['signs']=[];
    for(const direction of [-1,1])for(const setback of [150,5]){
     const p=sampleRoad(points,anchor,offset-direction*setback,loop);
     if(!p)continue;
     const side=direction*(width/2+1.15);
     const x=p.x-Math.cos(p.angle)*side,z=p.z+Math.sin(p.angle)*side;
     if(bridgeAt(x,z)||onCreekDeck(x,z)||deepWater(x,z)||pois.some(other=>distance({x,z},other)<80))continue;
     signs.push({x,z,angle:p.angle+(direction===1?Math.PI:0),advance:setback===150});
    }
    if(signs.length!==4)continue;
    result.push({...center,road:route.id,width,signs});
    break;
   }
  }
 }
 return result;
}

export const speedHumps=placeHumps();
const cells=new Map<string,SpeedHump[]>();
for(const hump of speedHumps){
 const extent=hump.width/2+HUMP_HALF_LENGTH;
 for(let x=Math.floor((hump.x-extent)/16);x<=Math.floor((hump.x+extent)/16);x++)
  for(let z=Math.floor((hump.z-extent)/16);z<=Math.floor((hump.z+extent)/16);z++){
   const key=x+','+z,list=cells.get(key)??[];
   list.push(hump);cells.set(key,list);
  }
}

export function speedHumpRelief(x:number,z:number){
 const nearby=cells.get(Math.floor(x/16)+','+Math.floor(z/16));
 if(!nearby)return 0;
 for(const hump of nearby){
  const dx=x-hump.x,dz=z-hump.z,s=Math.sin(hump.angle),c=Math.cos(hump.angle);
  const lateral=Math.abs(dx*c-dz*s);
  if(lateral<hump.width/2){
   const edge=Math.min(1,(hump.width/2-lateral)/.25);
   return humpProfile(dx*s+dz*c)*edge;
  }
 }
 return 0;
}

export const groundWithSpeedHumps=(x:number,z:number,y?:number)=>ground(x,z,y)+speedHumpRelief(x,z);
