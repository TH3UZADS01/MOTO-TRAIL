import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {photos,photoSequence} from '../src/loading-photos';

test('every loading photo is a landscape PNG',()=>{
 for(const name of photos){
  const png=readFileSync(new URL('../public/'+name+'.png',import.meta.url));
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.ok(png.readUInt32BE(16)>png.readUInt32BE(20));
 }
});

test('loading cycles show every image once and avoid repeats across reloads',()=>{
 let previous='',history='';
 for(let cycle=0;cycle<4;cycle++){
  const seen=new Set<string>();
  for(let i=0;i<photos.length;i++){
   const shot=photoSequence(history,()=>i%2?0:.999)();
   assert.notEqual(shot.name,previous);
   previous=shot.name;
   history=shot.history;
   seen.add(shot.name);
  }
  assert.deepEqual(seen,new Set(photos));
 }
});

test('the opening shot and the next slide both use random selection',()=>{
 const draw=photoSequence('obsolete',()=>.999);
 assert.equal(draw().name,photos[photos.length-1]);
 assert.equal(draw().name,photos[photos.length-2]);
 assert.equal(photoSequence('',()=>0)().name,photos[0]);
});
