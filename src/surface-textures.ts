import * as T from 'three';

// Linear tint multiplies the biome / road colour already stored on the mesh.
// The two packed channels follow Three's AO (R) and roughness (G) convention.
const profiles={
 asphalt:{rough:.78,grain:.17,relief:.21,pebbles:4300},
 dirt:   {rough:.9,grain:.19,relief:.26,pebbles:680},
 gravel: {rough:.85,grain:.24,relief:.39,pebbles:2600},
 mud:    {rough:.58,grain:.11,relief:.15,pebbles:170},
 sand:   {rough:.93,grain:.14,relief:.12,pebbles:75},
 grass:  {rough:.95,grain:.18,relief:.24,pebbles:0},
 stone:  {rough:.81,grain:.14,relief:.17,pebbles:280},
 cobble: {rough:.79,grain:.13,relief:.17,pebbles:0},
 bark:   {rough:.88,grain:.19,relief:.24,pebbles:0},
 rings:  {rough:.84,grain:.11,relief:.12,pebbles:0},
 leaves: {rough:.76,grain:.09,relief:.08,pebbles:0},
 rock:   {rough:.82,grain:.24,relief:.34,pebbles:0},
 stucco: {rough:.91,grain:.19,relief:.38,pebbles:0},
 concrete:{rough:.83,grain:.14,relief:.19,pebbles:620},
 timber: {rough:.67,grain:.08,relief:.09,pebbles:0},
 enamel: {rough:.43,grain:.045,relief:.04,pebbles:0},
 terracotta:{rough:.77,grain:.12,relief:.14,pebbles:0},
};
export type SurfaceKind=keyof typeof profiles;
const size=256,mask=size-1,count=size*size;
const at=(x:number,y:number)=>(y&mask)*size+(x&mask);
const byte=(v:number)=>Math.round(255*Math.max(0,Math.min(1,v)));
let anisotropy=1;

function tile(name:string,data:Uint8Array){
 const texture=new T.DataTexture(data,size,size);
 texture.name=name;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;
 texture.anisotropy=anisotropy;
 texture.needsUpdate=true;
 return texture;
}

