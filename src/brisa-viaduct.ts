import * as T from 'three';
import {height,nearest,ribbon,road,roadBed,viaductRoadBed} from './terrain';
import type {Obstacle} from './obstacle';
import type {Track} from './map-layout';

// Use the same road section for the underside, parapets and collision edges.
export function buildBrisaViaduct(track:Track,coast:Track,fixed:Obstacle[]){
 const group=new T.Group();
 group.name='Viaduto da Brisa';
 const concrete=new T.MeshStandardMaterial({color:0xa09d8a,roughness:.92,side:T.DoubleSide});
 const parapet=new T.MeshStandardMaterial({color:0xd2cbbb,roughness:.92,side:T.DoubleSide});
 function strip(left:number,right:number,bottom:number,top:number,start:number,end:number,material:T.Material){
  const positions:number[]=[],indices:number[]=[],centres:T.Vector3[]=[];
  for(let i=start;i<=end;i++){
   const p=track.points[i],a=track.points[Math.max(0,i-1)],b=track.points[Math.min(track.points.length-1,i+1)];
   const len=Math.hypot(b.x-a.x,b.z-a.z),rx=(b.z-a.z)/len,rz=-(b.x-a.x)/len;
   const middle=(left+right)/2,x=p.x+rx*middle,z=p.z+rz*middle;
   centres.push(new T.Vector3(x,viaductRoadBed(x,z),z));
   for(const [side,level] of [[left,bottom],[right,bottom],[right,top],[left,top]]){
    const x=p.x+rx*side,z=p.z+rz*side;
    positions.push(x,viaductRoadBed(x,z)+level,z);
   }
   if(i===start)continue;
   const row=(i-start-1)*4;
   for(let j=0;j<4;j++){
    const a=row+j,b=row+(j+1)%4;
    indices.push(a,b,a+4,b,b+4,a+4);
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return centres;
 }
 const half=track.width/2,last=track.points.length-1;
 const elevated=(p:T.Vector3)=>p.y-roadBed(p.x,p.z)>=.85;
 const deckStart=track.points.findIndex(elevated);
 const deckEnd=last-track.points.slice().reverse().findIndex(elevated);
 strip(-half-.18,half+.18,-.85,.048,deckStart,deckEnd,concrete);
 const markers:T.Matrix4[]=[];
 for(const side of [-1,1]){
  const centre=side*(half-.1);
  const rail=strip(centre-.13,centre+.13,.04,.84,deckStart,deckEnd,parapet);
  const edge=rail.map((p,i)=>{
   const axis=track.points[i+deckStart];
   return p.clone().lerp(axis,.07);
  });
  group.add(ribbon(edge,.1,0xf4e6c9,.11,viaductRoadBed));
  for(let i=1;i<rail.length;i++){
   const a=rail[i-1],b=rail[i],length=Math.hypot(b.x-a.x,b.z-a.z);
   if(i%3===0)markers.push(new T.Matrix4().makeTranslation(b.x,b.y+.87,b.z));
   fixed.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,r:length/2+.2,
    halfX:.13,halfZ:length/2+.035,angle:Math.atan2(b.x-a.x,b.z-a.z),
    floor:Math.min(a.y,b.y)-.06,roof:Math.max(a.y,b.y)+.84});
  }
 }
 const reflectors=new T.InstancedMesh(new T.BoxGeometry(.16,.08,.16),
  new T.MeshStandardMaterial({color:0xe2ac4b,emissive:0x9b6d26,emissiveIntensity:.65}),markers.length);
 markers.forEach((matrix,i)=>reflectors.setMatrixAt(i,matrix));
 reflectors.computeBoundingSphere();
 reflectors.userData.noShadow=true;
 group.add(reflectors);
 // Keep the span above the highway clear of pillars and their colliders.
 for(let i=deckStart;i<=deckEnd;i+=6){
  const p=track.points[i],floor=height(p.x,p.z),cap=p.y-.78;
  if(cap-floor<.55||nearest(p.x,p.z,road).distance<8||nearest(p.x,p.z,coast.points).distance<8)continue;
  const pier=new T.Mesh(new T.BoxGeometry(1.8,cap-floor,1.8),concrete);
  pier.position.set(p.x,(floor+cap)/2,p.z);
  pier.castShadow=pier.receiveShadow=true;
  group.add(pier);
  fixed.push({x:p.x,z:p.z,r:1.3,halfX:.9,halfZ:.9,floor,roof:cap});
 }
 return group;
}
