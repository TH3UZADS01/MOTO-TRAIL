import tree from './assets/broadleaf.json';
import {texturedTree,TreeBatch,type TreePose} from './tree-lod';

const model=texturedTree(tree,'/models/broadleaf.png',[[266,266],[522,266]],236);

export class BroadleafBatch extends TreeBatch{
 constructor(trees:TreePose[]){
  super(trees,model.levels,model.material());
  this.name='Árvores verdes';
 }
}
