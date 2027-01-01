import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from 'three';
import {vegetationFactory} from '../src/vegetation';
import {TreeBatch} from '../src/tree-lod';

test('shrub variants stay decorative and retain their placement and bounds across LODs',()=>{
 const samples=Array.from({length:30},(_,i)=>({
  kind:'shrub' as const,x:100+i*3,y:1,z:-3800+i,s:1+i/40,tint:i/30,r:.4,rotation:i
 }));
 const make=vegetationFactory();
 function inspect(list:typeof samples){
  const {details,hits}=make(list);
  assert.deepEqual(hits,[]);
  const variants=new Map<number,string>();
  const m=new Matrix4(),point=new Vector3();
  for(const batch of details.children){
   assert.ok(batch instanceof TreeBatch);
   for(let i=0;i<batch.count;i++){
    batch.getMatrixAt(i,m);
    variants.set(m.elements[12],batch.name);
    for(const [distance,triangles] of [[0,batch.name==='Arbusto 3'?624:576],[45,164],[145,4]]){
     batch.selectLevel(distance);
     assert.equal(batch.geometry.index!.count/3,triangles);
     assert.equal(batch.castShadow,distance<145);
     const attr=batch.geometry.attributes.position;
     for(let j=0;j<attr.count;j++){
      point.fromBufferAttribute(attr,j).applyMatrix4(m);
      assert.ok(batch.boundingBox!.distanceToPoint(point)<.0001);
     }
    }
   }
  }
  assert.equal(variants.size,list.length);
  assert.equal(new Set(variants.values()).size,3);
  return variants;
 }
 assert.deepEqual(inspect(samples),inspect(samples.slice().reverse()));
});
