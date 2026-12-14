import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load,save} from '../src/persistence';
import {progressKey} from '../src/save-store';

test('transmission and automatic tuck preferences are saved and restored',()=>{
 const previous=globalThis.localStorage;
 const values=new Map<string,string>();
 const injectSettings=(settings:unknown)=>{
  const current=JSON.parse(values.get(progressKey)!);
  current.data.settings=settings;
  values.set(progressKey,JSON.stringify(current));
 };
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)}});
 try{
  const settings=load();assert.equal(settings.transmission,'automatic');assert.equal(settings.autoTuck,false);assert.equal(settings.aeroPostureMode,'hold');assert.equal(settings.combinedBrakes,false);assert.equal(settings.autoBlip,true);
  assert.equal(settings.soloTrafficDensity,'medium');
  settings.soloTrafficDensity='high';save(settings);assert.equal(load().soloTrafficDensity,'high');
  injectSettings({soloTraffic:false});
  assert.equal(load().soloTraffic,false);assert.equal(load().soloTrafficDensity,'medium');
  injectSettings({handlingMode:'arcade',ridingMode:'arcade',transmission:'manual'});
  const migrated=load();
  assert.equal(migrated.transmission,'manual');
  assert.ok(!('handlingMode' in migrated) && !('ridingMode' in migrated));
  settings.autoBlip=false;settings.transmission='manual';settings.autoTuck=true;settings.aeroPostureMode='toggle';settings.combinedBrakes=true;save(settings);
  assert.ok(!('handlingMode' in JSON.parse(values.get(progressKey)!).data.settings));
  assert.equal(load().autoBlip,false);assert.equal(load().transmission,'manual');assert.equal(load().autoTuck,true);assert.equal(load().aeroPostureMode,'toggle');assert.equal(load().combinedBrakes,true);
  injectSettings({...settings,transmission:'invalid'});
  assert.equal(load().transmission,'automatic');
  injectSettings({...settings,autoTuck:'yes'});
  assert.equal(load().autoTuck,false);
  injectSettings({...settings,combinedBrakes:'yes'});
  assert.equal(load().combinedBrakes,false);
  injectSettings({...settings,aeroPostureMode:'invalid'});
  assert.equal(load().aeroPostureMode,'hold');
 }finally{
  if(previous===undefined)delete (globalThis as {localStorage?:Storage}).localStorage;
  else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous});
 }
});
