import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {frontSeconds,sampleWeather} from '../src/weather';
import {shaftAmount} from '../src/ride-effects';
import {DayCycle,terrainSunlight} from '../src/day-cycle';
import {interior} from '../src/map-layout';
import {height,roadBed} from '../src/terrain';
import {worldTimeAt} from '../src/world-clock';
import {makeSky} from '../src/graphics';
import {Rain,underRoof} from '../src/rain';
import {surfaceRain} from '../src/surface-rain';
import {Ride} from '../src/riding';
import {WheelContact} from '../src/traction';
import {TireParticles} from '../src/tire-particles';
import {WeatherAudio} from '../src/weather-audio';

test('fronts are continuous across clock boundaries and roads stay wet after rain',()=>{
  let prev=sampleWeather(0,12,0),showers=0,drying=0,flashes=0;
  for(let t=1;t<=frontSeconds*12;t++){
    const w=sampleWeather(t*1000,12,0);
    for(const key of ['wet','rain','clouds'] as const){
      assert.ok(w[key]>=0 && w[key]<=1);
      assert.ok(Math.abs(w[key]-prev[key])<.05);
    }
    if(!prev.rain && w.rain)showers++;
    if(!w.rain && w.wet>.3)drying++;
    if(w.flash>.04){
      const before=sampleWeather(t*1000-1000,12,0);
      if(before.flash===0){
        flashes++;
        assert.equal(w.thunder,0);
        assert.ok(sampleWeather(t*1000+4600,12,0).thunder>0);
      }
    }
    prev=w;
  }
  assert.ok(showers>0 && drying>0 && flashes>0);
});

test('a rider joining late sees the same storm, even with reduced motion',()=>{
  const makeCycle=()=>{
    const scene=new T.Scene(),ambient=new T.HemisphereLight();
    scene.background=new T.Color();
    scene.fog=new T.Fog(0,150,700);
    return {cycle:new DayCycle(scene,new T.DirectionalLight(),ambient,makeSky(scene)),ambient};
  };
  const host=makeCycle(),guest=makeCycle();
  let now=1793200000000;
  const end=now+frontSeconds*1000*12;
  for(;now<end;now+=100){
    host.cycle.update(now,0,100,0,0,700);
    if(host.cycle.weather.flash>.5) break;
  }
  assert.ok(now<end);
  guest.cycle.update(now,0,100,0,0,700,now,undefined,true);
  assert.deepEqual(guest.cycle.weather,host.cycle.weather);
  assert.ok(host.ambient.intensity>guest.ambient.intensity);
});

test('showers occupy less than a fifth of the shared clock and usually admit sunlight',()=>{
  let rainy=0,sunlit=0;
  const samples=8640;
  for(let i=0;i<samples;i++){
    const w=sampleWeather(i*10000,12,0);
    if(w.rain<=.03)continue;
    rainy++;
    if(shaftAmount(1,0,w.clouds,w.mist)>0)sunlit++;
  }
  assert.ok(rainy/samples>.15&&rainy/samples<.20);
  assert.ok(sunlit>rainy*.5);
});

test('a distant ridge blocks direct sunlight and shafts without changing ambient light or moonlight',()=>{
 const scene=new T.Scene(),sun=new T.DirectionalLight(),ambient=new T.HemisphereLight();
 scene.background=new T.Color();scene.fog=new T.Fog(0,150,780);
 const cycle=new DayCycle(scene,sun,ambient,makeSky(scene),height);
 const sample=(index:number,hour:number)=>{
  const {x,z}=interior.forest.points[index];
  cycle.update(worldTimeAt(hour),x,roadBed(x,z),z,0,780,0,'clear');
  return {direct:sun.intensity,ambient:ambient.intensity,visibility:cycle.sunlight};
 };
 const open=sample(0,17.3),blocked=sample(1000,17.3);
 assert.ok(open.direct>0);
 assert.equal(blocked.direct,0);
 assert.equal(blocked.visibility,0);
 assert.equal(blocked.ambient,open.ambient);
 assert.ok(sample(1000,12).direct>0);
 assert.ok(sample(1000,0).direct>0);
});

test('the solar horizon follows the sun direction and fades at the crest',()=>{
 const hill=(x:number)=>Math.abs(x-200)<15?40.6:0;
 const light=(slope:number,dx=1)=>terrainSunlight(hill,0,0,0,new T.Vector3(dx,slope,0));
 assert.equal(light(.1),0);
 assert.equal(light(.1,-1),1);
 assert.equal(light(.3),1);
 assert.ok(light(.21)>0&&light(.21)<1);
});

test('rain shortens the visible road while the sun and shafts remain visible until a storm',()=>{
  const scene=new T.Scene(),sky=makeSky(scene),key=new T.DirectionalLight();
  scene.background=new T.Color();
  const fog=scene.fog=new T.Fog(0,150,780);
  const cycle=new DayCycle(scene,key,new T.HemisphereLight(),sky);
  const shader={...T.ShaderLib.basic,uniforms:{}} as Parameters<typeof sky.material.onBeforeCompile>[0];
  sky.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  const read=(preview:'clear'|'rain'|'storm')=>{
    const day=cycle.update(worldTimeAt(12),0,0,0,0,780,0,preview);
    const {clouds,mist}=cycle.weather;
    return {near:fog.near,far:fog.far,solar:shader.uniforms.solar.value.w,
      shafts:shaftAmount(day.elevation,0,clouds,mist)};
  };
  const clear=read('clear'),rain=read('rain'),storm=read('storm');
  assert.ok(storm.near<rain.near&&rain.near<clear.near);
  assert.ok(storm.far<rain.far&&rain.far<clear.far/3);
  for(const effect of ['solar','shafts'] as const){
    assert.ok(clear[effect]>rain[effect]&&rain[effect]>0);
    assert.equal(storm[effect],0);
  }
});

