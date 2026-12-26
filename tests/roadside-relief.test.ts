import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks,interior} from '../src/map-layout';
import {besideTrack} from '../src/alem-da-rodovia';
import {shoulderWidth} from '../src/road-junctions';
import {STEP,terrainRelief} from '../src/terrain';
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

test('most road kilometres have drainage and ridges and the forest runs between mountains',()=>{
 let length=0,ridges=0,ditches=0;
 for(const t of tracks)for(let i=1;i<t.points.length;i++){
  const ds=t.points[i].distanceTo(t.points[i-1]);
  for(const side of [-1,1]){
   const sample=(d:number)=>{
    const p=besideTrack(t,i,side*(t.width/2+shoulderWidth+d));
    return terrainRelief(p.x,p.z);
   };
   length+=ds;
   if(sample(21)<-.35)ditches+=ds;
   if(sample(99)>12)ridges+=ds;
  }
 }
 console.log({ridges:ridges/length,ditches:ditches/length});
 assert.ok(ridges>length*.5&&ditches>length*.5);
 for(const side of [-1,1]){
  const peaks=interior.forest.points.filter((_,i)=>{
   const p=besideTrack(interior.forest,i,side*90);
   return terrainRelief(p.x,p.z)>35;
  });
  assert.ok(peaks.length>interior.forest.points.length*.5);
 }
});
