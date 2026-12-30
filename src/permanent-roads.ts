import * as T from 'three';
import {distances,finishAsphalt,stripeStyle} from './asphalt';
import {DirtStrip} from './dirt-strip';
import {surfaceMaterial,worldUV} from './graphics';
import {fitTerrain} from './horizon-roads';
import {BRISA_VIADUCT,type Track} from './map-layout';
import {ipeApron,clipRoad,junctions,roadQuad,roadSide} from './road-junctions';
import {pavementLift,roadBed,viaductRoadBed} from './terrain';

// Use the whole survey for tangents, even at the 100-segment mesh boundaries.
export function* permanentSection(scene:T.Object3D,t:Track,start:number,soil:T.MeshStandardMaterial){
 const end=Math.min(start+100,t.points.length-1),joins=junctions.get(t)!;
 const half=t.width/2,cols=Math.ceil(t.width/.5),s=distances(t);
 const bed=t.id===BRISA_VIADUCT?viaductRoadBed:roadBed;
 const dirt=t.surface==='terra'?new DirtStrip(end-start):null;
 const xyz:number[]=[],lanes:number[]=[],indices:number[]=[];
 function row(i:number){
  const a=roadSide(t,i,-half),b=roadSide(t,i,half);
  for(let j=0;j<=cols;j++){
   const u=j/cols,x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;
   const height=t.id==='main'?T.MathUtils.lerp(pavementLift,.075,T.MathUtils.smoothstep(Math.min(i,t.points.length-1-i),40,48)):.075;
   xyz.push(x,bed(x,z)+height,z);
   lanes.push((u-.5)*t.width,s[i],half,stripeStyle(t,i));
  }
 }
 function patch(poly:{x:number;z:number}[],lift:number){
  for(const pts of fitTerrain([poly])){
   const base=xyz.length/3;
   for(const p of pts){
    xyz.push(p.x,bed(p.x,p.z)+lift,p.z);
    lanes.push(0,0,half,5);
   }
   for(let k=2;k<pts.length;k++)indices.push(base,base+k-1,base+k);
  }
 }
 let last=-1;
 for(let i=start;i<end;i++){
  const join=joins.get(i);
  if(join){
   const lift=t===ipeApron||t.id==='main'&&(i<40||i>=t.points.length-40)?pavementLift:.075;
   for(const poly of clipRoad(roadQuad(t,i,-half,half),join.pavement))patch(poly,lift);
   // The two outside corners of the beachfront turn are quarter circles.
   if(t.id==='brisa-orla'&&(i===0||i===t.points.length-2)){
    const p=t.points[i===0?0:i+1],dir=i===0?-1:1;
    const arc=Array.from({length:11},(_,k)=>({x:p.x+4*Math.cos(k*Math.PI/20),z:p.z+dir*4*Math.sin(k*Math.PI/20)}));
    if(dir>0)arc.reverse();
    patch([p,...arc],lift);
   }
  }else if(dirt)dirt.append(t,i,.065);
  else{
   if(last!==i)row(i);
   const base=xyz.length/3-cols-1;
   row(i+1);last=i+1;
   for(let j=0;j<cols;j++){
    const a=base+j,b=a+cols+1;
    indices.push(a,b,a+1,a+1,b,b+1);
   }
  }
  if((dirt||join)&&i%8===7)yield;
 }
 dirt?.addTo(scene,soil);
 if(!indices.length)return;
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 g.setIndex(indices);g.computeVertexNormals();worldUV(g,dirt?2.5:4);
 const mat=surfaceMaterial(dirt?'dirt':'asphalt',dirt?0xc18b60:0x555d59);
 if(!dirt){
  g.setAttribute('paving',new T.Float32BufferAttribute(lanes,4));
  finishAsphalt(mat);
 }
 const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;scene.add(mesh);
}
