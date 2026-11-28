import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gsxBandGain,Sound,AUDIO_ASSETS,type GsxBand} from '../src/audio';

test('GSX RPM crossfades avoid power dips and cover missing recordings',()=>{
 for(const available of [['mid'],['low','mid'],['mid','high'],['low','mid','high']] as GsxBand[][]){
  let previous:number[]|undefined;
  for(let i=0;i<=1000;i++){
   const gains=available.map(b=>gsxBandGain(1300+i/1000*(14500-1300),b,available));
   const power=gains.reduce((sum,g)=>sum+g*g,0);
   assert.ok(power>=1-1e-10&&power<=1.08**2+1e-10);
   if(previous)gains.forEach((g,j)=>assert.ok(Math.abs(g-previous![j])<.09));
   previous=gains;
  }
 }
 assert.equal(gsxBandGain(3000,'low',['low','mid','high']),1);
 assert.equal(gsxBandGain(8000,'mid',['low','mid','high']),1);
 assert.ok(Math.abs(gsxBandGain(14500,'mid',['low','mid','high'])-.45)<1e-10);
});

test('GSX mixer selects RPM bands for acceleration and overrun, then silences when off',()=>{
 const sound=new Sound();sound.vehicle='gsx750';sound.ctx={currentTime:1} as AudioContext;sound.ready=true;
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const layers=AUDIO_ASSETS.filter(a=>a.bank==='gsx750').map(a=>({...a,idle:false,gain:{gain:param()},filter:{frequency:param()},source:{playbackRate:param()}}));
 sound.layers=layers as unknown as Sound['layers'];
 for(const load of [true,false])for(const [band,rpm] of [['low',3000],['mid',7000],['mid',8000],['high',8750],['high',14500]] as const){
  sound.update(20,3,load?1:0,false,0,{running:true,rpm});
  for(const layer of layers)assert.equal(layer.gain.gain.value>1e-8,layer.load===load&&gsxBandGain(rpm,layer.band,['low','mid','high'])>1e-8);
 }
 sound.update(20,3,1,false,0,{running:false,rpm:0});
 assert.ok(layers.every(layer=>layer.gain.gain.value===0));
});


test('GSX bands respect RPM windows with smooth compensated overlaps',()=>{
 const bands:GsxBand[]=['low','mid','high'];
 const gains=(rpm:number)=>bands.map(b=>gsxBandGain(rpm,b,bands));
 for(const rpm of [1300,3000,4500])assert.deepEqual(gains(rpm),[1,0,0]);
 for(const rpm of [8000])assert.deepEqual(gains(rpm),[0,1,0]);
 for(const rpm of [12000,13000,14500]){
  const [low,mid,high]=gains(rpm);
  assert.equal(low,0);assert.ok(mid>=.45-1e-10&&high>0);
 }
 for(const [start,end] of [[4500,8000],[8000,14500]]){
  let previous=gains(start);
  for(let rpm=start+1;rpm<=end;rpm++){
   const current=gains(rpm);
   const power=current.reduce((sum,g)=>sum+g*g,0);
   assert.ok(power>=1-1e-10&&power<=1.08**2+1e-10);
   current.forEach((g,j)=>assert.ok(Math.abs(g-previous[j])<.006));
   assert.ok(current[0]<=previous[0]);
   previous=current;
  }
  const midpoint=gains((start+end)/2).filter(g=>g>0);
  assert.equal(midpoint.length,2);
  assert.ok(Math.abs(midpoint.reduce((sum,g)=>sum+g*g,0)-1.08**2)<1e-10);
 }
 assert.equal(gsxBandGain(8000,'low',[]),0);
});
