import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Group,Vector3,Raycaster,Mesh} from 'three';
import {crossings,eastBridge,onReservoirBridge} from '../src/reservoir-bridge';
import {besideTrack,dam} from '../src/alem-da-rodovia';
import {horizonRoads} from '../src/horizon-roads';
import {interiorScenery} from '../src/interior-scenery';
import {deepWater,ground,groundOnRoute,height,contactSurface} from '../src/terrain';
import {blocked,overlapsHeight,type Obstacle} from '../src/obstacle';
import {roadPath} from '../src/navigation';
import {prepareTrafficCar} from '../src/traffic-car';
import {prepareTrafficTruck} from '../src/traffic-truck';
import {context} from './canvas-stub';

for(const span of crossings){
const {track,first,last,half}=span;
const at=(i:number,offset=0)=>besideTrack(track,i,offset);
test('continuous deck, parapets, GPS and both traffic lanes · '+(span===eastBridge?'Águas':'Horizonte'),()=>{
 (globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};
 const mid=at((first+last)>>1,4);
 assert.ok(height(mid.x,mid.z)<(span===eastBridge?dam.level:dam.level-.5));
 const group=new Group(),road=new Group(),hits:Obstacle[]=[],cells=new Set<string>();
 const build=horizonRoads(),props=interiorScenery();
 for(let i=first-24;i<=last+25;i++){
  const p=at(i),gx=Math.round(p.x/256),gz=Math.round(p.z/256),key=gx+','+gz;
  if(cells.has(key))continue;
  cells.add(key);
  for(const _ of props.build(gx,gz,group,hits)){}
  for(const _ of build(gx,gz,road,hits)){}
 }
 const ray=new Raycaster();
 road.updateMatrixWorld(true);
 const surfaces=road.children.filter(m=>m instanceof Mesh);
 for(let i=first-18;i<last+18;i++){
  for(const side of [-1,1]){
   const a=at(i,side*2.45),b=at(i+1,side*2.45);
   for(let k=0;k<8;k++){
    const x=a.x+(b.x-a.x)*k/8,z=a.z+(b.z-a.z)*k/8,y=ground(x,z);
    assert.equal(deepWater(x,z),false);
    assert.equal(contactSurface(x,z),'asfalto');
    assert.ok(Math.abs(y-groundOnRoute(x,z,track.id))<.001);
    assert.ok(!hits.some(o=>overlapsHeight(o,y,y+3.3)&&blocked(o,x,z,1.2)),'truck lane '+i);
    if(i<first||i>=last)continue;
    assert.ok(onReservoirBridge(x,z)&&y>dam.level+5);
    if(k===3){
     ray.set(new Vector3(x,100,z),new Vector3(0,-1,0));
     const hit=ray.intersectObjects(surfaces,false)[0];
     assert.ok(hit&&Math.abs(hit.point.y-y)<.002,'physical vs visual at '+i);
    }
   }
   if(i>=first&&i<last){
    const p=at(i,side*(half-.32)),y=ground(p.x,p.z);
    assert.ok(hits.some(o=>overlapsHeight(o,y,y+1)&&blocked(o,p.x,p.z,.18)),'parapet '+i);
   }
  }
 }
 const path=roadPath(at(first-12),at(last+12));
 assert.ok(path&&path.metres>400&&path.metres<600);
 const {lane}=JSON.parse(readFileSync('server/traffic-lanes.json','utf8'));
 const deck=lane.filter(([x,,z]:number[])=>span.contains(x,z));
 assert.ok(deck.length>120);
 for(const [x,y,z] of deck)assert.ok(Math.abs(y-ground(x,z))<.011);
});

}

test('car and tandem truck hubs follow uphill, downhill and crossfall, even at rest',async()=>{
 for(const [asset,prepare] of [['classic_muscle_car',prepareTrafficCar],['low_poly_truck',prepareTrafficTruck]] as const){
  const file=readFileSync('public/models/'+asset+'.glb');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'');
  const visual=prepare(scene).create(),group=new Group();
  group.add(visual.model);
  for(const grade of [-.23,0,.19])for(const yaw of [0,.72,Math.PI]){
   const s=Math.sin(yaw),c=Math.cos(yaw);
   const plane=(x:number,z:number)=>40+grade*(s*x+c*z)+.13*(c*x-s*z);
   group.position.set(0,40,0);group.rotation.set(0,yaw,0,'YXZ');
   for(let i=0;i<45;i++)visual.settle(group,12,1/60,plane);
   assert.ok(Math.abs(group.rotation.x+Math.atan(grade))<1e-5);
   assert.ok(Math.abs(group.rotation.z-Math.atan(.13*Math.cos(group.rotation.x)))<1e-5);
   assert.equal(group.rotation.y,yaw);
   for(const wheel of visual.wheels){
    const p=wheel.getWorldPosition(new Vector3());
    const gap=(p.y-plane(p.x,p.z))/Math.hypot(1,.13,grade);
    assert.ok(Math.abs(gap-(asset==='classic_muscle_car'?.2702:.4879))<.004,asset+' tyre '+gap);
   }
  }
 }
});
