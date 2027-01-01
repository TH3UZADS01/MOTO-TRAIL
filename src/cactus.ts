import models from './assets/cactus.json';
import {addVariants,TreeBatch,texturedTree,type TreePose} from './tree-lod';
import type {Object3D} from 'three';

// Each variant reuses its geometry and material across streamed cells.
const variants=models.map(tree=>{
 const model=texturedTree(tree,'/models/cactus-'+tree.variant+'.png',[[520,8],[520,264]],240);
 return class extends TreeBatch{
  constructor(plants:TreePose[]){
   super(plants,model.levels,model.material());
   this.name='Cacto '+tree.variant;
  }
 };
});

export function addCacti(group:Object3D,plants:TreePose[]){
 addVariants(group,plants,variants);
}
