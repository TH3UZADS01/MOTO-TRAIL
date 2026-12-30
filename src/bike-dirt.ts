import * as T from 'three';
import {vehicles,type VehicleId} from './vehicles';
import {localProgress} from './save-store';
import {surfaceRain,rainShader,bikeBeads} from './surface-rain';

const metresToFull={asfalto:432000,paralelepipedo:432000,grama:36000,terra:19500,cascalho:21600,areia:16500,lama:9600};
export function nextDirt(level:number,surface:keyof typeof metresToFull,metres:number,washSeconds:number){
 return T.MathUtils.clamp(level+roadGrime(surface,0,metres).bike-washSeconds/5,0,1);
}
// Dry dust settles slowly on clothes. Wet trails throw heavier mud.
export function roadGrime(surface:keyof typeof metresToFull,wet:number,metres:number){
 const paved=surface==='asfalto'||surface==='paralelepipedo';
 const muddy=surface==='lama'||(surface==='terra'&&wet>.32);
 const rate=metresToFull[muddy?'lama':surface];
 const spray=1+wet*(paved?3:muddy?.5:1);
 const dirt=Math.max(0,metres)*spray/rate;
 return {bike:dirt,clothes:dirt*(muddy?.81:paved?.24:.52)/3};
}
// Rain removes loose grime. Only the wash bay removes the last 20%.
export function rainRinse(level:number,exposure:number,seconds:number){
 return level<=.2?level:Math.max(.2,level-exposure*seconds*.003);
}
// A light coat still takes a full pass of the lance. Heavier grime
// extends the wash to five seconds. A released trigger preserves progress.
export class WashPass {
 private start=0;
 reset(){this.start=0}
 update(bike:{value:number},clothes:{value:number},layer:ReturnType<typeof roadGrime>,seconds:number){
  const rinse=seconds?this.rinse(bike.value,seconds):0;
  bike.value=T.MathUtils.clamp(bike.value+layer.bike-rinse,0,1);
  clothes.value=T.MathUtils.clamp(clothes.value+layer.clothes,0,1);
 }
 rinse(level:number,seconds:number){
  if(!this.start)this.start=level;
  return seconds*this.start/(2+3*this.start);
 }
 progress(level:number){return this.start?Math.round(100*(1-level/this.start)):0}
}
export function loadDirt(){
 const levels=Object.fromEntries(vehicles.map(v=>[v.id,0])) as Record<VehicleId,number>;
 return {...levels,...localProgress().read().data.dirt};
}
export function saveDirt(levels:Record<VehicleId,number>,clothingDirt?:number){
 try{localProgress().update(data=>{data.dirt=levels;if(clothingDirt!==undefined)data.clothingDirt=clothingDirt})}catch{}
}

export function inWashBay(bay:{x:number;z:number;angle:number},x:number,z:number){
 const dx=x-bay.x,dz=z-bay.z,c=Math.cos(bay.angle),s=Math.sin(bay.angle);
 return Math.abs(c*dx-s*dz)<2.9&&Math.abs(s*dx+c*dz)<3.9;
}

// Object-space splashes stay on each moving part and blend over its current paint and maps.
export function bindDirt(body:T.Group,excluded:T.Object3D[],wheels:T.Group[]){
 const materials=new Set<T.MeshStandardMaterial>();
 body.updateWorldMatrix(true,true);
 const inverse=body.matrixWorld.clone().invert(),matrix=new T.Matrix4();
 function visit(object:T.Object3D,onWheel=false){
  if(excluded.includes(object))return;
  onWheel ||= wheels.some(w=>w===object);
  if(object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial && !object.material.transparent){
   materials.add(object.material);
   // Bake the onset into the neutral chassis pose. Shared paint can span
   // different heights and a spinning wheel must keep its own splashes.
   if(object.geometry.hasAttribute('dirtStart'))object.geometry=object.geometry.clone();
   const p=object.geometry.attributes.position,starts=new Uint8Array(p.count);
   if(!onWheel){
    const m=matrix.multiplyMatrices(inverse,object.matrixWorld).elements;
    for(let i=0;i<p.count;i++){
     const y=m[1]*p.getX(i)+m[5]*p.getY(i)+m[9]*p.getZ(i)+m[13];
     starts[i]=Math.round(255*(.14+.58*T.MathUtils.smoothstep(y,.18,1.36)));
    }
   }
   object.geometry.setAttribute('dirtStart',new T.BufferAttribute(starts,1,true));
  }
  for(const child of object.children)visit(child,onWheel);
 }
 visit(body);
 return soilMaterials(materials,true);
}
export function soilMaterials(materials:Iterable<T.MeshStandardMaterial>,staged=false){
 const level={value:0,wet:{value:0}};
 for(const material of materials){
  material.customProgramCacheKey=()=>staged?'bike-grime-v3':'clothes-grime-v2';
  material.onBeforeCompile=shader=>{
   shader.uniforms.bikeDirt=level;
   shader.uniforms.soilWet=level.wet;
   shader.vertexShader=(staged?'attribute float dirtStart;\n':'')+'varying float soilStart;\nvarying vec3 dirtPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
soilStart=${staged?'dirtStart':'0.0'};
dirtPosition=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`);
   shader.fragmentShader=`uniform float bikeDirt,soilWet;
varying float soilStart;
varying vec3 dirtPosition;
float soilHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float soilNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(soilHash(i),soilHash(i+vec2(1,0)),f.x),mix(soilHash(i+vec2(0,1)),soilHash(i+1.0),f.x),f.y);
}
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
if(bikeDirt>soilStart){
 float amount=clamp((bikeDirt-soilStart)/${staged?'min(.52,1.0-soilStart)':'1.0'},0.0,1.0);
 vec2 p=dirtPosition.zy+dirtPosition.x*vec2(.72,.43);
 float mud=.65*soilNoise(p*18.0)+.35*soilNoise(p*85.0);
 float cover=sqrt(amount)*smoothstep(.68-amount*.34,.84-amount*.25,mud);
 vec3 soil=mix(vec3(.33,.209,.11),vec3(.098,.044,.016),soilWet);
 diffuseColor.rgb=mix(diffuseColor.rgb,soil*(.65+.65*mud),cover*.9);
}`);
   if(staged){
    Object.assign(shader.uniforms,surfaceRain);
    const varying='varying vec2 bikeRainXZ;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     bikeRainXZ=(modelMatrix*vec4(transformed,1.)).xz;
    `);
    shader.fragmentShader=varying+rainShader+shader.fragmentShader.replace(
     '#include <opaque_fragment>',bikeBeads+'\n#include <opaque_fragment>');
   }
  };
 }
 return level;
}
