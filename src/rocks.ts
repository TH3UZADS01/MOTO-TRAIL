import * as T from 'three';
import packed from './assets/rocks.json';
import {treeTexture} from './tree-lod';
import {wetScenery} from './weather-materials';
import {surfaceTextures} from './surface-textures';

// Preserve the half extent of the unit dodecahedron used by the collision map.
export const rockExtent=.9341723322868347;
const models=new Map(packed.map(model=>{
 const position=new T.Float32BufferAttribute(model.position,3);
 const uv=new T.Float32BufferAttribute(model.uv,2);
 const levels=[model.near,model.mid,model.far].map(indices=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',position);
  g.setAttribute('uv',uv);
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
 });
 return [model.id,levels] as const;
}));

let atlas:T.Texture;
const materials=new Map<boolean,T.MeshStandardMaterial>();
function rockMaterial(moss:boolean){
 let material=materials.get(moss);
 if(!material){
  atlas??=treeTexture('/models/rocks.webp');
  atlas.colorSpace=T.SRGBColorSpace;
  material=new T.MeshStandardMaterial({map:atlas,roughness:1,
   roughnessMap:moss?surfaceTextures('rock').roughnessMap:null});
  wetScenery(material,moss,false);
  materials.set(moss,material);
 }
 return material;
}

export type RockPose={matrix:T.Matrix4;color:number|T.Color};
type Source='shore'|'wild'|'scenery'|'falls'|'event';
export class RockBatch extends T.InstancedMesh{
 private levels:T.BufferGeometry[];
 constructor(id:number,poses:RockPose[],moss:boolean,readonly source:Source){
  const levels=models.get(id)!;
  super(levels[0],rockMaterial(moss),poses.length);
  this.levels=levels;
  this.name='Pedra '+id;
  const tint=new T.Color(),matrix=new T.Matrix4();
  const size=source==='falls'?.5:source==='event'?.5*rockExtent:rockExtent;
  const scale=new T.Vector3(size,size,size);
  poses.forEach((p,i)=>{
   this.setMatrixAt(i,matrix.copy(p.matrix).scale(scale));
   // The pack already includes shaded albedo. Use the regional colours as a light tint.
   this.setColorAt(i,tint.set(p.color).lerp(white,.58));
  });
  this.castShadow=this.receiveShadow=true;
  this.computeBoundingBox();
  this.boundingSphere=this.boundingBox!.getBoundingSphere(new T.Sphere());
 }
 selectLevel(distance:number){
  this.geometry=this.levels[distance<45?0:distance<145?1:2];
  this.castShadow=distance<145;
 }
}
const white=new T.Color(0xffffff);

// Match silhouettes to existing proportions without consuming terrain RNG draws.
export function addRocks(group:T.Object3D,poses:RockPose[],moss:boolean,source:Source='scenery'){
 const groups=new Map<string,{id:number;list:RockPose[]}>();
 const scale=new T.Vector3();
 for(const pose of poses){
  const {matrix}=pose;
  scale.setFromMatrixScale(matrix);
  const x=matrix.elements[12],z=matrix.elements[14],width=Math.max(scale.x,scale.z);
  const id=Math.max(width,scale.y)<.65?7:scale.y>width*1.1?5:width>2.5?4:
   (Math.floor(x*7)+Math.floor(z*13))%2===0?1:2;
  const key=id+':'+Math.floor(x/64)+','+Math.floor(z/64);
  const batch=groups.get(key)??{id,list:[]};
  batch.list.push(pose);
  groups.set(key,batch);
 }
 for(const {id,list} of groups.values())group.add(new RockBatch(id,list,moss,source));
}

export function stageRocks(stage:T.Group){
 const batches=[false,true].map(moss=>new RockBatch(1,[{matrix:new T.Matrix4(),color:0xffffff}],moss,'wild'));
 stage.add(...batches);
 return ()=>{for(const batch of batches)batch.dispose()};
}
