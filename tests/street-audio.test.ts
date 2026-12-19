import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Sound} from '../src/audio';
import {footLanded,stepSample,trafficMix} from '../src/street-audio';

test('each foot lands once per animation cycle, also in reverse, never at rest',()=>{
 for(const direction of [1,-1]){
  let steps=0;
  for(let i=0;i<60;i++){
   const phase=i*direction*Math.PI/30;
   if(footLanded(phase,(i+1)*direction*Math.PI/30))steps++;
   assert.equal(footLanded(phase,phase),false);
  }
  assert.equal(steps,2);
 }
});

test('the step is one short mono sample with a clean tail',()=>{
 const ctx={sampleRate:48000,createBuffer(channels:number,size:number){
  assert.equal(channels,1);
  const samples=new Float32Array(size);
  return {getChannelData:()=>samples};
 }};
 const data=stepSample(ctx as unknown as AudioContext).getChannelData(0);
 const peak=Math.max(...data.map(Math.abs));
 assert.ok(peak>.25&&peak<1);
 assert.ok(data.length<ctx.sampleRate*.2&&Math.abs(data.at(-1)!)<.005);
});

test('traffic follows the listener, camera orientation and vehicle speed',()=>{
 const car={position:{x:6,y:0,z:0},speed:12,truck:false};
 const right=[1,0,0],here={x:0,y:0,z:0};
 const near=trafficMix(car,here,right);
 assert.ok(near.pan>0&&trafficMix(car,here,[-1,0,0]).pan<0);
 assert.ok(near.gain>trafficMix(car,{...here,x:-30},right).gain);
 assert.equal(trafficMix(car,{...here,x:100},right).gain,0);
 assert.ok(near.rate>trafficMix({...car,speed:0},here,right).rate);
});

test('storing a bike silences only the engine, pause and ambience slider silence wind',()=>{
 const s=new Sound();s.ready=true;s.ctx={currentTime:1} as AudioContext;
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const layers=['wind','engine'].map(bank=>({bank,load:false,idle:false,gain:{gain:param()},source:{playbackRate:param()},filter:{frequency:param()}}));
 s.layers=layers as unknown as Sound['layers'];
 const walk=()=>s.update(0,1,0,true,0,{running:false},0,undefined,undefined,'walking');
 walk();
 assert.ok(layers[0].gain.gain.value>0);
 assert.equal(layers[1].gain.gain.value,0);
 s.update(0,1,0,true);
 assert.equal(layers[0].gain.gain.value,0);
 s.ambience=0;walk();
 assert.equal(layers[0].gain.gain.value,0);
});