test('ambient volume, roof and pause attenuate generated rain and thunder',()=>{
  const levels:number[]=[];
  const ctx={
    currentTime:0,
    createBuffer:(_:number,length:number)=>({getChannelData:()=>new Float32Array(length)}),
    createGain:()=>({gain:{value:0,setTargetAtTime:(n:number)=>levels.push(n)},connect(){}}),
    createBufferSource:()=>({connect(){},start(){}}),
  } as unknown as AudioContext;
  const bed=new WeatherAudio(ctx,{} as AudioNode);
  const storm={...sampleWeather(0,12,0,'storm'),thunder:1};
  bed.update(storm,1,false);
  bed.update(storm,1,true);
  bed.update(storm,0,false);
  bed.update(undefined,1,false);
  assert.ok(levels[0]>levels[2] && levels[2]>0);
  assert.ok(levels[1]>0 && levels[1]===levels[3]);
  assert.deepEqual(levels.slice(4),[0,0,0,0]);
});

test('morning fog is local to high ground and affects draw visibility',()=>{
  assert.equal(sampleWeather(0,5,200).mist,1);
  assert.equal(sampleWeather(0,5,20).mist,0);
  assert.equal(sampleWeather(0,12,200).mist,0);
  const scene=new T.Scene(),sun=new T.DirectionalLight();
  scene.background=new T.Color();
  const fog=scene.fog=new T.Fog(0,150,4200);
  const cycle=new DayCycle(scene,sun,new T.HemisphereLight(),makeSky(scene));
  cycle.update(worldTimeAt(5),0,200,0,0,4200,0);
  assert.ok(fog.far<120 && fog.near<fog.far);
  cycle.update(worldTimeAt(5),0,20,0,0,4200,0);
  assert.ok(fog.far>2000);
});

test('same flat asphalt and 60 km/h entry speed, longer stops when wet',t=>{
  function stop(wet:number){
     const r=new Ride(()=>0);

     r.sampleContact=()=> 'asfalto';
     r.wetness=wet;
     r.contact();
     r.speed=60/3.6;
     for(let i=0;i<420 && r.speed>.01;i++)r.step(1/60,0,1,0,[]);
     assert.ok(r.speed<=.01 && !r.fallen);
     return r.distance;
   }
   const dry=stop(0),damp=stop(.5),wet=stop(1);
   t.diagnostic(`dry / damp / wet: ${dry.toFixed(1)} / ${damp.toFixed(1)} / ${wet.toFixed(1)} m`);
   assert.ok(wet>damp && damp>dry && dry>0);
});

test('soaked dirt resists rolling, loses grip and throws mud instead of dust',()=>{
  const tire=new WheelContact();
  tire.update(1,'terra','original',1,500,0,0,15);
  const dryGrip=tire.lateralGrip,dryRoll=tire.rollingResistance;
  tire.wetness=1;
  tire.update(1,'terra','original',1,500,0,0,15);
  assert.ok(tire.lateralGrip<dryGrip && tire.rollingResistance>dryRoll);
  const fx=new TireParticles(new T.Scene());
  const tick=(surface:string,wet:number)=>fx.update(surface,20,new T.Object3D(),0,.1,false,0,0,0,true,wet);
  tick('terra',1);assert.equal(fx.surface,'lama');
  tick('asfalto',1);assert.equal(fx.surface,'spray');
  tick('asfalto',0);assert.equal(fx.surface,'asfalto');
  fx.dispose();
});

test('rain respects rotated station roofs, camera mode and clear skies',()=>{
  const roof={x:2,z:5,angle:Math.PI/2};
  assert.ok(underRoof(roof,2,14));
  assert.ok(!underRoof(roof,11,5));
  const scene=new T.Scene(),rain=new Rain(scene,[roof]),cam=new T.Camera();
  assert.equal(rain.exposure(2,14,1),0);
  assert.equal(rain.exposure(11,5,.6),.6);
  assert.equal(rain.exposure(11,5,0),0);
  const [drops,visor]=scene.children;
  cam.position.set(2,1,14);
  assert.ok(rain.update(0,1,1,cam,true,'alto',800));
  assert.deepEqual(surfaceRain.rainExtent.value.toArray(),[10,7]);
  assert.deepEqual(surfaceRain.rainRoof.value.toArray(),[2,5,Math.cos(roof.angle),Math.sin(roof.angle)]);
  assert.ok(drops.visible && !visor.visible);
  cam.position.x=11;
  rain.update(20,.45,1,cam,true,'baixo',800);
  assert.equal(surfaceRain.rainRate.value,.45);
  assert.equal(surfaceRain.rainTime.value,.02);
  assert.ok(visor.visible);
  rain.update(40,1,1,cam,false,'baixo',800);
  assert.ok(!visor.visible);
  rain.update(60,0,1,cam,true,'baixo',800);
  assert.equal(surfaceRain.rainRate.value,0);
  assert.ok(!drops.visible && !visor.visible);
});
