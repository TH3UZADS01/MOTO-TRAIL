import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {surfaceMaterial,textureQuality} from '../src/graphics';
import {prepareSurfaceTextures,surfaceTextures} from '../src/surface-textures';
import {terrainSurface} from '../src/terrain';
import {shoreline} from '../src/coast';

test('PBR tiles are shared, mipmapped, linear and prepared before streaming',()=>{
 const work=prepareSurfaceTextures();
 let slices=0;
 for(const _ of work)slices++;
 assert.ok(slices>8);
 assert.ok(prepareSurfaceTextures().next().done);
 const normals=new Set<T.Texture>();
 for(const kind of ['grass','sand','dirt','mud','stone','gravel','asphalt','cobble'] as const){
  const m=surfaceMaterial(kind,0xffffff,true),maps=surfaceTextures(kind);
  assert.equal(m.normalMap,maps.normalMap);
  assert.equal(m.roughnessMap,m.aoMap);
  assert.equal(m.metalness,0);
  assert.equal(m.bumpMap,null);
  assert.notEqual(m.normalMap,m.map);
  normals.add(maps.normalMap);
  for(const texture of Object.values(maps)){
   assert.equal(texture.colorSpace,T.NoColorSpace);
   assert.equal(texture.wrapS,T.RepeatWrapping);
   assert.equal(texture.wrapT,T.RepeatWrapping);
   assert.ok(texture.generateMipmaps);
  }
  const data=maps.normalMap.image.data,packed=maps.aoMap.image.data;
  let dark=255,rough=0,smooth=255;
  for(let i=0;i<data.length;i+=4){
   const len=Math.hypot(data[i]-127.5,data[i+1]-127.5,data[i+2]-127.5);
   assert.ok(Math.abs(len-127.5)<1&&data[i+2]>127);
   dark=Math.min(dark,packed[i]);
   smooth=Math.min(smooth,packed[i+1]);rough=Math.max(rough,packed[i+1]);
  }
  assert.ok(dark<250&&rough-smooth>20,kind);
 }
 assert.equal(normals.size,8);
 textureQuality(4);
 for(const t of normals)assert.equal(t.anisotropy,4);
 textureQuality(1);
});

test('tiles touching the coastline use sand',()=>{
 for(let z=-8000;z<=8000;z+=128){
  assert.equal(terrainSurface(Math.round(shoreline(z)/256)*256,Math.round(z/256)*256),'sand');
 }
 assert.equal(terrainSurface(0,0),'grass');
});
