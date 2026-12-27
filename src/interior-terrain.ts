import {MathUtils} from 'three';
import {terrainNoise} from './terrain-noise';
import {dam,town,shoreRadius,forestFord,footbridge} from './alem-da-rodovia';
import {interior} from './map-layout';
import {abutmentHeight} from './reservoir-bridge';

const {smoothstep,lerp}=MathUtils;
type Basin={x:number;z:number;rx:number;rz:number;level:number;reservoir?:boolean};
export const reservoir:Basin={x:dam.x,z:-13170,rx:1520,rz:1400,level:dam.level,reservoir:true};
export const tailwater:Basin={x:dam.x,z:dam.z+208,rx:250,rz:216,level:dam.level-36};
const radius=(b:Basin,a:number)=>b===tailwater?1+.052*Math.sin(3*a)+.036*Math.cos(6*a):shoreRadius(a);
const upstreamEdge=dam.z-12,downstreamEdge=dam.z+20;
const farms=interior.sites.filter(p=>p.feature==='farm');
export const basins=[reservoir,tailwater,...farms.map(p=>({x:p.x+132,z:p.z+85,rx:65,rz:39,level:48} as Basin))];
export function shoreline(b:Basin){
 const ring=Array.from({length:144},(_,i)=>{
  const a=i*2*Math.PI/144,r=radius(b,a);
  return {x:b.x+b.rx*r*Math.cos(a),z:b.z+b.rz*r*Math.sin(a)};
 });
 if(!b.reservoir&&b!==tailwater)return ring;
 const limit=b===tailwater?downstreamEdge:upstreamEdge;
 const inside=(z:number)=>b===tailwater?z>=limit:z<=limit;
 return ring.flatMap((p,i)=>{
  const q=ring[(i+1)%ring.length],points=inside(p.z)?[p]:[];
  if(inside(p.z)!==inside(q.z))points.push({x:p.x+(q.x-p.x)*(limit-p.z)/(q.z-p.z),z:limit});
  return points;
 });
}
export function shoreDistance(b:Basin,x:number,z:number){
 const u=(x-b.x)/b.rx,v=(z-b.z)/b.rz;
 const d=(Math.hypot(u,v)-radius(b,Math.atan2(v,u)))*Math.min(b.rx,b.rz);
 if(b===tailwater)return Math.max(d,downstreamEdge-z);
 return b.reservoir?Math.max(d,z-upstreamEdge):d;
}
export function basinNear(x:number,z:number,margin=0,includeTailwater=true){
 if(x>-10000||x<-27000||z>0||z<-16500)return;
 if(includeTailwater&&z>=downstreamEdge&&Math.abs(x-dam.x)<tailwater.rx*1.19+margin&&Math.abs(z-tailwater.z)<tailwater.rz*1.19+margin)return tailwater;
 return basins.find(b=>b!==tailwater&&Math.abs(x-b.x)<b.rx*1.19+margin&&Math.abs(z-b.z)<b.rz*1.19+margin);
}
const wetRoad=interior.roads.find(r=>r.id==='roca')!;
export const ford=wetRoad.points[Math.floor(wetRoad.points.length*.32)];
export const onFord=(x:number,z:number)=>Math.abs(x-ford.x)<6&&Math.abs(z-ford.z)<14;
// Keep the crossing wide at the road and narrow it into the muddy verges.
export function fordSection(d:number){
 const bend=smoothstep(Math.abs(d),3,12);
 return {center:bend*Math.sin(d*.48),radius:(5.1+.35*Math.cos(d*.92))*(1-.96*bend)};
}
const railIndex=Math.floor(interior.rail.length*.61);
const ra=interior.rail[railIndex],rb=interior.rail[railIndex+1];
export const railSpan={x:ra.x,z:ra.z,yaw:Math.atan2(rb.x-ra.x,rb.z-ra.z)};
const sine=Math.sin(railSpan.yaw),cosine=Math.cos(railSpan.yaw);
function spanCoordinates(x:number,z:number){
 const dx=x-ra.x,dz=z-ra.z;
 return {along:dx*sine+dz*cosine,side:dx*cosine-dz*sine};
}
export function onRailBridge(x:number,z:number){
 if(Math.abs(x-ra.x)>36||Math.abs(z-ra.z)>36)return false;
 const p=spanCoordinates(x,z);return Math.abs(p.side)<2&&Math.abs(p.along)<32;
}
export function railCut(x:number,z:number){
 if(Math.abs(x-ra.x)>46||Math.abs(z-ra.z)>46)return 0;
 const p=spanCoordinates(x,z);
 return 4.1*(1-smoothstep(Math.abs(p.along),7,30))*(1-smoothstep(Math.abs(p.side),4,31));
}

