import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {IpeBatch} from '../src/ipe';

test('ipês retain their placement, colours and bounds through all three levels',()=>{
 const trees=[0xffc312,0xf15a9f,0xfff7e8].map((color,i)=>({x:i*12,y:i,z:-4,scale:1.2,angle:i,color}));
 const batch=new IpeBatch(trees);
 const bounds=batch.boundingBox!.clone(),matrix=new T.Matrix4(),color=new T.Color();
 for(const [distance,triangles] of [[0,904],[50,218],[160,4],[20,904]]){
  batch.selectLevel(distance);
  assert.equal(batch.geometry.index!.count/3,triangles);
  assert.equal(batch.castShadow,distance<145);
  for(const [i,p] of trees.entries()){
   batch.getMatrixAt(i,matrix);
   batch.getColorAt(i,color);
   assert.equal(color.getHex(),p.color);
   assert.deepEqual(matrix.elements.slice(12,15),[p.x,p.y,p.z]);
   const attr=batch.geometry.getAttribute('position');
   for(let j=0;j<attr.count;j++){
    const point=new T.Vector3().fromBufferAttribute(attr,j).applyMatrix4(matrix);
    assert.ok(bounds.distanceToPoint(point)<.0001);
   }
  }
 }
});
