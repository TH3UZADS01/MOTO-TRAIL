import * as T from 'three';
import {clipRoad,ipeApron,junctions,roadQuad,roadSide,streamedTracks,bendStation} from './road-junctions';
import {BRISA_VIADUCT,horizons,tracks,type Track} from './map-layout';
import {pavementLift,roadBed,viaductRoadBed} from './terrain';
import {fitTerrain} from './horizon-roads';

type Point={x:number;z:number};
// Keep edge paint on the outside of a junction, never through an exit.
export function* junctionPaint(scene:T.Scene){
 const cells=new Map<string,{xyz:number[];rgb:number[];indices:number[]}>();
 const white=new T.Color(0xeee9d7),yellow=new T.Color(0xffbd28);
 function paint(t:Track,poly:Point[],color=white){
  const p=poly[0],key=Math.round(p.x/256)+','+Math.round(p.z/256);
  let cell=cells.get(key);
  if(!cell)cells.set(key,cell={xyz:[],rgb:[],indices:[]});
  const {xyz,rgb,indices}=cell;
  const bed=t.id===BRISA_VIADUCT?viaductRoadBed:roadBed;
  const lift=streamedTracks.includes(t)||t===ipeApron||t.id==='main'&&Math.hypot(p.x+310,p.z)<155?pavementLift:.075;
  for(const face of fitTerrain([poly])){
   const start=xyz.length/3;
   for(const v of face){
    xyz.push(v.x,bed(v.x,v.z)+lift+.009,v.z);
    rgb.push(color.r,color.g,color.b);
   }
   for(let i=2;i<face.length;i++)indices.push(start,start+i-1,start+i);
  }
 }
 for(const [t,joins] of junctions){
  if(t.surface!=='asfalto'||t.cobbles)continue;
  yield;
  for(const [i,j] of joins){
   if(j.crosswalk||bendStation(t,i)&&bendStation(t,i+1))continue;
   const half=t.width/2;
   for(const side of [-1,1]){
    const mid=side*(half-.27);
    for(const piece of clipRoad(roadQuad(t,i,mid-.07,mid+.07),j.borders??j.shoulder))paint(t,piece);
   }
   // Continuous guidance through the long split at the village and ramp.
   const p=t.points[i];
   if(t===ipeApron||t.id==='main'&&p.x<horizons.origin.x&&p.x>horizons.origin.x-130&&Math.abs(p.z)<90||
     (t.id==='coast'||t.id==='main')&&p.x>4050&&p.x<4500&&p.z>0&&p.z<450){
    for(const piece of clipRoad(roadQuad(t,i,-.075,.075),j.pavement))paint(t,piece,yellow);
   }
  }
 }
 // Arrows on the three approaches. Local negative lateral is the right lane.
 function arrow(t:Track,i:number,dir:number){
  const p=roadSide(t,i,-dir*t.width*.24);
  const angle=p.angle+(dir<0?Math.PI:0),s=Math.sin(angle),c=Math.cos(angle);
  function at(u:number,v:number){return {x:p.x+c*u+s*v,z:p.z-s*u+c*v}}
  paint(t,[at(-.14,-2),at(-.14,.55),at(.14,.55),at(.14,-2)]);
  paint(t,[at(-.8,.55),at(0,2.15),at(.8,.55)]);
 }
 // Painted gore between the lanes as Capela separates from the ring.
 function gore(distance:number,side:number){
  const x=horizons.origin.x-distance;
  function zAt(pts:T.Vector3[],from:number,dir:number){
   let i=from;
   while(pts[i+dir].x>x)i+=dir;
   const a=pts[i],b=pts[i+dir];
   return a.z+(b.z-a.z)*(x-a.x)/(b.x-a.x);
  }
  const ring=zAt(tracks[0].points,0,1),capela=horizons.roads[3].points;
  const branch=zAt(capela,capela.length-1,-1);
  return {x,z:ring+(branch-ring)*.59+side*(.12+(distance-37)*.052)};
 }
 for(let i=37;i<66;i+=2){
  for(const side of [-1,1]){
   const a=gore(i,side),b=gore(i+2,side);
   paint(ipeApron,[a,b,{...b,z:b.z+.13},{...a,z:a.z+.13}]);
   if(i%4===1)paint(ipeApron,[gore(i,0),gore(i+.37,0),gore(i+1.62,side),gore(i+1.25,side)]);
  }
 }
 // Outline the outside of each terminal curve at the beach.
 const beach=tracks.find(t=>t.id==='brisa-orla')!;
 for(const sign of [-1,1]){
  const p=sign<0?beach.points[0]:beach.points.at(-1)!;
  const at=(i:number,r:number)=>({x:p.x+r*Math.cos(i*Math.PI/20),z:p.z+sign*r*Math.sin(i*Math.PI/20)});
  for(let i=0;i<10;i++)paint(beach,[at(i,3.66),at(i+1,3.66),at(i+1,3.8),at(i,3.8)]);
 }
 arrow(tracks[0],tracks[0].points.length-8,1);
 arrow(horizons.roads[0],11,-1);
 arrow(horizons.roads[3],horizons.roads[3].points.length-22,1);
 for(const [i,d] of [[18,1],[22,-1]])arrow(ipeApron,i,d);
 const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84});
 for(const {xyz,rgb,indices} of cells.values()){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;scene.add(mesh);
 }
}
