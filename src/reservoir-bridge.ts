import {MathUtils} from 'three';
import {interior} from './map-layout';
import {besideTrack,dam} from './alem-da-rodovia';
import {shoulderWidth} from './road-junctions';

// Locate the abutments on the existing survey, after the Caminho das Águas
// junction and before the crest of the dam. X is monotone on this approach.
const track=interior.roads.find(t=>t.id==='agreste-leste')!;
const station=(x:number)=>track.points.findIndex(p=>p.x>=x&&Math.abs(p.z-dam.z)<100);
const half=track.width/2+shoulderWidth,level=dam.level+5;
function crossing(first:number,last:number){
 const west=track.points[first].x,east=track.points[last].x;
 const edges=[-half,half].map(offset=>Array.from({length:last-first+1},(_,i)=>besideTrack(track,i+first,offset)));

 function edgeZ(line:{x:number;z:number}[],x:number){
  let l=0,r=line.length-1;
  while(l+1<r){const mid=(l+r)>>1;if(line[mid].x<x)l=mid;else r=mid}
  const a=line[l],b=line[r];
  return a.z+(b.z-a.z)*(x-a.x)/(b.x-a.x);
 }
 function contains(x:number,z:number){
  if(x<west-half||x>east+half||Math.abs(z-dam.z)>75)return false;
  const start=edges[0][0],end=edges[0].at(-1)!;
  // Test the oblique end joints as well as the two curved outside edges.
  if((x-start.x)*Math.sin(start.angle)+(z-start.z)*Math.cos(start.angle)<-1e-6||
     (x-end.x)*Math.sin(end.angle)+(z-end.z)*Math.cos(end.angle)>1e-6)return false;
  return z>=edgeZ(edges[1],x)-1e-6&&z<=edgeZ(edges[0],x)+1e-6;
 }

 // Only grade the embankments at the two ends. The lake bed, shoreline
 // and water plane under the free spans retain their surveyed heights.
 function grade(x:number,z:number,h:number){
  if(x<west-78||x>east+85||Math.abs(z-dam.z)>100)return h;
  const d=x<(west+east)/2?west-x:x-east;
  if(d < -25)return h;
  const center=(edgeZ(edges[0],x)+edgeZ(edges[1],x))/2;
  const weight=MathUtils.smoothstep(d,-25,-10)*(1-MathUtils.smoothstep(d,12,78))
   *(1-MathUtils.smoothstep(Math.abs(z-center),19,40));
  return MathUtils.lerp(h,level,weight);
 }
 return {track,first,last,level,half,contains,grade};
}

export const reservoirBridge=crossing(station(-14423),station(-14032));
const eastStart=station(-12990);
export const eastBridge=crossing(eastStart,eastStart+96);
export const crossings=[reservoirBridge,eastBridge];
export function onReservoirBridge(x:number,z:number){
 return reservoirBridge.contains(x,z)||eastBridge.contains(x,z);
}
export function abutmentHeight(x:number,z:number,h:number){
 return eastBridge.grade(x,z,reservoirBridge.grade(x,z,h));
}
