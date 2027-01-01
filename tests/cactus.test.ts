import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3} from 'three';
import {vegetationFactory} from '../src/vegetation';
import {TreeBatch} from '../src/tree-lod';

test('cacti retain variants, trunk collisions and complete coverage across streamed LODs',()=>{
 const build=vegetationFactory();
 const samples=Array.from({length:48},(_,i)=>({
  kind:'cactus' as const,x:3500+i*3,y:12,z:-2200+i,s:1+i/50,tint:i/48,r:.2,rotation:i
 }));
 function inspect(list:typeof samples){
  const {group,hits}=build(list);
  assert.deepEqual(hits,list.map(p=>({x:p.x,z:p.z,r:.45*p.s})));
  const variants=new Map<number,string>();
  const matrix=new Matrix4(),v=new Vector3();
  const expected:Record<string,number[]>={'Cacto 2':[352,116,4],'Cacto 5':[808,268,4],'Cacto 9':[578,192,4]};
  for(const batch of group.children){
   if(!(batch instanceof TreeBatch))continue;
   assert.equal(batch.instanceMatrix.count,batch.count);
   for(let i=0;i<batch.count;i++){
    batch.getMatrixAt(i,matrix);
    variants.set(matrix.elements[12],batch.name);
    for(const [level,distance] of [0,45,145].entries()){
     batch.selectLevel(distance);
     assert.equal(batch.geometry.index!.count/3,expected[batch.name][level]);
     assert.equal(batch.castShadow,level!==2);
     const pos=batch.geometry.attributes.position;
     for(let j=0;j<pos.count;j++){
      v.fromBufferAttribute(pos,j).applyMatrix4(matrix);
      assert.ok(batch.boundingBox!.distanceToPoint(v)<.0001);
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
