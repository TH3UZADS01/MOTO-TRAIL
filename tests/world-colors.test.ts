import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {configureWorldColors,makeSky} from '../src/graphics';
import {DayCycle} from '../src/day-cycle';
import {timeOfDay,startTime} from '../src/world-clock';
import {usePackedARM} from '../src/surface-textures';

test('the sky follows the sun direction at 09:50 and fades the corona under clouds and at night',()=>{
 const scene=new T.Scene(),key=new T.DirectionalLight(),sky=makeSky(scene);
 scene.fog=new T.Fog(0,10,600);scene.background=new T.Color();
 const cycle=new DayCycle(scene,key,new T.HemisphereLight(),sky);
 const shader={...T.ShaderLib.basic,uniforms:{}} as Parameters<typeof sky.material.onBeforeCompile>[0];
 sky.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
 const solar=shader.uniforms.solar.value as T.Vector4;
 const update=(h:number,weather:'clear'|'storm'|'fog')=>cycle.update(timeOfDay(h)-startTime,135,25,250,0,600,0,weather);
 update(9+50/60,'clear');
 assert.equal(solar.w,1);
 assert.ok(new T.Vector3(solar.x,solar.y,solar.z).distanceTo(key.position.clone().sub(key.target.position).normalize())<1e-6);
 update(12,'storm');assert.equal(solar.w,0);
 update(12,'fog');assert.equal(solar.w,0);
 const lunar=shader.uniforms.lunar;
 update(12,'clear');assert.equal(lunar.value,0);
 update(4+2/60,'clear');
 assert.equal(solar.w,0);assert.equal(lunar.value,1);
 const moon=new T.Vector3(-solar.x,-solar.y,-solar.z);
 assert.ok(moon.distanceTo(key.position.clone().sub(key.target.position).normalize())<1e-6);
 update(4,'storm');assert.equal(lunar.value,0);
 update(4,'fog');assert.equal(lunar.value,0);
 update(5.8,'clear');assert.ok(lunar.value>0&&lunar.value<1);
 update(23,'clear');assert.equal(solar.w,0);assert.equal(lunar.value,1);
});

test('orange follows solar elevation at dawn and dusk, even behind a ridge',()=>{
 const scene=new T.Scene(),sky=makeSky(scene),sun=new T.DirectionalLight();
 scene.background=new T.Color();
 const fog=scene.fog=new T.Fog(0,10,600);
 const cycle=new DayCycle(scene,sun,new T.HemisphereLight(),sky,()=>100);
 const shader={...T.ShaderLib.basic,uniforms:{}} as Parameters<typeof sky.material.onBeforeCompile>[0];
 sky.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
 const sample=(h:number,weather:'clear'|'storm'='clear')=>{
  cycle.update(timeOfDay(h)-startTime,0,0,0,0,600,timeOfDay(h),weather);
  return shader.uniforms.solarGlow.value as number;
 };
 assert.equal(sample(5),0);
 const dawn=sample(5.9),sunrise=sample(6.45),morning=sample(7.25);
 assert.ok(dawn>0&&sunrise>dawn&&sunrise>.95);
 assert.ok(morning>0&&morning<sunrise);
 assert.ok(sample(6.45,'storm')<sunrise*.2);
 assert.equal(sample(9),0);
 assert.equal(sample(12),0);
 const afternoon=sample(16.75),evening=sample(17.55);
 assert.ok(afternoon>0&&evening>afternoon&&evening>.95);
 assert.ok(Math.abs(sunrise-evening)<1e-6&&Math.abs(morning-afternoon)<1e-6);
 assert.equal(sun.intensity,0);
 assert.ok(fog.color.r>fog.color.g*2&&fog.color.g>fog.color.b*4);
 assert.ok(sample(17.55,'storm')<evening*.2);
 const twilight=sample(18.1);
 assert.ok(twilight>0&&twilight<evening);
 assert.ok(Math.abs(dawn-twilight)<1e-6);
 assert.equal(sample(19),0);
});

test('low sunlight warms the scene, including ground bounce, without tinting the moon',()=>{
 const scene=new T.Scene(),sun=new T.DirectionalLight(),ambient=new T.HemisphereLight();
 scene.background=new T.Color();scene.fog=new T.Fog(0,10,600);
 const cycle=new DayCycle(scene,sun,ambient,makeSky(scene));
 const sample=(hour:number,weather:'clear'|'storm'='clear')=>{
  cycle.update(timeOfDay(hour)-startTime,0,0,0,0,600,timeOfDay(hour),weather);
  return [sun.color,ambient.color,ambient.groundColor].map(c=>c.r-c.b);
 };
 const dawn=sample(6.5),dusk=sample(17.5),day=sample(12),storm=sample(6.5,'storm');
 for(let i=0;i<3;i++){
  assert.ok(Math.abs(dawn[i]-dusk[i])<1e-6);
  assert.ok(dawn[i]>day[i]&&dawn[i]>storm[i]);
 }
 assert.ok(sample(5.9)[0]<0);
 assert.ok(sample(0)[0]<0);
});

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
