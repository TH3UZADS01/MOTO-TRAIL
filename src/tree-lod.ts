import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';

export function treeTexture(path:string){
 const map=typeof document==='undefined'||!document.createElementNS?new T.Texture():new T.TextureLoader().load(path);
 map.flipY=false;
 return map;
}

export function geometry(position:number[],uv:number[],indices:number[]){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);
 g.computeVertexNormals();
 return g;
}
// Projected views share a 768 x 512 atlas with the original model.
export function texturedTree(tree:{position:number[];uv:number[];near:number[];mid:number[]},
 path:string,tiles:[number,number][],size:number,fillMiddle=false){
 const uv=tiles.flatMap(([x,y])=>{
  const left=x/768,right=(x+size)/768,top=y/512,bottom=(y+size)/512;
  return [left,bottom,right,bottom,right,top,left,top];
 });
 const far=geometry([
  -5,-.5,0, 5,-.5,0, 5,9.5,0, -5,9.5,0,
  0,-.5,-5, 0,-.5,5, 0,9.5,5, 0,9.5,-5
 ],uv,[0,1,2,0,2,3,4,5,6,4,6,7]);
 // Sparse shrub leaves need a filled silhouette behind them at medium distance.
 const mid=geometry(tree.position,tree.uv,tree.mid);
 const levels=[geometry(tree.position,tree.uv,tree.near),fillMiddle?mergeGeometries([mid,far]):mid,far];
 let shared:T.MeshLambertMaterial;
 function material(){
  if(shared)return shared;
  const map=treeTexture(path);
  map.colorSpace=T.SRGBColorSpace;
  shared=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.32});
  return shared;
 }
 return {levels,material};
}

export type TreePose={x:number;y:number;z:number;scale:number;color:number;angle:number;stretch?:number};
export class TreeBatch extends T.InstancedMesh{
 constructor(trees:TreePose[],private levels:T.BufferGeometry[],material:T.Material){
  const [near,,far]=levels;
  super(near,material,trees.length);
  const pose=new T.Object3D(),tint=new T.Color();
  trees.forEach((p,i)=>{
   pose.position.set(p.x,p.y,p.z);
   pose.rotation.y=p.angle;
   pose.scale.set(p.scale,p.scale*(p.stretch??1),p.scale);
   pose.updateMatrix();
   this.setMatrixAt(i,pose.matrix);
   this.setColorAt(i,tint.setHex(p.color));
  });
  // Frozen cells must enclose all levels, including the distant cards.
  this.geometry=far;
  this.computeBoundingBox();
  this.boundingSphere=this.boundingBox!.getBoundingSphere(new T.Sphere());
  this.geometry=near;
  this.receiveShadow=this.castShadow=true;
 }
 selectLevel(distance:number){
  const [near,mid,far]=this.levels;
  this.geometry=distance<45?near:distance<145?mid:far;
  this.castShadow=this.geometry!==far;
 }
}


// Bound each LOD decision to a small grove inside the 256 m terrain cell.
export function addGroves(group:T.Object3D,trees:TreePose[],Batch:new(trees:TreePose[])=>TreeBatch){
 if(!trees.length)return;
 const groves=new Map<string,TreePose[]>();
 for(const tree of trees){
  const key=Math.floor(tree.x/48)+','+Math.floor(tree.z/48);
  const grove=groves.get(key)??[];
  grove.push(tree);
  groves.set(key,grove);
 }
 for(const grove of groves.values())group.add(new Batch(grove));
}

export function addVariants(group:T.Object3D,plants:TreePose[],variants:(new(trees:TreePose[])=>TreeBatch)[]){
 if(!plants.length)return;
 const lists=variants.map(()=>[] as TreePose[]);
 for(const plant of plants){
  // Position-based selection leaves the terrain generator's random sequence intact.
  const seed=Math.imul(Math.floor(plant.x*10),73856093)^Math.imul(Math.floor(plant.z*10),19349663);
  const index=(seed>>>0)%variants.length;
  lists[index].push(plant);
 }
 variants.forEach((Batch,i)=>addGroves(group,lists[i],Batch));
}
