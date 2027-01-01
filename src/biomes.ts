import {terrainNoise} from './terrain-noise';
import {coastalBlend,shoreline} from './coast';
import * as T from 'three';
import {town} from './alem-da-rodovia';
import {villages,tracks,riverStart,riverEnd,riverX,riverWidth,horizons,creekX,creekWidth,creekHalfLength} from './map-layout';
export const BIOME_TUNING={dryCenterX:3800,dryCenterZ:-2200,dryRadius:1700,forestNorth:-1700,transition:900,detailDistance:420,treeRetention:.82};
export type BiomeWeights={forest:number;pasture:number;dry:number;urban:number;coast:number};
// Continuous weights also drive vegetation probabilities: no hard biome borders.
export function biomeAt(x:number,z:number):BiomeWeights{
 if(x>-26700&&x<-10000&&z>-15800&&z<-2500){
  const urban=1-T.MathUtils.smoothstep(Math.max(Math.abs(x-town.x),Math.abs(z-town.z)),520,720);
  const edge=T.MathUtils.smoothstep(Math.min(x+26700,-10000-x,z+15800,-2500-z),0,480);
  const dry=edge*(1-urban)*(.48+.18*Math.sin(x/950)*Math.cos(z/860));
  return {urban,forest:0,dry,pasture:1-dry-urban,coast:0};
 }
 const t=BIOME_TUNING,dry=(1-T.MathUtils.smoothstep(Math.hypot(x-t.dryCenterX,z-t.dryCenterZ),t.dryRadius*.45,t.dryRadius))*.95;
 // Past 240 m the urban weight is exactly zero.
 let nearest=240;
 for(const v of villages){
  const dx=x-v.x,dz=z-v.z;
  if(Math.abs(dx)<nearest&&Math.abs(dz)<nearest)nearest=Math.min(nearest,Math.hypot(dx,dz));
 }
 const urban=1-T.MathUtils.smoothstep(nearest,85,240);
 const western=1-T.MathUtils.smoothstep(-x,1800,2700)*(.62+.18*Math.cos(x/510)*Math.sin(z/670));
 const coast=coastalBlend(x,z),forest=western*T.MathUtils.smoothstep(-z,-t.forestNorth-t.transition,-t.forestNorth+t.transition);
 return {forest:(1-dry)*(1-urban)*forest*(1-coast),pasture:(1-dry)*(1-urban)*(1-forest)*(1-coast),dry:dry*(1-urban)*(1-coast),urban:urban*(1-coast),coast};
}
const tones={forest:new T.Color('#528344'),pasture:new T.Color('#99af57'),dry:new T.Color('#bd9d6b'),urban:new T.Color('#98ad60'),coast:new T.Color('#dfcf9c')};
const toneKeys=Object.keys(tones) as (keyof BiomeWeights)[];
export function biomeColor(x:number,z:number,c=new T.Color()){
 const weights=biomeAt(x,z);c.setRGB(0,0,0);
 for(const k of toneKeys){const w=weights[k],t=tones[k];c.r+=t.r*w;c.g+=t.g*w;c.b+=t.b*w}
 return c.multiplyScalar(.96+.04*Math.sin(x/71)*Math.cos(z/83));
}
export type Plant='broadleaf'|'palm'|'cactus'|'shrub'|'grass';
export function plantAt(x:number,z:number,r:number):Plant|undefined{
 const b=biomeAt(x,z);
 if(r<b.coast)return x>shoreline(z)-65?'grass':r<b.coast*.55?'palm':'shrub';
 r-=b.coast;
 if(r<b.dry)return r<b.dry*.36?'cactus':r<b.dry*.72?'shrub':'grass';
 r-=b.dry;
 // Leave the removed conifer slots empty without shifting the remaining distribution.
 if(r<b.forest)return r<b.forest*.5?undefined:'broadleaf';
 return r-b.forest<(b.pasture+b.urban)*.22?'broadleaf':r-b.forest<(b.pasture+b.urban)*.55?'shrub':'grass';
}

export const isTree=(kind:Plant)=>kind==='broadleaf'||kind==='palm';
// Sample a separate integer grid so thinning is independent of grove density
// and never advances the random sequence used for nearby scenery.
export function keepTree(x:number,z:number){
 const roll=(terrainNoise(Math.round(x*10),Math.round(z*10))+1)*.5;
 return roll<BIOME_TUNING.treeRetention;
}
export const detailVerge=56;
export const cropRoads=new Set(['roca','baixio','farm','fields','vale-milho','atalho-pasto','via-da-estacao']);

// Keep the existing density in mountain views. Index the winding passes once
// so distant scenery candidates need no extra nearest-road searches.
const scenicRoads=new Set(['ridge','serra-cobre','aguias-serra','pe-da-serra']);
const scenicCells=new Set<string>(),cellSize=64;
const reach=BIOME_TUNING.detailDistance;
for(const track of tracks){
 if(!scenicRoads.has(track.id))continue;
 let last:T.Vector3|undefined;
 for(const p of track.points){
  if(last&&last.distanceToSquared(p)<32**2)continue;
  last=p;
  for(let i=Math.floor((p.x-reach)/cellSize);i<=Math.floor((p.x+reach)/cellSize);i++)
   for(let j=Math.floor((p.z-reach)/cellSize);j<=Math.floor((p.z+reach)/cellSize);j++)
    if(((i+.5)*cellSize-p.x)**2+((j+.5)*cellSize-p.z)**2<=reach**2)scenicCells.add(i+','+j);
 }
}
export const wildVerge=40;
export function wildDetailArea(x:number,z:number,roadDistance:number){
 return roadDistance<wildVerge
  ||(z>=riverStart&&z<=riverEnd&&Math.abs(x-riverX(z))<riverWidth/2+wildVerge)
  ||(Math.abs(z-horizons.creek.z)<=creekHalfLength&&Math.abs(x-creekX(z))<creekWidth/2+wildVerge)
  ||scenicCells.has(Math.floor(x/cellSize)+','+Math.floor(z/cellSize));
}
export function keepWildDetail(x:number,z:number,roadDistance:number,kind?:Plant){
 if(!wildDetailArea(x,z,roadDistance))return false;
 if(roadDistance<=28||kind==='shrub'||kind==='cactus')return true;
 const grove=terrainNoise(x/72,z/72);
 const density=.23+.20*grove;
 const threshold=T.MathUtils.lerp(1,density,T.MathUtils.smoothstep(roadDistance,28,detailVerge));
 return (terrainNoise(Math.floor(x),Math.floor(z))+1)*.5<threshold;
}