function* generate(kind:SurfaceKind){
 const profile=profiles[kind];
 let seed=7919;
 for(const c of kind)seed=Math.imul(seed,31)+c.charCodeAt(0);
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const height=new Float32Array(count),tone=new Float32Array(count);
 const base=new Uint8Array(count*4),normal=new Uint8Array(count*4),arm=new Uint8Array(count*4);

 // Periodic noise at three scales. Interpolate back to cell zero at both edges.
 const field=new Float32Array(count);
 for(const period of [64,16,4]){
  const n=size/period,grid=Float32Array.from({length:n*n},()=>random()-.5);
  for(let y=0;y<size;y++){
   if(y%32===0)yield;
   const row=Math.floor(y/period),j=row*n,k=((row+1)%n)*n;
   const v=y%period/period,b=v*v*(3-2*v);
   for(let x=0;x<size;x++){
    const i=Math.floor(x/period),m=(i+1)%n,u=x%period/period,a=u*u*(3-2*u);
    field[y*size+x]+=((1-a)*grid[j+i]+a*grid[j+m])*(1-b)+((1-a)*grid[k+i]+a*grid[k+m])*b;
   }
  }
 }
 const blocks=Float32Array.from({length:8*16},()=>random()-.5);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(x===0&&y%16===0)yield;
  const i=y*size+x,f=field[i],grain=random()-.5;
  let h=grain*profile.relief+f*.48,c=.89+grain*profile.grain+f*.1;
  if(kind==='stucco'){
   const pits=Math.max(0,-grain-.39)*7;
   h-=pits*.52;
   c+=.08*f-.26*pits;
  }else if(kind==='concrete'){
   const joint=Math.min(x,size-x,y,size-y);
   const groove=1-T.MathUtils.smoothstep(joint+f*.35,0,2);
   h-=groove*.76;
   c+=f*.09-groove*.24;
  }else if(kind==='timber'){
   const phase=y*Math.PI*3/16+f*2.4+Math.sin(x*Math.PI/64)*1.2;
   const grainLine=Math.pow(.5+.5*Math.cos(phase),4);
   const fibre=Math.sin(phase*4+f);
   c+=.16*f-.22*grainLine+.052*fibre;
   h+=.13*fibre-.24*grainLine;
  }else if(kind==='enamel'){
   const speck=Math.max(0,-grain-.48)*32;
   h=h*.16-speck*.21;
   c=.95+grain*.06+f*.046-speck*.21;
  }else if(kind==='terracotta'){
   // Eight curved channels across four overlapping courses.
   const lip=(y%64)/64,arch=Math.cos(x*Math.PI/16);
   const overlap=T.MathUtils.smoothstep(lip,0,.055)-lip;
   h+=2.35*arch+2.8*overlap;
   c+=.105*arch+.24*(overlap-.5)+blocks[(y>>6)*8+(x>>5)]*.14;
  }else if(kind==='bark'){
   // Long furrows split into finer fibres, warped by the periodic field.
   const phase=x*Math.PI/8+f*1.35+Math.sin(y*Math.PI/64+x*Math.PI/32)*.9;
   const split=Math.max(0,Math.cos(phase))**5;
   const fibre=Math.sin(phase*3+f*2);
   h+=.19*fibre-1.12*split;
   c+=.085*fibre-.41*split+f*.14;
  }else if(kind==='rings'){
   const dx=x-size*.5,dy=y-size*.5;
   const ring=Math.sin(Math.sqrt(dx*dx+dy*dy)*.88+f*2);
   c+=.11*ring-.22*Math.max(0,ring)**6;
   h+=ring*.15;
  }else if(kind==='rock'){
   const seam=Math.max(0,1-Math.abs(f+.23*Math.sin((x+y)*Math.PI/64))*12);
   const pits=Math.max(0,-grain-.35)*4;
   h-=.81*seam+pits*.64;
   c+=.18*f-.32*seam-.24*pits;
   // Spare blue channel stores a patchy moss mask, sampled only on damp rocks.
   arm[i*4+2]=byte(T.MathUtils.smoothstep(f+grain*.42,-.06,.39));
  }else if(kind==='cobble'){
   const row=y>>4,s=(x+(row%2)*16)&mask;
   const edge=Math.min(s%32+.5,31.5-s%32,y%16+.5,15.5-y%16);
   const bevel=T.MathUtils.smoothstep(edge+f*.55,.4,3.3);
   const block=blocks[row*8+(s>>5)];
   h+=bevel*(1.55+block*.38);
   c*=.42+bevel*(.58+block*.24);
  }else if(kind==='asphalt'){
   h*=.65;c-=Math.max(0,f-.35)*.12;
  }else if(kind==='sand'||kind==='mud'){
   const ridge=Math.sin(y*Math.PI/8+f*2+Math.sin(x*Math.PI/32));
   h+=ridge*.21;c+=ridge*.04;
  }
  height[i]=h;tone[i]=c;
 }

 // Embedded aggregate wraps across tile edges, including the normal gradients.
 for(let j=0;j<profile.pebbles;j++){
  if(j%256===0)yield;
  const cx=random()*size,cy=random()*size;
  const r=kind==='asphalt'?.6+random()*1.15:.85+random()**2*3.3;
  const tint=(random()-.56)*(kind==='asphalt'?.52:.76);
  const stretch=1+random()*.8,skew=random()-.5;
  for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
   const dome=1-((x-cx+skew*(y-cy))**2+(y-cy)**2*stretch)/(r*r);
   if(dome<=0)continue;
   const i=at(x,y);
   height[i]+=dome*r*(kind==='asphalt'?.12:.29);
   tone[i]+=dome*tint;
  }
 }
 if(kind==='leaves'){
  // Overlapping pointed leaves with a lighter central vein.
  for(let j=0;j<1450;j++){
   if(j%64===0)yield;
   const x=random()*size,y=random()*size,angle=random()*Math.PI;
   const a=Math.cos(angle),b=Math.sin(angle),r=4+random()*6,tint=.58+random()*.51;
   for(let v=-10;v<=10;v++)for(let u=-10;u<=10;u++){
    const length=(u*a+v*b)/r,width=Math.abs(u*b-v*a)/r;
    const edge=1-length*length-2.25*width;
    if(edge<=0)continue;
    const i=at(Math.floor(x)+u,Math.floor(y)+v);
    tone[i]=tint+.12*edge+.13*field[i]+(width<.055?.08:0);
    height[i]=edge*.72+.22*field[i];
   }
  }
 }
 if(kind==='grass'){
  for(let blade=0;blade<5500;blade++){
   if(blade%512===0)yield;
   const x=random()*size,y=random()*size,lean=random()*2-1,tint=random()*.36-.18;
   for(let k=0;k<4;k++){
    const i=at(Math.floor(x+k*lean),Math.floor(y+k));
    height[i]+=.14;tone[i]+=tint;
   }
  }
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(x===0&&y%16===0)yield;
  const i=y*size+x,p=i*4;
  const l=height[at(x-1,y)],r=height[at(x+1,y)],d=height[at(x,y-1)],u=height[at(x,y+1)];
  const dx=(l-r)*.5,dy=(d-u)*.5,scale=.5/Math.sqrt(1+dx*dx+dy*dy);
  normal[p]=byte(.5+dx*scale);normal[p+1]=byte(.5+dy*scale);normal[p+2]=byte(.5+scale);
  const cavity=Math.max(0,(l+r+d+u)*.25-height[i]);
  arm[p]=byte(1-Math.min(.54,cavity*1.15));
  arm[p+1]=byte(profile.rough+field[i]*.12+(.88-tone[i])*.32);
  const warmth=field[i]*(kind==='asphalt'?.01:.045);
  base[p]=byte(tone[i]+warmth);base[p+1]=byte(tone[i]);base[p+2]=byte(tone[i]-warmth);
  base[p+3]=normal[p+3]=arm[p+3]=255;
 }
 const packed=tile(kind+' AO + roughness',arm);
 return {map:tile(kind+' albedo',base),normalMap:tile(kind+' normal',normal),aoMap:packed,roughnessMap:packed};
}

