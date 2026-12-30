import * as T from 'three';
import type {Track} from './map-layout';

const lengths=new WeakMap<Track,Float32Array>();
// Keep the paint in metres across streamed cells and permanent road sections.
export function distances(t:Track){
 let result=lengths.get(t);
 if(result)return result;
 result=new Float32Array(t.points.length);
 let s=0;
 for(let i=1;i<t.points.length;i++){
  const a=t.points[i-1],b=t.points[i];
  s+=Math.hypot(b.x-a.x,b.z-a.z);
  result[i]=s;
 }
 lengths.set(t,result);
 return result;
}

export function stripeStyle(track:Track,i:number){
 if(track.roadClass==='urbana')return 3;
 if(track.id==='viaduto-da-brisa')return 4;
 if(track.id==='serra-cobre'||track.id==='aguias-serra')return 2;
 // Keep a solid double yellow line on bends with limited sight distance.
 const a=track.points[Math.max(0,i-8)],b=track.points[i],c=track.points[Math.min(i+8,track.points.length-1)];
 const ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;
 return Math.abs(ax*bz-az*bx)>.12*(ax*bx+az*bz)?2:1;
}

export function markRibbon(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,track:Track,start:number){
 const g=mesh.geometry,count=g.attributes.position.count,cols=Math.max(2,Math.ceil(track.width/.5));
 const data=new Float32Array(count*4),s=distances(track);
 for(let j=0;j<count;j++){
  const i=start+Math.floor(j/(cols+1)),o=j*4;
  data[o]=(j%(cols+1)/cols-.5)*track.width;
  data[o+1]=s[i];data[o+2]=track.width*.5;data[o+3]=stripeStyle(track,i);
 }
 g.setAttribute('paving',new T.BufferAttribute(data,4));
 finishAsphalt(mesh.material);
}

export function finishAsphalt(material:T.MeshStandardMaterial){
 const compile=material.onBeforeCompile;
 material.customProgramCacheKey=()=>'asphalt-wear';
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  shader.vertexShader='attribute vec4 paving; varying vec4 lanes;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nlanes=paving;');
  shader.fragmentShader='varying vec4 lanes;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',colour)
   .replace('#include <normal_fragment_maps>',relief)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=1.-.14*paint-.09*polish;');
 };
}

const colour=`
 #include <color_fragment>
 float paint=0.,polish=0.,damage=0.;
 float lateral=abs(lanes.x),s=lanes.y,halfWidth=lanes.z;
 float px=clamp(fwidth(lanes.x),.002,.35);
 float along=max(.01,fwidth(s));
 float nearRoad=1.-smoothstep(24.,70.,length(vViewPosition));
 if(halfWidth>0.){
  vec2 pos=roadPosition;
  float broad=texture2D(weatherNoise,pos*.016).r;
  float grit=texture2D(weatherNoise,pos*.81).r;
  float chip=texture2D(weatherNoise,pos*.17).r;
  float wheel=abs(abs(lateral-halfWidth*.5)-.79);
  polish=1.-smoothstep(.05,.56,wheel+.14*(broad-.5));
  float verge=smoothstep(halfWidth-.52,halfWidth,lateral+.12*(chip-.5));
  float joint=1.-smoothstep(.008,.022+px,abs(lanes.x+.035*sin(.75*s)));
  diffuseColor.rgb*=vec3(.94,.9,.99)*(.88+.30*(broad-.5)+.4*(grit-.5)-.17*polish-.21*joint);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.155,.105),verge*(.08+.52*chip));
  // Isolated broken patches, with one deep cavity and a smaller satellite.
  if(nearRoad>0. && lanes.w<3.5){
   float block=floor(s/540.);
   float seed=fract(block*.618034);
   float ds=mod(s,540.)-180.-170.*seed;
   // Stagger the first repair so approach roads do not all wear at 180 m.
   if(block==0.)ds-=23.*(halfWidth-3.);
   if(abs(ds)<7.){
    float side=seed<.5?1.:-1.;
    vec2 delta=vec2(lanes.x-side*halfWidth*(.31+.36*seed),ds);
    float radius=.35+.24*fract(seed*4.7);
    float rock=texture2D(weatherNoise,pos*.39).r;
    float variant=fract(seed*9.3);
    vec2 q=delta;
    q.x+=.17*sin(q.y*7.+block)*radius+.24*q.y*(variant-.5);
    float rim=length(q*vec2(1.,.6+.42*variant))/radius;
    if(variant>.38){
     vec2 second=delta+vec2((.32+.57*variant)*side,1.05+variant);
     rim=min(rim,length(second*vec2(1.,.74))/(radius*(.34+.32*variant)));
    }
    rim+=.83*(chip-.5)+.53*(rock-.5)+.37*(grit-.5);
    float repair=1.-smoothstep(1.75,2.55,max(abs(delta.x),abs(delta.y)*.47)+.3*chip);
    float broken=1.-smoothstep(.94,1.09,rim);
    // Branching fractures in the binder just outside the missing aggregate.
    float angle=atan(q.y,q.x+.00001);
    float split=abs(sin(angle*5.+1.7*seed+rock*.78+sin(9.*length(q))*.21));
    float cracks=(1.-smoothstep(.015,.10+px,split))*(1.-smoothstep(1.22,2.65,rim));
    diffuseColor.rgb*=1.-.58*nearRoad*cracks;
    float lip=1.-smoothstep(.01,.27,abs(rim-1.12));
    float exposed=smoothstep(.44,.65,grit);
    diffuseColor.rgb*=1.-.21*nearRoad*repair;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.155,.125)*(.45+exposed),lip*.82*nearRoad);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.057,.039,.027)*(.18+.9*exposed+.52*rock),broken*nearRoad);
    damage=nearRoad*(.012*lip-.084*(1.-smoothstep(.69,1.08,rim))+.016*broken*grit);
   }
  }
  if(lanes.w<4.5){
   float solid=step(1.5,lanes.w)*(1.-step(2.5,lanes.w))+step(3.5,lanes.w);
   float period=lanes.w==3.?8.:12.;
   float gap=abs(mod(s+2.,period)-period*.5);
   float dash=1.-smoothstep(period*.16-min(period*.15,along),period*.16+along,gap);
   float wobble=(chip-.5)*.019;
   float centre=abs(lateral-solid*.151)+wobble;
   float border=abs(lateral-halfWidth+.27)-wobble;
   float line=(1.-smoothstep(.063-px,.079+px,centre))*mix(dash,1.,solid);
   float edge=1.-smoothstep(.066-px,.082+px,border);
   float flakes=smoothstep(.22,.47,grit+.24*(chip-.5));
   paint=max(line,edge)*mix(.88,.36+.62*flakes,nearRoad);
   vec3 enamel=edge>line?vec3(.92,.91,.82):vec3(1.,.57,.032);
   diffuseColor.rgb=mix(diffuseColor.rgb,enamel*(.95-.32*wetness)*(.8+.32*chip),paint);
  }
 }
`;

// Differentiate the recessed surface in view space so both headlamps and
// sunlight pick up the fractured rim. The wheel contact surface is unchanged.
const relief=`
 #include <normal_fragment_maps>
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
 vec3 rx=cross(sy,normal),ry=cross(normal,sx);
 float determinantRoad=dot(sx,rx);
 vec3 grad=rx*dFdx(damage)+ry*dFdy(damage);
 normal=normalize(max(1.e-9,abs(determinantRoad))*normal-sign(determinantRoad)*grad);
`;
