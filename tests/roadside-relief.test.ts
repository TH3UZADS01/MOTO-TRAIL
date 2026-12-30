import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {tracks,interior} from '../src/map-layout';
import {besideTrack} from '../src/alem-da-rodovia';
import {shoulderWidth} from '../src/road-junctions';
import {STEP,terrainRelief,routes,pois} from '../src/terrain';
import {roadsideRelief} from '../src/roadside-relief';

test('every road and shoulder keeps the original terrain through bends and junctions',()=>{
 const checked=new Set<string>();
 for(const t of tracks)for(let i=0;i<t.points.length;i++){
  for(const side of [-1,0,1]){
   const p=besideTrack(t,i,side*(t.width/2+shoulderWidth));
   for(const dx of [0,STEP])for(const dz of [0,STEP]){
    const x=Math.floor(p.x/STEP)*STEP+dx,z=Math.floor(p.z/STEP)*STEP+dz,key=x+','+z;
    if(checked.has(key))continue;
    assert.equal(roadsideRelief(x,z,STEP),0,t.id+' '+key);
    checked.add(key);
   }
  }
 }
});

test('open verges dominate the valley and steep ridges remain on mountain passes and in the forest',()=>{
 let length=0,ridges=0,pass=0,peaks=0;
 for(const t of tracks)for(let i=1;i<t.points.length;i++){
  const ds=t.points[i].distanceTo(t.points[i-1]);
  for(const side of [-1,1]){
   const p=besideTrack(t,i,side*(t.width/2+shoulderWidth+99));
   const rise=terrainRelief(p.x,p.z);
   length+=ds;
   if(rise>12)ridges+=ds;
   if(t.id==='aguias-serra'){
    pass+=ds;
    if(rise>25)peaks+=ds;
   }
   if(t.id==='roca')assert.ok(rise<6,t.id+' '+i);
  }
 }
 // Include the preserved forest and passes in the network-wide budget.
 assert.ok(ridges<length/3);
 assert.ok(peaks>pass*.28);
 for(const side of [-1,1]){
  const peaks=interior.forest.points.filter((_,i)=>{
   const p=besideTrack(interior.forest,i,side*90);
   return terrainRelief(p.x,p.z)>35;
  });
  assert.ok(peaks.length>interior.forest.points.length*.5);
 }
});

// Original 3D survey and GPS edge grades from de52b3e.

test('the landscape preserves all surveyed routes, surfaces and discovery coordinates',()=>{
 const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 assert.equal(digest(routes),'d02f9b833e4c28aa0a7ceb744708f4e02b12bad860205297ec0f9a3e1100a8aa');
 assert.equal(digest(pois),'ea250798fdb00176399c129c1607649a43d512d949b4d446706418b901405173');
});
