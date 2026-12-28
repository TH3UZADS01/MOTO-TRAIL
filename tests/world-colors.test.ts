import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {configureWorldColors,makeSky} from '../src/graphics';
import {DayCycle} from '../src/day-cycle';
import {timeOfDay,startTime} from '../src/world-clock';
import {usePackedARM} from '../src/surface-textures';

test('reuse only a shared occlusion and roughness map and keep the fallback for separate maps',()=>{
 const a=new T.Texture(),b=new T.Texture();
 const packed=new T.MeshStandardMaterial({aoMap:a,roughnessMap:a});
 const separate=new T.MeshStandardMaterial({aoMap:a,roughnessMap:b});
 usePackedARM(packed);usePackedARM(separate);
 assert.equal(Reflect.get(packed,'defines').VALE_PACKED_ARM,1);
 assert.equal(Reflect.get(separate,'defines').VALE_PACKED_ARM,undefined);
 configureWorldColors({} as T.WebGLRenderer);
 assert.match(T.ShaderChunk.aomap_fragment,/texelRoughness\.r/);
 assert.match(T.ShaderChunk.aomap_fragment,/texture2D\( aoMap, vAoMapUv \)/);
});

test('the world uses one ACES-based color adjustment even after reinitializing',()=>{
 const renderer={} as T.WebGLRenderer;
 configureWorldColors(renderer);
 configureWorldColors(renderer);
 assert.equal(renderer.toneMapping,T.CustomToneMapping);
 const source=T.ShaderChunk.tonemapping_pars_fragment;
 assert.equal(source.match(/vec3 CustomToneMapping\(/g)?.length,1);
 assert.ok(source.includes('vec3 mapped = ACESFilmicToneMapping(color)'));
});

test('clear sky has a blue gradient, a continuous fog horizon and darker nights',()=>{
 const scene=new T.Scene(),sky=makeSky(scene);
 scene.background=new T.Color();
 const fog=scene.fog=new T.Fog(0,150,700);
 const cycle=new DayCycle(scene,new T.DirectionalLight(),new T.HemisphereLight(),sky);
 assert.ok(sky.renderOrder>2);
 assert.equal(sky.material.depthWrite,false);
 const {position,color}=sky.geometry.attributes;
 const horizon=Array.from({length:position.count},(_,i)=>i).find(i=>Math.abs(position.getY(i))<.01)!;
 const sample=(hour:number,weather:'clear'|'storm',time:number)=>{
  cycle.update(timeOfDay(hour)-startTime,0,20,0,0,700,time,weather,true);
  const edge=new T.Color().fromBufferAttribute(color,horizon);
  assert.ok(Math.abs(edge.r-fog.color.r)+Math.abs(edge.g-fog.color.g)+Math.abs(edge.b-fog.color.b)<1e-5);
  return new T.Color().fromBufferAttribute(color,0);
 };
 const noon=sample(12,'clear',0),storm=sample(12,'storm',500),night=sample(0,'clear',1000);
 assert.ok(noon.b>noon.g&&noon.g>noon.r);
 assert.ok(noon.b-noon.r>storm.b-storm.r);
 assert.ok(night.b<storm.b&&storm.b<noon.b);
});
