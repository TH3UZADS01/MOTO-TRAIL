import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Sound} from '../src/audio';

test('silent engine banks stop scheduling automation and reactivate on bike changes',()=>{
 const sound=new Sound();
 let calls=0;
 const param={setTargetAtTime(){calls++}};
 Object.assign(sound,{ready:true,ctx:{currentTime:0},vehicle:'pop',layers:[{
  bank:'cg150',load:true,gain:{gain:param},source:{playbackRate:param},filter:{frequency:param}
 }]});
 const tick=()=>sound.update(10,2,1,false);
 tick();
 const initial=calls;
 for(let i=0;i<60;i++)tick();
 assert.equal(calls,initial);
 sound.vehicle='cg150';
 tick();
 assert.ok(calls>initial);
 sound.vehicle='pop';
 const active=calls;
 tick();
 assert.ok(calls>active);
});

test('remote motors share recordings but have independent pitch, position and lifetime',()=>{
 const sound=new Sound();
 const param=()=>({value:0,setTargetAtTime(value:number){this.value=value}});
 const node=()=>({connect(){},disconnect(){},gain:param(),pan:param(),frequency:param(),
  playbackRate:param(),start(){},stopped:false,stop(){this.stopped=true}});
 const sources:ReturnType<typeof node>[]=[];
 const ctx={currentTime:0,createGain:node,createStereoPanner:node,createBiquadFilter:node,
  createBufferSource(){const s=node();sources.push(s);return s}};
 Object.assign(sound,{ready:true,ctx,output:node(),effectsOutput:node(),
  idleAudioRequests:new Map([['pop-idle',true],['cg150-idle',true]]),
  layers:['engine','cg150'].map(bank=>({bank,source:{buffer:{}},filter:node(),load:true,idle:false}))});
 const rider=(id:string,x:number,rpm:number,vehicleId:'pop'|'cg150'='pop')=>({
  id,name:id,connected:true,state:{x,y:0,z:0,rpm,vehicleId,speed:10,gear:2,
   heading:0,pitch:0,lean:0,steer:0,sequence:1}});
 const update=(...players:ReturnType<typeof rider>[])=>{
  sound.setRemotePlayers(players);
  sound.updateRemotes({x:0,y:0,z:0},[1,0,0],true,new Map());
 };
 const a=rider('a',-3,4500),b=rider('b',30,7800);
 update(a,b);
 const left=sound['voices'].get('a')!.motor!,right=sound['voices'].get('b')!.motor!;
 assert.ok(left.pan.pan.value<0&&right.pan.pan.value>0);
 assert.ok(left.gain.gain.value>right.gain.gain.value);
 assert.ok(left.layers[0].gain.gain.value>0);
 assert.ok(sources[0].playbackRate.value<sources[1].playbackRate.value);
 update(a,b);
 assert.equal(sources.length,2);
 update(rider('a',-3,0),rider('b',30,6000,'cg150'));
 assert.ok(sources[0].stopped&&sources[1].stopped);
 assert.equal(sources.length,3);
 update(rider('b',100,6000,'cg150'));
 assert.ok(sources[2].stopped);
 update(a);
 update();
 assert.ok(sources[3].stopped);
});

test('Saveiro uses its own horn and starter locally and for nearby players',()=>{
 const sound=new Sound();
 const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}});
 const node=()=>({connect(){},disconnect(){},gain:param(),pan:param(),playbackRate:param(),
  buffer:null as AudioBuffer|null,loop:false,loopEnd:0,start(){},stopped:false,stop(){this.stopped=true}});
 const sources:ReturnType<typeof node>[]=[];
 const ctx={currentTime:0,createGain:node,createStereoPanner:node,
  createBufferSource(){const s=node();sources.push(s);return s}};
 const hornBuffer={},starterBuffer={},starterLoop={start:.05,end:.3};
 const saveiroHorn={buffer:{},start:.11,end:.5142},saveiroStarter={buffer:{},start:.15,end:.42918};
 Object.assign(sound,{ready:true,ctx,output:node(),effectsOutput:node(),hornBuffer,starterBuffer,
  starterLoop,saveiroHorn,saveiroStarter});
 sound.vehicle='saveiro';
 sound.setStarting(true);
 const starter=sources.at(-1)!;
 assert.equal(starter.buffer,saveiroStarter.buffer);
 assert.equal(starter.loopEnd,saveiroStarter.end);
 sound.setStarting(false,1,true);
 assert.ok(!starter.loop&&!starter.stopped);
 sound.setHorn(true);
 assert.equal(sources.at(-1)!.buffer,saveiroHorn.buffer);
 assert.equal(sources.at(-1)!.loopEnd,saveiroHorn.end);
 sound.setHorn(false);
 assert.ok(sources.at(-1)!.stopped);
 sound.vehicle='pop';
 sound.setHorn(true);
 assert.equal(sources.at(-1)!.buffer,hornBuffer);
 sound.setStarting(true);
 assert.equal(sources.at(-1)!.buffer,starterBuffer);
 sound.setRemotePlayers([{id:'peer',name:'Piloto',connected:true,state:{vehicleId:'saveiro',
  x:0,y:0,z:1,speed:0,heading:0,lean:0,pitch:0,steer:0,sequence:1,hornHeld:true,
  mechanical:{crank:1,roughness:0,misfire:0,lightStrength:1}}}]);
 assert.equal(sources.at(-1)!.buffer,saveiroHorn.buffer);
 sound.remoteHorn('peer');
 assert.equal(sources.at(-1)!.buffer,saveiroHorn.buffer);
 sound.updateRemotes({x:0,y:0,z:0},[1,0,0],true,new Map());
 assert.equal(sources.at(-1)!.buffer,saveiroStarter.buffer);
});
