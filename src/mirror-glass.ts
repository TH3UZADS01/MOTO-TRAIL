import * as T from 'three';
import type {VehicleId} from './vehicles';

// Half-open triangle index spans in the original exports. Several models
// pack the glass, shell and stem in the same material.
const glass:Partial<Record<VehicleId,[string,...number[]]>>={
 pop:['Steering_MirrorGlass'],
 cub:['Steering_Atlas',2049,2061,2157,2160,2271,2277,2301,2304],
 urban:['FactoryMirror'],
 caloi:['FactoryMirror',3069,3216],
 biz:['Steering_MirrorGlass'],
 twister:['Steering_espelho.002'],
 xj6:['Steering_MirrorGlass'],
 harley:['Steering_Mirror'],
 gsx750:['Body_Matte__FFCCCCCC__spec'],
 r15:['R15 mirror glass'],
 africaTwin:['Steering_wheeltexture'],
 r1200gs:['Steering_object_17'],
 xt660r:['FactoryMirror',4653,4821,13980,14148],
 tiger800:['FactoryMirror',1272,1359,2445,2532]
};

export function glassSelector(id:VehicleId,mesh:T.Mesh){
 const spec=glass[id];
 if(!spec||mesh.name!==spec[0])return;
 const [, ...ranges]=spec;
 const {index,attributes:{position}}=mesh.geometry;
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
 return (i:number)=>{
  if(id==='pop'||id==='urban'){
   a.fromBufferAttribute(position,index!.getX(i));
   b.fromBufferAttribute(position,index!.getX(i+1));
   c.fromBufferAttribute(position,index!.getX(i+2));
   T.Triangle.getNormal(a,b,c,n);
   // The Pop lens is convex. The ML has two flat panes wound oppositely.
   return id==='pop'?n.z<-.5:Math.abs(n.x)<.015&&Math.abs(n.y/n.z-.131)<.015;
  }
  for(let k=0;k<ranges.length;k+=2)if(i>=ranges[k]&&i<ranges[k+1])return true;
  return !ranges.length;
 };
}

// Keep the exact vertices, including curved glass and mirrored mounts.
// Project in the neutral steering frame, before steering and rider lean.
export function buildMirrorGlass(id:VehicleId,parent:T.Group,pair?:T.Group){
 const sides:number[][]=[[],[]];
 const v=new T.Vector3();
 function collect(mesh:T.Object3D){
  if(!(mesh instanceof T.Mesh))return;
  const offsets:number[]|undefined=mesh.userData.glassOffsets;
  const select=offsets?undefined:glassSelector(id,mesh);
  if(!offsets&&!select)return;
  const transform=new T.Matrix4();
  for(let o:T.Object3D|null=mesh;o&&o!==parent;o=o.parent){
   if(o.matrixAutoUpdate)o.updateMatrix();
   transform.premultiply(o.matrix);
  }
  const {index,attributes:{position}}=mesh.geometry;
  const vertex=(i:number)=>v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(transform);
  function triangle(i:number){
   const points=sides[Number(vertex(i).x>0)];
   points.push(v.x,v.y,v.z);
   vertex(i+1);points.push(v.x,v.y,v.z);
   vertex(i+2);points.push(v.x,v.y,v.z);
  }
  if(offsets)offsets.forEach(triangle);
  else for(let i=0;i<(index?.count??position.count);i+=3)if(select!(i))triangle(i);
 }
 if(pair)pair.traverse(collect);
 else for(const child of parent.children){
  if(child.name==='FactoryMirror')child.traverse(collect);
  else collect(child);
 }
 const group=new T.Group();
 group.name='Mirror reflections';
 for(const [side,points] of sides.entries()){
  if(!points.length)continue;
  const geometry=new T.BufferGeometry();
  const pos=new T.Float32BufferAttribute(points,3);
  geometry.setAttribute('position',pos);
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox!,center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  // Rear camera sees +X on its right, the rider sees +X on the left.
  // Overlap the centre of the road while keeping a distinct view per side.
  const scale=.84/Math.max(size.x,size.y);
  const uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){
   uv[i*2]=(side ? .635 : .365)+(pos.getX(i)-center.x)*scale*.5;
   uv[i*2+1]=.5+(pos.getY(i)-center.y)*scale;
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const lens=new T.Mesh(geometry,material);
  // The Twister's upper trim crosses the pane by about 3 mm.
  // Seat only the reflection just above it, leaving the exported mesh intact.
  if(id==='twister')lens.position.z=-.0038;
  lens.name=side?'Left reflection':'Right reflection';
  lens.layers.mask=parent.layers.mask;
  group.add(lens);
 }
 return group;
}
