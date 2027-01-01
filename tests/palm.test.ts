import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Scene,Vector3} from 'three';
import {coastalCity} from '../src/coastal-city';
import {PalmBatch} from '../src/palm';
import type {Obstacle} from '../src/obstacle';

test('seafront palms retain their trunk obstacles and fit frozen bounds at every LOD',()=>{
 const scene=new Scene(),hits:Obstacle[]=[];
 coastalCity(scene,hits,[],()=>{});
 const palms=scene.children.filter(o=>o instanceof PalmBatch);
 assert.ok(palms.length>1);
 const matrix=new Matrix4(),point=new Vector3();
 const obstacles=hits.filter(h=>h.halfX===.21&&h.halfZ===.21);
 assert.equal(palms.reduce((n,b)=>n+b.count,0),obstacles.length);
 for(const batch of palms){
  assert.equal(batch.material,palms[0].material);
  for(let i=0;i<batch.count;i++){
   batch.getMatrixAt(i,matrix);
   const [x,,z]=matrix.elements.slice(12,15);
   assert.ok(obstacles.some(h=>h.x===x&&h.z===z));
   for(const distance of [0,60,200]){
    batch.selectLevel(distance);
    const attr=batch.geometry.attributes.position;
    for(let j=0;j<attr.count;j++){
     point.fromBufferAttribute(attr,j).applyMatrix4(matrix);
     assert.ok(batch.boundingBox!.distanceToPoint(point)<.0001);
    }
   }
  }
 }
});
