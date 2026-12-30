import {onTimberDeck} from './alem-da-rodovia';
import * as T from 'three';
import {type Track} from './map-layout';
import {nearestRoute,roadBed,onCreekDeck} from './terrain';
import {roadQuad,junctions} from './road-junctions';
import {surfaceMaterial,worldUV} from './graphics';
import {wetRoad} from './weather-materials';

// Lateral position is normalised to the existing half width, never the verge.
const columns=[-1,-.92,-.85,-.76,-.61,-.49,-.41,-.33,-.21,0,.21,.33,.41,.49,.61,.76,.85,.92,1];
const rowsFor=(t:Track)=>t.roadClass==='trilha'?6:3;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
function bowl(v:number){return Math.max(0,1-v*v)}
export function hollow(u:number,s:number){
 const r=Math.abs(u),lane=u<0?-1:1;
 const wave=.5+.31*Math.sin(s*.87+lane*1.7+r*5)+.19*Math.cos(s*1.43+lane);
 const bend=.034*Math.sin(s*.93+lane);
 const rut=bowl((r-.41-bend)/.16)*(.34+.66*wave);
 const ditch=bowl((r-.85+bend)/.14)*(.41+.59*wave);
 const pit=bowl((u-.62*Math.sin(Math.floor(s/11)*13))/.26)*bowl((s%11-5.5)/1.9);
 return Math.max(rut,ditch,pit);
}
export function waterAt(x:number,z:number,wet:number){
 if(wet<.15||onCreekDeck(x,z)||onTimberDeck(x,z))return 0;
 const n=nearestRoute(x,z,7),t=n.track;
 if(t.surface!=='terra'||n.distance>=t.width/2||junctions.get(t)?.has(n.index))return 0;
 const start=t.points[n.index],end=t.points[n.index+1],dx=end.x-start.x,dz=end.z-start.z;
 const f=clamp(((n.x-start.x)*dx+(n.z-start.z)*dz)/Math.max(1e-12,dx*dx+dz*dz));
 const u=Math.sign((x-n.x)*dz-(z-n.z)*dx)*n.distance*2/t.width;
 // Match the sampled geometry rather than evaluating a different continuous rut.
 const rows=rowsFor(t),row=Math.min(rows-1,Math.floor(f*rows));
 const s=4*(n.index+row/rows),v=f*rows-row;
 let k=1;
 while(k<columns.length-1&&columns[k]<u)k++;
 const l=columns[k-1],r=columns[k],w=(u-l)/(r-l);
 const a=hollow(l,s),b=hollow(r,s),c=hollow(l,s+4/rows),d=hollow(r,s+4/rows);
 const depth=w+v<1?a+(b-a)*w+(c-a)*v:d+(b-d)*(1-v)+(c-d)*(1-w);
 return clamp((depth+wet*.55-1.01)*5)*wet;
}

export function dirtMaterial(){
 const material=surfaceMaterial('dirt',0xc18b60);
 wetRoad(material,true,false,true);
 return material;
}

export class DirtStrip {
 private positions:Float32Array;
 private profile:Float32Array;
 private indices:Uint16Array|Uint32Array;
 private vertices=0;
 private count=0;
 // Allocate once per tile instead of growing and copying three JS arrays.
 constructor(segments:number){
  const capacity=segments*7*(columns.length+2);
  this.positions=new Float32Array(capacity*3);
  this.profile=new Float32Array(capacity*3);
  this.indices=capacity>65535?new Uint32Array(capacity*6):new Uint16Array(capacity*6);
 }
 private next=-1;
 private last?:Track;
 append(t:Track,i:number,lift:number,shoulder=0){
  const [a,b,c,d]=roadQuad(t,i,-t.width/2,t.width/2);
  const joins=junctions.get(t),rows=rowsFor(t);
  // Join the existing verges to the outermost vertices so both follow the
  // same elevation samples even across a sloping terrain triangle.
  const edge=1+shoulder*2/t.width;
  const lanes=shoulder?[-edge,...columns,edge]:columns;
  const continuous=this.last===t&&this.next===i;
  this.last=t;this.next=i+1;
  for(let j=continuous?1:0;j<=rows;j++){
   const f=j/rows,s=(i+f)*4;
   const fade=j===0&&(joins?.has(i-1)||i===0)||j===rows&&(joins?.has(i+1)||i===t.points.length-2)?0:1;
   const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
   const dx=d.x+(c.x-d.x)*f-x,dz=d.z+(c.z-d.z)*f-z;
   for(let k=0;k<lanes.length;k++){
    const u=lanes[k],v=(1+u)*.5,r=Math.abs(u),px=x+dx*v,pz=z+dz*v;
    const depth=r>=1?0:hollow(u,s)*fade;
    const crown=.057*bowl(u/.34)+.026*bowl((r-.64)/.23);
    const ripple=.012*Math.sin(s*2.2+u*4)+.009*Math.sin(s*.98-u*6);
    const relief=fade*(crown+ripple*Math.max(0,1-r))-.066*depth;
    const idx=this.vertices++,o=3*idx;
    this.positions[o]=px;
    this.positions[o+1]=roadBed(px,pz)+Math.max(.014,lift+relief);
    this.positions[o+2]=pz;
    this.profile[o]=u;this.profile[o+1]=s;this.profile[o+2]=depth;
    if((j||continuous)&&k){
     const prev=idx-lanes.length;
     const dst=this.indices,m=this.count;
     dst[m]=prev-1;dst[m+1]=idx-1;dst[m+2]=prev;
     dst[m+3]=prev;dst[m+4]=idx-1;dst[m+5]=idx;this.count+=6;
    }
   }
  }
 }
 addTo(group:T.Object3D,material:T.MeshStandardMaterial){
  if(!this.count)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(this.positions.slice(0,this.vertices*3),3));
  g.setAttribute('profile',new T.BufferAttribute(this.profile.slice(0,this.vertices*3),3));
  g.setIndex(new T.BufferAttribute(this.indices.slice(0,this.count),1));g.computeVertexNormals();worldUV(g,2.5);
  const mesh=new T.Mesh(g,material);
  mesh.userData.sharedMaterial=true;mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
 }
}
