import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {RockBatch,addRocks,rockExtent} from '../src/rocks';

test('rock batches share texture, preserve transforms and stay inside frozen bounds at every LOD',()=>{
 const group=new T.Group();
 const poses=[[1,1,1],[1,1,1],[4,2,3],[2,5,3],[.25,.1,.4]].map(([x,y,z],i)=>({
  matrix:new T.Matrix4().makeRotationY(i).scale(new T.Vector3(x,y,z)).setPosition(i,1,0),color:0x928876
 }));
 addRocks(group,poses,true);
 addRocks(group,poses,false);
 const batches=group.children.filter(o=>o instanceof RockBatch);
 assert.equal(batches.length,10);
 const matrix=new T.Matrix4(),point=new T.Vector3();
 const levels:Record<string,number[]>={'Pedra 1':[212,70,12],'Pedra 2':[206,68,16],'Pedra 4':[600,200,26],'Pedra 5':[316,104,22],'Pedra 7':[54,38,12]};
 assert.equal(new Set(batches.map(b=>b.name)).size,5);
 for(const batch of batches){
  assert.equal((batch.material as T.MeshStandardMaterial).map,(batches[0].material as T.MeshStandardMaterial).map);
  batch.getMatrixAt(0,matrix);
  const pose=poses[matrix.elements[12]];
  const expected=pose.matrix.clone().scale(new T.Vector3().setScalar(rockExtent));
  assert.ok(matrix.elements.every((x,i)=>Math.abs(x-expected.elements[i])<1e-6));
  for(const [i,distance] of [0,45,145,10].entries()){
   batch.selectLevel(distance);
   assert.equal(batch.geometry.index!.count/3,levels[batch.name][i%3]);
   assert.equal(batch.castShadow,distance<145);
   const pos=batch.geometry.attributes.position;
   for(let j=0;j<pos.count;j++){
    point.fromBufferAttribute(pos,j).applyMatrix4(matrix);
    assert.ok(batch.boundingBox!.distanceToPoint(point)<.0001);
   }
  }
 }
});
