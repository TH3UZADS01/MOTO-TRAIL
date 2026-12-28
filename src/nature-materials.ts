import * as T from 'three';
import {usePackedARM,surfaceTextures} from './surface-textures';
import {wetScenery} from './weather-materials';

export type NatureKind='bark'|'rings'|'leaves'|'rock'|'moss';
const materials=new Map<string,T.MeshStandardMaterial>();

// Instance colours retain the original biome tints. Cache by tint for the
// handful of standalone objects that do not use instance colours.
export function natureMaterial(kind:NatureKind,color=0xffffff){
 const key=kind+':'+color;
 let material=materials.get(key);
 if(!material){
  const maps=surfaceTextures(kind==='moss'?'rock':kind);
  material=new T.MeshStandardMaterial({...maps,color,flatShading:true,roughness:1,metalness:0});
  material.name='nature-'+kind;
  usePackedARM(material);
  wetScenery(material,kind==='moss',kind==='leaves');
  materials.set(key,material);
 }
 return material;
}
