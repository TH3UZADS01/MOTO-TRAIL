import {MathUtils} from 'three';
import {tracks,interior,places} from './map-layout';
import {dam,forestFord,footbridge,town} from './alem-da-rodovia';
import {shoulderWidth} from './road-junctions';
import {cropRoads} from './biomes';
import {terrainNoise} from './terrain-noise';

const {smoothstep}=MathUtils;
type Point={x:number;z:number};
type Span=Point & {dx:number;dz:number;inverse:number;radius:number;kind:'mountain'|'forest'|'field'|'open'};
const cells=new Map<number,Span[]>(),size=64,reach=204;
const key=(x:number,z:number)=>x*65536+z;
function distanceSq(x:number,z:number,s:Span){
 const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(1,(a*s.dx+b*s.dz)*s.inverse));
 return (a-t*s.dx)**2+(b-t*s.dz)**2;
}
function register(span:Span){
 const {x,z,dx,dz,radius}=span,pad=radius+reach;
 for(let i=Math.floor((Math.min(x,x+dx)-pad)/size);i<=Math.floor((Math.max(x,x+dx)+pad)/size);i++){
  for(let j=Math.floor((Math.min(z,z+dz)-pad)/size);j<=Math.floor((Math.max(z,z+dz)+pad)/size);j++){
   const k=key(i,j),list=cells.get(k);
   if(list)list.push(span);else cells.set(k,[span]);
  }
 }
}
// A capsule around each chord includes every bend in the original survey.
// Extra padding keeps even the far vertex of a contact triangle off the road.
function protect(points:Point[],width:number,kind:Span['kind']='open'){
 for(let i=0;i<points.length-1;){
  let j=i+1;
  const {x,z}=points[i];
  while(j+1<points.length&&j-i<12&&(points[j+1].x-x)**2+(points[j+1].z-z)**2<36**2)j++;
  const dx=points[j].x-x,dz=points[j].z-z;
  const span={x,z,dx,dz,inverse:1/(dx*dx+dz*dz||1),radius:0,kind};
  let deviation=0;
  for(let k=i+1;k<j;k++)deviation=Math.max(deviation,distanceSq(points[k].x,points[k].z,span));
  span.radius=width/2+shoulderWidth+Math.sqrt(deviation);
  register(span);
  i=j;
 }
}
const highPasses=new Set(['aguias-serra','aguias-crista','aguias-lajedo','ridge','serra-cobre','pe-da-serra']);
for(const track of tracks)protect(track.points,track.width,track===interior.forest?'forest':highPasses.has(track.id)?'mountain':cropRoads.has(track.id)?'field':'open');
protect(interior.rail,10);
for(const p of [...places,footbridge,forestFord]){
 const radius='kind' in p?(p.kind==='village'?145:p.kind==='farm'?100:72):48;
 register({x:p.x,z:p.z,dx:0,dz:0,inverse:0,radius,kind:'open'});
}

export function roadsideRelief(x:number,z:number,step:number){
 const spans=cells.get(key(Math.floor(x/size),Math.floor(z/size)));
 if(!spans)return 0;
 let edge=reach,mountain=reach,forest=reach,field=reach;
 const margin=step*Math.SQRT2;
 for(const s of spans){
  const d2=distanceSq(x,z,s);
  if(d2<=(margin+s.radius)**2)return 0;
  const limit=s.kind==='mountain'?mountain:s.kind==='forest'?forest:s.kind==='field'?field:edge;
  if(d2>=(s.radius+limit)**2)continue;
  const d=Math.sqrt(d2)-s.radius;
  edge=Math.min(edge,d);
  if(s.kind==='mountain')mountain=d;
  if(s.kind==='forest')forest=d;
  if(s.kind==='field')field=d;
 }
 if(edge>=reach)return 0;

 const open=smoothstep(Math.max(Math.abs(x-town.x),Math.abs(z-town.z)),700,950)
  *smoothstep(Math.max(Math.abs(x-dam.x)-dam.halfLength,Math.abs(z-dam.z)),80,300)
  *(1-smoothstep(x,5200,5820));
 if(!open)return 0;
 const d=edge-margin;
 // Drainage hollows give way to outcrops. Vary summit height and setback
 // in world space, so neighbouring routes share ridges instead of walls.
 // Rotate successive layers to keep ridgelines off the terrain grid.
 // Even the finest layer spans four terrain steps.
 const u=.8*x+.6*z,v=.8*z-.6*x;
 const wave=1.2*terrainNoise(u/256,v/256)+.5*terrainNoise(x/128,z/128);
 const folds=terrainNoise(v/64,-u/64)+.52*terrainNoise(z/32,-x/32);
 // Retain the original forest corridor and mountain grades, including
 // the 22 m probe that determines which shoulder gets the guardrail.
 const wild=1-smoothstep(forest,75,reach);
 const ditch=smoothstep(d,0,9)*(1-smoothstep(d,9,24));
 const fade=1-smoothstep(edge,112,reach);
 const pass=1-smoothstep(Math.min(mountain,forest),162,reach);
 const summit=42+15*wave+9*folds+wild*(29+8*folds);
 const rise=smoothstep(d,6-5*wild,91+12*wave-23*wild);
 const hills=summit*rise*fade-(1.65+.48*wave)*(1-.7*wild)*ditch;
 if(pass===1)return open*hills;

 // Sparse knolls fill empty stretches. Fields and riverbanks stay open.
 const knoll=smoothstep(wave+.65*folds,.53,1.38)*smoothstep(field,95,185);
 const plain=(1.2+1.35*wave+.4*folds+19*knoll)*smoothstep(d,6,91+12*wave)*fade
  -(.55+.14*wave)*ditch;
 return open*MathUtils.lerp(plain,hills,pass);
}
