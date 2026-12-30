import {railSpan} from './interior-terrain';
import * as T from 'three';
import {tracks} from './map-layout';
import {cropRoads} from './biomes';
import {town} from './alem-da-rodovia';

// Index the distant farm belts once. The fine rows follow the surveyed
// verge; the distant rows use the land mesh itself, with no new colliders.
const stride=64;
const key=(x:number,z:number)=>x*65536+z;
const belts=new Map<number,number>();
for(const t of tracks)if(cropRoads.has(t.id)){
 for(let i=0;i<t.points.length;i+=16){
  const p=t.points[i],cx=Math.round(p.x/stride),cz=Math.round(p.z/stride);
  for(let x=cx-10;x<=cx+10;x++)for(let z=cz-10;z<=cz+10;z++){
   const distance=(x*stride-p.x)**2+(z*stride-p.z)**2;
   const id=key(x,z);
   if(distance<(belts.get(id)??650**2))belts.set(id,distance);
  }
 }
}
const {smoothstep}=T.MathUtils;
export function farmland(x:number,z:number){
 const d=belts.get(key(Math.round(x/stride),Math.round(z/stride)));
 if(d===undefined)return 0;
 const townGap=Math.max(Math.abs(x-town.x),Math.abs(z-town.z));
 const bank=smoothstep((x-railSpan.x)**2+(z-railSpan.z)**2,28**2,65**2);
 return bank*(1-smoothstep(d,360**2,640**2))*smoothstep(townGap,600,900);
}
export function scrub(x:number,z:number){
 const d=Math.hypot(x-3800,z+2200);
 return d>1750?0:1-smoothstep(d+110*Math.sin(z/185)+84*Math.cos(x/134),760,1500);
}

export function regionalGround(material:T.MeshStandardMaterial){
 const compile=material.onBeforeCompile;
 material.customProgramCacheKey=()=>'regional-ground';
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.vertexShader='attribute vec2 region; varying vec2 landMix;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nlandMix=region;');
  shader.fragmentShader='varying vec2 landMix;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   if(landMix.x>.001){
    vec2 survey=mat2(.98,-.199,.199,.98)*roadPosition;
    vec2 parcel=floor(survey/vec2(340.,116.));
    float k=mod(parcel.x+parcel.y*3.,4.);
    vec3 crop=k<.5?vec3(.42,.55,.049):k<1.5?vec3(.94,.52,.015):k<2.5?vec3(.062,.27,.039):vec3(.22,.42,.036);
    float phase=survey.y*3.8;
    float row=cos(phase)*(1.-smoothstep(.6,3.,fwidth(phase)));
    float furrow=cos(phase*.18)*(1.-smoothstep(1.,4.,fwidth(phase)*.18));
    diffuseColor.rgb=mix(diffuseColor.rgb,crop*(.86+.2*row+.11*furrow),landMix.x);
   }
   if(landMix.y>.001){
    vec2 p=roadPosition*.74;
    p+=.16*sin(p.yx*2.8)+.08*cos(p.xy*5.4);
    vec2 cell=vec2(1.,1.732);
    vec2 a=mod(p,cell)-.5*cell,b=mod(p+.5*cell,cell)-.5*cell;
    vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
    float fissure=smoothstep(.465,.499,max(h.x,dot(h,vec2(.5,.866))));
    float dry=1.-smoothstep(18.,92.,length(vViewPosition));
    vec3 clay=mix(vec3(.51,.217,.075),vec3(.86,.48,.21),.5+.5*sin(p.x*.14+sin(p.y*.17)));
    diffuseColor.rgb=mix(diffuseColor.rgb,clay*(.94-.57*fissure*dry),landMix.y*.88);
   }
  `);
 };
 return material;
}
