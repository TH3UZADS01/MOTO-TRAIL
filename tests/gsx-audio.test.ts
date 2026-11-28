import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gsxBandGain,Sound,AUDIO_ASSETS,type GsxBand} from '../src/audio';

test('GSX RPM crossfades preserve power and cover missing recordings',()=>{
 for(const available of [['mid'],['low','mid'],['mid','high'],['low','mid','high']] as GsxBand[][]){
  let previous:number[]|undefined;
  for(let i=0;i<=1000;i++){
   const gains=available.map(b=>gsxBandGain(i/1000,b,available));
   assert.ok(Math.abs(gains.reduce((sum,g)=>sum+g*g,0)-1)<1e-10);
   if(previous)gains.forEach((g,j)=>assert.ok(Math.abs(g-previous![j])<.02));
   previous=gains;
  }
 }
 assert.equal(gsxBandGain(.1,'low',['low','mid','high']),1);
 assert.equal(gsxBandGain(.5,'mid',['low','mid','high']),1);
 assert.equal(gsxBandGain(1,'high',['low','mid','high']),1);
});

test('GSX mixer selects RPM bands for acceleration and overrun, then silences when off',()=>{
 const sound=new Sound();sound.vehicle='gsx750';sound.ctx={currentTime:1} as AudioContext;sound.ready=true;
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const layers=AUDIO_ASSETS.filter(a=>a.bank==='gsx750').map(a=>({...a,idle:false,gain:{gain:param()},filter:{frequency:param()},source:{playbackRate:param()}}));
 sound.layers=layers as unknown as Sound['layers'];
 for(const load of [true,false])for(const [band,rev] of [['low',.1],['mid',.5],['high',1]] as const){
  sound.update(20,3,load?1:0,false,0,{running:true,rpm:1300+rev*(14500-1300)});
  for(const layer of layers)assert.equal(layer.gain.gain.value>1e-8,layer.load===load&&gsxBandGain(rev,layer.band,['low','mid','high'],load)>1e-8);
 }
 sound.update(20,3,1,false,0,{running:false,rpm:0});
 assert.ok(layers.every(layer=>layer.gain.gain.value===0));
});


test('acceleration uses smooth low-to-mid and mid-to-high envelopes over the entire RPM range',()=>{
 const bands:GsxBand[]=['low','mid','high'];
 const gains=(rev:number)=>bands.map(b=>gsxBandGain(rev,b,bands,true));
 assert.deepEqual(gains(0),[1,0,0]);
 assert.deepEqual(gains(.5),[0,1,0]);
 assert.deepEqual(gains(1),[0,0,1]);
 let previous=gains(0);
 for(let i=1;i<=1000;i++){
  const current=gains(i/1000);
  assert.ok(Math.abs(current.reduce((sum,g)=>sum+g*g,0)-1)<1e-10);
  current.forEach((g,j)=>assert.ok(Math.abs(g-previous[j])<.01));
  assert.ok(current[0]<=previous[0]&&current[2]>=previous[2]);
  assert.ok(i<=500?current[1]>=previous[1]:current[1]<=previous[1]);
  if(i<500)assert.equal(current[2],0);
  if(i>500)assert.equal(current[0],0);
  previous=current;
 }
});
