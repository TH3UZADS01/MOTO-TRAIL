import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load,save} from '../src/persistence';

test('transmission and automatic tuck preferences are saved and restored',()=>{
 const previous=globalThis.localStorage;
 const values=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)}});
 try{
  const settings=load();assert.equal(settings.transmission,'automatic');assert.equal(settings.autoTuck,false);assert.equal(settings.aeroPostureMode,'hold');assert.equal(settings.combinedBrakes,false);assert.equal(settings.autoBlip,true);
  assert.equal(settings.soloTrafficDensity,'medium');
  settings.soloTrafficDensity='high';save(settings);assert.equal(load().soloTrafficDensity,'high');
  values.set('pe-na-estrada',JSON.stringify({soloTraffic:false}));
  assert.equal(load().soloTraffic,false);assert.equal(load().soloTrafficDensity,'medium');
  assert.equal(settings.handlingMode,'arcade');settings.handlingMode='simcade';
  settings.autoBlip=false;settings.transmission='manual';settings.autoTuck=true;settings.aeroPostureMode='toggle';settings.combinedBrakes=true;save(settings);
  assert.equal(load().handlingMode,'simcade');
  assert.equal(load().autoBlip,false);assert.equal(load().transmission,'manual');assert.equal(load().autoTuck,true);assert.equal(load().aeroPostureMode,'toggle');assert.equal(load().combinedBrakes,true);
  values.set('pe-na-estrada',JSON.stringify({...settings,transmission:'invalid'}));
  assert.equal(load().transmission,'automatic');
  values.set('pe-na-estrada',JSON.stringify({...settings,autoTuck:'yes'}));
  assert.equal(load().autoTuck,false);
  values.set('pe-na-estrada',JSON.stringify({...settings,combinedBrakes:'yes'}));
  assert.equal(load().combinedBrakes,false);
  values.set('pe-na-estrada',JSON.stringify({...settings,aeroPostureMode:'invalid'}));
  assert.equal(load().aeroPostureMode,'hold');
 }finally{
  if(previous===undefined)delete (globalThis as {localStorage?:Storage}).localStorage;
  else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous});
 }
});
