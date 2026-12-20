import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkWav} from './wav';
test('recorded audio assets are compact PCM with no clipping in either channel',()=>{
 for(const name of ['engine-idle','engine-load','moped-idle','moped-load','wind','horn']){
  const stereo=name.startsWith('engine-')||name==='horn';
  const size=checkWav(name,stereo?2:1,name==='wind'?22050:44100,name==='horn'?undefined:12000);
  assert.ok(size<1_000_000,'audio asset should stay compact for browser streaming');
 }
});
