import models from './assets/shrubs.json';
import {addVariants,TreeBatch,texturedTree,type TreePose} from './tree-lod';
import type {Object3D} from 'three';

const variants=models.map(tree=>{
 const model=texturedTree(tree,'/models/shrub-'+tree.variant+'.webp',[[520,8],[520,264]],240,true);
 return class extends TreeBatch{
  constructor(plants:TreePose[]){
   super(plants,model.levels,model.material());
   this.name='Arbusto '+tree.variant;
  }
 };
});

export function shrubPose(x:number,y:number,z:number,width:number,height:number,angle:number):TreePose{
 const scale=width/9.1;
 // Bury the sparse underside, keeping the dense foliage at ground level.
 return {x,y:y-height*.22,z,scale,stretch:height/(7.6*scale),angle,color:0xffffff};
}

export function addShrubs(group:Object3D,plants:TreePose[]){
 addVariants(group,plants,variants);
}