type Maps=Record<'map'|'normalMap'|'aoMap'|'roughnessMap',T.DataTexture>;
const cache=new Map<SurfaceKind,Maps>();
// Prepare once during the progressive loading screen, never on a new road tile.
export function* prepareSurfaceTextures(){
 for(const kind of Object.keys(profiles) as SurfaceKind[]){
  if(!cache.has(kind))cache.set(kind,yield* generate(kind));
 }
}
export function surfaceTextures(kind:SurfaceKind){
 let maps=cache.get(kind);
 if(!maps){
  const work=generate(kind);
  let step=work.next();
  while(!step.done)step=work.next();
  maps=step.value;
  cache.set(kind,maps);
 }
 return maps;
}
export function textureQuality(value:number){
 anisotropy=value;
 for(const maps of cache.values())for(const texture of [maps.map,maps.normalMap,maps.aoMap]){
  if(texture.anisotropy===value)continue;
  texture.anisotropy=value;
  texture.needsUpdate=true;
 }
}

// MeshStandardMaterial defines STANDARD at runtime, but its type omits defines.
export function usePackedARM(material:T.MeshStandardMaterial){
 if(material.aoMap&&material.aoMap===material.roughnessMap&&'defines' in material&&material.defines){
  Object.assign(material.defines,{VALE_PACKED_ARM:1});
 }
}
