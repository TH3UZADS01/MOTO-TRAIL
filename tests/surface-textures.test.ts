import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {surfaceMaterial,textureQuality} from '../src/graphics';
import {prepareSurfaceTextures,surfaceTextures} from '../src/surface-textures';
import {terrainSurface} from '../src/terrain';
import {shoreline} from '../src/coast';
import {natureMaterial} from '../src/nature-materials';
import {buildingMaterial} from '../src/building-materials';
import {updateWeatherMaterials} from '../src/weather-materials';
import type {Weather} from '../src/weather';

test('PBR tiles are shared, mipmapped, linear and prepared before streaming',()=>{
 const work=prepareSurfaceTextures();
 let slices=0;
 for(const _ of work)slices++;
 assert.ok(slices>8);
 assert.ok(prepareSurfaceTextures().next().done);
 const normals=new Set<T.Texture>();
 for(const kind of ['grass','sand','dirt','mud','stone','gravel','asphalt','cobble','leaves','rings','bark','rock'] as const){
  const m=kind==='leaves'||kind==='rings'||kind==='bark'||kind==='rock'?natureMaterial(kind):surfaceMaterial(kind,0xffffff,true);
  const maps=surfaceTextures(kind);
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
 assert.equal(normals.size,12);
 textureQuality(4);
 for(const t of normals)assert.equal(t.anisotropy,4);
 textureQuality(1);
});

test('moss varies across the same rock texture and all nature materials follow rain',()=>{
 const rock=natureMaterial('rock'),moss=natureMaterial('moss');
 assert.equal(rock.normalMap,moss.normalMap);
 assert.notEqual(rock.customProgramCacheKey(),moss.customProgramCacheKey());
 const packed=surfaceTextures('rock').aoMap.image.data;
 let bare=0,green=0;
 for(let i=2;i<packed.length;i+=4){
  if(packed[i]===0)bare++;
  if(packed[i]===255)green++;
 }
 assert.ok(bare>1000&&green>1000);
 const shaders=[rock,moss,natureMaterial('leaves'),natureMaterial('rings'),natureMaterial('bark')].map(mat=>{
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.equal(shader.fragmentShader.includes('mossCoverage'),mat===moss);
  return shader;
 });
 for(const wet of [0,1,0]){
  updateWeatherMaterials({wet,clouds:0,mist:0} as Weather,0,new T.Color());
  for(const shader of shaders)assert.equal(shader.uniforms.sceneryWet.value,wet);
 }
});

test('building finishes share maps and project scaled instances with wet exterior surfaces',()=>{
 const normals=new Set<T.Texture>();
 for(const kind of ['stucco','timber','concrete','terracotta','enamel'] as const){
  const material=buildingMaterial(kind);
  assert.equal(material,buildingMaterial(kind));
  assert.equal(material.map,buildingMaterial(kind,0x123456).map);
  assert.equal(material.aoMap,material.roughnessMap);
  assert.ok(material.normalMap?.generateMipmaps);
  normals.add(material.normalMap);
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.ok(shader.uniforms.finishScale.value>0);
  assert.match(shader.vertexShader,/mat3\(instanceMatrix\)/);
  assert.equal(shader.vertexShader.includes('eaves='),kind==='terracotta');
  assert.ok(shader.uniforms.sceneryWet);
  const data=surfaceTextures(kind).normalMap.image.data;
  assert.ok(data.some((value,i)=>i%4===0&&Math.abs(value-128)>8),kind);
 }
 assert.equal(normals.size,5);
 const floor=buildingMaterial('timber',0xffffff,true);
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof floor.onBeforeCompile>[0];
 floor.onBeforeCompile(shader,{} as T.WebGLRenderer);
 assert.equal(shader.uniforms.sceneryWet,undefined);
});

test('tiles touching the coastline use sand',()=>{
 for(let z=-8000;z<=8000;z+=128){
  assert.equal(terrainSurface(Math.round(shoreline(z)/256)*256,Math.round(z/256)*256),'sand');
 }
 assert.equal(terrainSurface(0,0),'grass');
});
