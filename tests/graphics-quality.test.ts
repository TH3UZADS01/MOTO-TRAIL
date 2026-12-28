import {test} from 'node:test';import assert from 'node:assert/strict';
import {AdaptiveResolution,pixelRatioFor,initialQuality} from '../src/graphics-quality';
import {qualityPresets} from '../src/graphics-quality';
import {normalizeSettings} from '../src/settings';
test('mirror defaults follow the selected or detected preset and respect manual overrides',()=>{
 for(const q of Object.keys(qualityPresets) as (keyof typeof qualityPresets)[]){
  for(const s of [normalizeSettings({},q),normalizeSettings({quality:q},'alto')]){
   assert.deepEqual([s.rearMirrorWidth,s.rearMirrorFps],[qualityPresets[q].mirrorWidth,qualityPresets[q].mirrorFps]);
  }
 }
 for(const quality of ['personalizado','baixo'] as const){
  const s=normalizeSettings({quality,rearMirrorWidth:768,rearMirrorFps:30},'medio');
  assert.deepEqual([s.rearMirrorWidth,s.rearMirrorFps],[768,30]);
 }
});
test('resolution respects device, preset and large screens',()=>{
 assert.ok(pixelRatioFor(1920,1080,3,1.7)<=1.7);
 assert.ok(pixelRatioFor(3840,2160,3,1.7)<1.7);
 assert.equal(pixelRatioFor(800,600,1,1.7),1);
 assert.equal(initialQuality(390,844,3,8,2),'baixo');
 assert.equal(initialQuality(1920,1080,1,8,8),'alto');
});
test('adaptive resolution reacts only to persistent load and recovers with hysteresis',()=>{
 const a=new AdaptiveResolution();for(let i=0;i<119;i++)assert.equal(a.update(35,1/60,60),false);
 assert.equal(a.update(35,1/60,60),true);assert.ok(a.scale<1);
 for(let i=0;i<60;i++)assert.equal(a.update(35,1/60,60),false);
 for(let i=0;i<1200;i++)a.update(8,1/60,60);
 assert.equal(a.scale,1);
 a.reset();assert.equal(a.scale,1);
});