// Height and colour queries use the same footprint as the collision lattice.
export function interiorHeight(x:number,z:number,h:number,course:()=>{distance:number;track:{id:string;points:{x:number;z:number}[]};index:number;x:number;z:number}){
 if(x<-28500||x>-9500||z<-16300||z>500)return h;
 const cityWeight=1-smoothstep(Math.max(Math.abs(x-town.x),Math.abs(z-town.z)),650,1350);
 if(cityWeight)h=lerp(h,64+(x-town.x)*.006+(z-town.z)*.004,cityWeight);
 const ridge=Math.hypot((x+23950)/3850,(z+12200)/3270);
 if(ridge<1)h+=(1-smoothstep(ridge,0,1))*(240+39*Math.sin(z/520)+24*Math.cos(x/430+z/580));
 const basin=basinNear(x,z,270,false);
 if(basin){
  const d=shoreDistance(basin,x,z),apron=basin.reservoir?260:135;
  if(d<apron){
   const bank=basin.level+Math.max(-11,Math.min(7,d*.115));
   h=lerp(bank,h,smoothstep(d,24,apron));
  }
 }
 const dx=Math.abs(x-dam.x),dz=z-dam.z;
 const crest=smoothstep(620-dx,0,170)*(1-smoothstep(Math.abs(dz),10,50));
 if(crest)h=lerp(h,dam.level+5,crest);
 // The eight-metre terrain grid keeps the crest flat under the full road.
 if(dx<420&&dz>-55&&dz<610){
  if(dz<0)h=lerp(h,dam.level-2,smoothstep(-dz,10,18)*(1-smoothstep(-dz,25,55))*(1-smoothstep(dx,340,420)));
  if(dz>6){
   const d=shoreDistance(tailwater,x,z);
   const bank=tailwater.level+Math.max(-9,d*.36);
   const valley=lerp(bank,h,smoothstep(d,8,145));
   h=lerp(h,valley,smoothstep(dz,6,21)*(1-smoothstep(dx,360,420)));
   const hillside=smoothstep(d,16,100)*(1-smoothstep(d,105,164))*smoothstep(dx,120,240)
    *(1-smoothstep(dx,330,415))*smoothstep(dz,15,85)*(1-smoothstep(dz,300,490));
   h+=hillside*(36+9*Math.sin(x/41)+8*Math.cos(z/27));
  }
 }
 h=abutmentHeight(x,z,h);
 if(x>-21000&&x<-16320&&z<-9930&&z>-12500){
  const n=course();
  if(n.track===interior.forest&&n.distance<24){
   const fade=smoothstep(Math.min(n.index,interior.forest.points.length-2-n.index),6,24);
   const rolls=2.4*terrainNoise(x/125,z/125)+.85*terrainNoise((x+z)/96,(z-x)/96);
   h+=fade*smoothstep(Math.abs(x-footbridge.x),12,65)*(1-smoothstep(n.distance,6,24))*rolls;
  }
  if(Math.abs(x-forestFord.x)<40)
   h-=.65*(1-smoothstep(Math.abs(x-forestFord.x),0,36))*(1-smoothstep(Math.abs(z-forestFord.z),14,30));
  if(Math.abs(x-footbridge.x)<40){
   const along=Math.abs(x-footbridge.x),side=Math.abs(z-footbridge.z);
   h=lerp(h,footbridge.level,(1-smoothstep(along,10,40))*(1-smoothstep(side,8,32)));
   h-=1.6*(1-smoothstep(along,0,8))*(1-smoothstep(side,8,24));
  }
 }
 if(Math.abs(x-ford.x)<65&&Math.abs(z-ford.z)<40)
  h-=1.15*(1-smoothstep(Math.abs(x-ford.x),3,64))*(1-smoothstep(Math.abs(z-ford.z),12,40));
 if(x>-14600&&x<-12200&&z>-8150&&z<-6020){
  const n=course();
  if(n.distance<22&&(n.track.id.startsWith('motocross')||n.track.id==='enduro-subida'||n.track.id==='enduro-descida')){
   const mx=n.track.id.startsWith('motocross'),p=n.track.points[n.index],q=n.track.points[n.index+1];
   const dx=q.x-p.x,dz=q.z-p.z,side=((x-n.x)*dz-(z-n.z)*dx)/Math.hypot(dx,dz);
   const banks=.14*side*Math.sin(n.x/85+n.z/120);
   const ribs=.65*Math.sin(n.x/6.8+n.z/9),jump=3.6*Math.max(0,Math.cos(n.x/42-n.z/59))**4;
   // Fade to natural grade on both sides of each junction.
   const ends=Math.min(n.index,n.track.points.length-2-n.index);
   h+=(1-smoothstep(n.distance,4,22))*smoothstep(ends,0,15)*(banks+(mx?ribs+jump:3.8*Math.sin(n.x/52+n.z/110)+1.2*Math.cos(n.z/11)));
  }
 }
 return h;
}
