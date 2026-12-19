import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Sound} from '../src/audio';
import {bindAudioSettings} from '../src/audio-settings';

test('title audio preferences carry into the ride and pause sliders update the live mix',t=>{
 const sliders=Object.fromEntries(['motor','effects','ambient'].map(id=>[id,{} as HTMLInputElement]));
 const previous=globalThis.document;
 globalThis.document={getElementById:(id:string)=>sliders[id]} as unknown as Document;
 t.after(()=>{globalThis.document=previous});
 const settings={motor:.7,effects:.6,ambient:.5};
 let saved={...settings};
 const persist=()=>{saved={...settings}};
 bindAudioSettings(settings,persist);
 sliders.motor.valueAsNumber=.2;
 sliders.motor.onchange!(new Event('change'));
 assert.equal(saved.motor,.2);
 const sound=new Sound();
 bindAudioSettings(settings,persist,sound);
 const mix=()=>[sound.volume,sound.effects,sound.ambience];
 assert.deepEqual(mix(),[.2,.6,.5]);
 for(const [id,expected] of [['motor',[0,.6,.5]],['effects',[0,0,.5]],['ambient',[0,0,0]]] as const){
  const slider=sliders[id];
  slider.valueAsNumber=0;
  slider.oninput!(new Event('input'));
  assert.deepEqual(mix(),expected);
  slider.onchange!(new Event('change'));
 }
 assert.deepEqual(saved,{motor:0,effects:0,ambient:0});
});
