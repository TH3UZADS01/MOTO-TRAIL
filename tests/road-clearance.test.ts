import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {besideTrack} from '../src/alem-da-rodovia';
import {horizons} from '../src/map-layout';
import {fenceClear,horizonRoads} from '../src/horizon-roads';
import {railSpan} from '../src/interior-terrain';
import {ground,height,nearestRoute,plateau} from '../src/terrain';
import type {Obstacle} from '../src/obstacle';
import {context} from './canvas-stub';

test('Atalho do Pasto leaves the Vaqueiros intersection clear, including streamed collisions',()=>{
 const track=horizons.bypass.id==='atalho-pasto'?horizons.bypass:horizons.roads.find(t=>t.id==='atalho-pasto')!;
 const a=besideTrack(track,1227,track.width/2+9),b=besideTrack(track,1230,track.width/2+9);
 assert.equal(fenceClear(a,b),false);
 const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
 assert.equal(nearestRoute(mid.x,mid.z).track.id,'ramal-vaqueiros');
 (globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};
 const build=horizonRoads(),hits:Obstacle[]=[],origin=track.points[1227];
 for(const _ of build(Math.round(origin.x/256),Math.round(origin.z/256),new Group(),hits)){}
 assert.ok(hits.length>0);
 assert.ok(!hits.some(h=>Math.hypot(h.x-mid.x,h.z-mid.z)<.5));
});

test('the railway cut clears both wheel paths and shoulders on Caminho da Estação',()=>{
 const {x,z}=railSpan,n=nearestRoute(x,z);
 assert.equal(n.track.id,'via-da-estacao');
 assert.ok(ground(x,z)-height(x,z)>3);
 for(let i=n.index-12;i<=n.index+12;i++)for(const lateral of [-5,-2,0,2,5]){
  const p=besideTrack(n.track,i,lateral);
  assert.ok(Math.abs(height(p.x,p.z)-plateau(p.x,p.z))<.01);
 }
});
