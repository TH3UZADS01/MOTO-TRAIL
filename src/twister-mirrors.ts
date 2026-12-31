import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Only the broken stems and housings share this buffer with the controls.
// Compact once, before workshop equipment takes its snapshot.
export function removeTwisterMirrors(steering:T.Group){
 const trim=steering.getObjectByName('Steering_plastico_fosco.002') as T.Mesh;
 const idx=trim.geometry.index!.array;
 const keep=new Uint32Array(idx.length);
 let count=0;
 for(const [start,end] of [[0,51399],[51468,51471],[51618,51630],[51663,51666],[51837,51849],[51852,idx.length]]){
  keep.set(idx.subarray(start,end),count);
  count+=end-start;
 }
 trim.geometry.setIndex(new T.BufferAttribute(keep.subarray(0,count),1));
 steering.getObjectByName('Steering_espelho.002')!.visible=false;
}

// Clockwise from the inboard corner. The glass, rubber seal and moulded
// housing all use the same rounded outline. Dimensions below are mm.
function outline(){
 const path=new T.Shape();
 path.moveTo(-75,-7);
 path.quadraticCurveTo(-76,1,-62,15);
 path.quadraticCurveTo(-49,29,-34,31);
 path.lineTo(49,46);
 path.quadraticCurveTo(65,49,75,37);
 path.quadraticCurveTo(85,25,81,12);
 path.lineTo(71,-17);
 path.quadraticCurveTo(68,-25,59,-29);
 path.lineTo(24,-43);
 path.quadraticCurveTo(16,-46,5,-44);
 path.lineTo(-46,-36);
 path.quadraticCurveTo(-58,-34,-65,-24);
 path.quadraticCurveTo(-74,-14,-75,-7);
 return path;
}

type Ring=[width:number,height:number,depth:number];
function mould(points:T.Vector2[],rings:Ring[]){
 const positions:number[]=[],faces:number[]=[];
 const count=points.length;
 for(const [row,[w,h,z]] of rings.entries()){
  for(const [i,p] of points.entries()){
   positions.push(p.x*w,p.y*h,z);
   if(!row)continue;
   const a=(row-1)*count+i,b=(row-1)*count+(i+1)%count;
   faces.push(a,a+count,b,b,a+count,b+count);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setIndex(faces);g.computeVertexNormals();
 return g;
}

export function twisterMirrors(parent:T.Group,anchors:T.Vector3[]){
 const shape=outline(),points=shape.getPoints(5);
 points.pop(); // repeated endpoint
 const plastic=new T.MeshStandardMaterial({color:0x24262b,roughness:.48,metalness:.12});
 const rubber=new T.MeshStandardMaterial({color:0x101115,roughness:.79});
 const metal=new T.MeshStandardMaterial({color:0x393b40,metalness:.58,roughness:.33});
 const glass=new T.MeshStandardMaterial({color:0xacc7d4,metalness:.28,roughness:.13,side:T.DoubleSide});
 const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
 const center=v(166,161,-101),rotation=new T.Euler(.32,.34,.045);
 const atHead=(g:T.BufferGeometry)=>g.applyQuaternion(new T.Quaternion().setFromEuler(rotation))
  .translate(center.x,center.y,center.z);
 const shell=atHead(mould(points,[
  [.89,.826,0],[.916,.86,-2.6],[.943,.9,-3.1],[.979,.963,-1.3],
  [1,1,3],[1,1,8],[.99,.985,10],[.991,.985,12],
  [.974,.963,16],[.9,.88,23],[.71,.68,30],[.42,.39,34],[0,0,36]
 ]));
 const seal=atHead(mould(points,[[.863,.79,2],[.873,.801,-.3],[.89,.826,-.6],[.906,.855,1]]));
 const lens=atHead(new T.ShapeGeometry(shape,5).scale(.874,.804,1).translate(0,0,1.4));
 const pivot=v(-46,-19,22).applyEuler(rotation).add(center);
 const bend=v(13,60,-5),end=pivot.clone().add(v(-18,-14,10));
 const path=new T.CurvePath<T.Vector3>();
 path.add(new T.LineCurve3(v(0,20,0),v(0,39,-1)));
 path.add(new T.QuadraticBezierCurve3(v(0,39,-1),v(0,51,-2),bend));
 path.add(new T.LineCurve3(bend,end));
 const arm=new T.TubeGeometry(path,24,5.3,12,false);
 function collar(top:number,base:number,height:number,y:number,sides=18){
  return new T.CylinderGeometry(top,base,height,sides).translate(0,y,0);
 }
 const joint=new T.CylinderGeometry(13,7,end.distanceTo(pivot),16)
  .applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),pivot.clone().sub(end).normalize()))
  .translate(...end.clone().lerp(pivot,.5).toArray());
 function batch(...parts:T.BufferGeometry[]){
  for(const g of parts)g.deleteAttribute('uv');
  return mergeGeometries(parts).scale(.001,.001,.001);
 }
 const pieces:[string,T.BufferGeometry,T.Material][]=[
  ['Twister housing',batch(shell,new T.SphereGeometry(14,16,10).translate(...pivot.toArray())),plastic],
  ['Twister seal',batch(seal,collar(13,15,10,1),collar(9,12,15,21),collar(8,9,3,30),joint),rubber],
  ['Twister stem',batch(arm,collar(12,12,9,10,6),collar(9,9,2,15)),metal],
  ['Twister glass',lens.scale(.001,.001,.001),glass]
 ];
 for(const [i,anchor] of anchors.entries()){
  const mount=new T.Group();
  mount.name='FactoryMirror';mount.position.copy(anchor);mount.scale.x=i?1:-1;
  for(const [name,geometry,material] of pieces){
   const mesh=new T.Mesh(geometry,material);mesh.name=name;
   mesh.castShadow=material!==glass;mesh.receiveShadow=true;
   mount.add(mesh);
  }
  parent.add(mount);
 }
}
