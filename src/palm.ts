import tree from './assets/palm.json';
import {texturedTree,TreeBatch,type TreePose} from './tree-lod';

const model=texturedTree(tree,'/models/palm.png',[[520,8],[520,264]],240);

export class PalmBatch extends TreeBatch{
 constructor(trees:TreePose[]){
  super(trees,model.levels,model.material());
  this.name='Coqueiros';
 }
}
