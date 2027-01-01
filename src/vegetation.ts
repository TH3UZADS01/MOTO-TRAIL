import {addShrubs,shrubPose} from './shrubs';
import {addCacti} from './cactus';
import {PalmBatch} from './palm';
import {BroadleafBatch} from './broadleaf';
import {addGroves,type TreePose} from './tree-lod';
import {natureMaterial} from './nature-materials';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {plantAt,type Plant} from './biomes';
// Shared low-poly meshes; each chunk only owns instance buffers, never these geometries.
export function vegetationFactory(){
 const joined=(parts:T.BufferGeometry[])=>{const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g};
 const grass=joined(Array.from({length:3},(_,i)=>new T.ConeGeometry(.35,.9,3).translate((i-1)*.3,.45,0).rotateY(i*1.3)));
 const foliage=natureMaterial('leaves'),dummy=new T.Object3D();
 return function makeVegetation(samples:{x:number;y:number;z:number;s:number;r:number;rotation:number;tint:number;kind?:Plant}[]){
  const group=new T.Group(),details=new T.Group(),hits:{x:number;z:number;r:number}[]=[];group.add(details);
  const broadleaves:TreePose[]=[],palms:TreePose[]=[],cacti:TreePose[]=[],shrubs:TreePose[]=[];
  const blades:typeof samples=[];
  for(const p of samples){
   const kind=p.kind??plantAt(p.x,p.z,p.r);
   if(!kind)continue;
   if(kind==='grass'){
    blades.push(p);
    continue;
   }
   if(kind==='shrub'){
    shrubs.push(shrubPose(p.x,p.y,p.z,3*p.s,1.5*p.s*(.85+.3*p.tint),p.rotation));
    continue;
   }
   if(kind==='cactus'){
    cacti.push({x:p.x,y:p.y,z:p.z,scale:.4*p.s,angle:p.rotation,stretch:.85+p.tint*.3,color:0xffffff});
    hits.push({x:p.x,z:p.z,r:.45*p.s});
    continue;
   }
   if(kind==='broadleaf'||kind==='palm'){
    const tint=new T.Color().setRGB(.72+.28*p.tint,.79+.21*p.tint,.69+.26*p.tint);
    (kind==='palm'?palms:broadleaves).push({x:p.x,y:p.y,z:p.z,scale:p.s,angle:p.rotation,stretch:.85+p.tint*.3,color:tint.getHex()});
    hits.push({x:p.x,z:p.z,r:.45*p.s});
    continue;
   }
  }
  if(blades.length){
   const mesh=new T.InstancedMesh(grass,foliage,blades.length),color=new T.Color();
   for(const [i,p] of blades.entries()){
    dummy.position.set(p.x,p.y,p.z);
    dummy.rotation.set(0,p.rotation,0);
    dummy.scale.set(p.s,p.s*(.85+p.tint*.3),p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
    mesh.setColorAt(i,color.setHSL(.29+p.tint*.075,.62,.16+p.tint*.12));
   }
   mesh.castShadow=mesh.receiveShadow=true;
   mesh.computeBoundingBox();
   mesh.computeBoundingSphere();
   details.add(mesh);
  }
  addShrubs(details,shrubs);
  addCacti(group,cacti);
  addGroves(group,palms,PalmBatch);
  addGroves(group,broadleaves,BroadleafBatch);
  return {group,details,hits};
 };
}

