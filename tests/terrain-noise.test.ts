import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainNoise} from '../src/terrain-noise';

test('world noise is bounded and independent of chunk loading order',()=>{
 const values=[];
 for(let i=-256;i<=256;i++){
  const h=terrainNoise(i/7,-i/11);
  assert.ok(h>=-1&&h<=1);
  values.push(h);
 }
 assert.ok(Math.max(...values)-Math.min(...values)>1);
 for(let i=256;i>=-256;i--)assert.equal(terrainNoise(i/7,-i/11),values[i+256]);
});

test('world noise meets smoothly across positive and negative lattice boundaries',()=>{
 for(const k of [-80,-1,0,1,80]){
  for(const delta of [-.0001,.0001]){
   assert.ok(Math.abs(terrainNoise(k+delta,.37)-terrainNoise(k,.37))<1e-7);
   assert.ok(Math.abs(terrainNoise(-.25,k+delta)-terrainNoise(-.25,k))<1e-7);
  }
 }
});
