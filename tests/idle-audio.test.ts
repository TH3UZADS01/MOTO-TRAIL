import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Sound} from '../src/audio';
import {vehicles} from '../src/vehicles';

function setup(){
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const node=()=>({gain:param(),pan:param(),frequency:param(),playbackRate:param(),
  connect(){},disconnect(){},start(){},stop(){}});
 const sound=new Sound();
 Object.assign(sound,{ready:true,output:node(),engineVolume:node(),effectsOutput:node(),
  ctx:{currentTime:0,createGain:node,createBufferSource:node,createBiquadFilter:node,
   createStereoPanner:node,async decodeAudioData(data:ArrayBuffer){
    const bytes=Buffer.from(data);
    if(bytes.toString('ascii',4,8)==='ftyp'){
     assert.ok(bytes.equals(readFileSync('public/audio/r15-idle.m4a')));
    }else if(bytes.toString('ascii',0,3)==='ID3'){
     assert.ok(bytes.equals(readFileSync('public/audio/xj6-idle.mp3')));
    }else assert.equal(bytes.toString('ascii',8,12),'WAVE');
    return data;
   }}});
 return sound;
}

test('idle recordings after Firmino, bike changes, acceleration, stopping and remote playback',async t=>{
 const sound=setup();
 const urls=new Set<string>();
 t.mock.method(globalThis,'fetch',async(url:string)=>{
  urls.add(url);return new Response(readFileSync('public'+url));
 });
 await sound['prepareIdleAudio']();
 assert.equal(urls.size,16);
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected fetch during play')});
 await sound.startFirmino();
 assert.ok(sound.layers.some(l=>l.bank==='engine'));
 for(const spec of vehicles){
  sound.vehicle=spec.id;
  const tick=(rpm:number,gas=0,running=true)=>sound.update(0,1,gas,false,0,{rpm,running});
  tick(spec.idleRpm);
  await Promise.all(sound['idleAudioRequests'].values());
  const active=()=>sound.layers.filter(l=>l.idle&&l.gain.gain.value>0);
  tick(spec.idleRpm);
  assert.deepEqual(active().map(l=>l.bank),[spec.audio],spec.id);
  assert.equal(active()[0].source.loop,true);
  tick(spec.redlineRpm,1);assert.equal(active().length,0);
  tick(spec.idleRpm);assert.equal(active().length,1);
  tick(0,0,false);assert.equal(active().length,0);
 }
 assert.ok(urls.has('/audio/xj6-idle.mp3'));
 assert.ok(urls.has('/audio/r15-idle.m4a'));
 assert.ok(urls.has('/audio/xt-idle.wav'));
 assert.ok(urls.has('/audio/tiger-idle.wav'));
 assert.ok(urls.has('/audio/saveiro-idle.wav'));
 assert.ok(urls.has('/audio/tiger660-idle.wav'));
 assert.equal(urls.size,16);
 assert.equal(sound.layers.length,16);
 sound.setRemotePlayers([{id:'peer',name:'Piloto',connected:true,state:{vehicleId:'pop',
  rpm:1400,x:0,y:0,z:1,speed:0,gear:1,heading:0,lean:0,pitch:0,steer:0,sequence:1}}]);
 sound.updateRemotes({x:0,y:0,z:0},[1,0,0],true,new Map());
 const motor=sound['voices'].get('peer')!.motor!;
 assert.ok(motor.layers.some(l=>l.idleSound==='pop-idle'&&l.gain.gain.value>0));
});

test('idle retries a failed download without duplicate loops or a request per frame',async t=>{
 const sound=setup();
 let calls=0;

 t.mock.method(console,'warn',()=>{});
 t.mock.method(globalThis,'fetch',async(url:string,options?:RequestInit)=>{
  if(url!=='/audio/pop-idle.wav')return new Response(readFileSync('public'+url));
  if(++calls===1)return new Response(null,{status:503});
  assert.equal(options?.cache,'reload');
  return new Response(readFileSync('public'+url));
 });
 const tick=()=>sound.update(0,1,0,false,0,{running:true,rpm:1400});
 await sound['prepareIdleAudio']();
 for(let i=0;i<60;i++)tick();
 assert.equal(calls,2);

 tick();assert.equal(calls,2);assert.equal(sound.layers.length,16);
 assert.ok(sound.layers.find(l=>l.bank==='engine')!.gain.gain.value>0);
});

test('Saveiro skips the gearbox sample without muting motorcycle shifts',()=>{
 const sound=setup();
 let starts=0;
 Object.assign(sound,{effects:1,gearboxBuffer:{}});
 Object.assign(sound.ctx!,{state:'running',createBufferSource:()=>({
  playbackRate:{value:1},connect(){},start(){starts++}
 })});
 sound.vehicle='saveiro';sound.gearShift();
 assert.equal(starts,0);
 sound.vehicle='pop';sound.gearShift();
 assert.equal(starts,1);
});
