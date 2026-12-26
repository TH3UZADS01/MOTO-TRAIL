import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {interior,places} from '../src/map-layout';
import {forestFord,footbridge,inForestFord} from '../src/alem-da-rodovia';
import {contactSurface,deepWater,ground,height,pavementLift,terrain} from '../src/terrain';
import {horizonRoads} from '../src/horizon-roads';
import {interiorScenery} from '../src/interior-scenery';
import {blocked,type Obstacle} from '../src/obstacle';
import {Ride} from '../src/riding';
import {roadGrime} from '../src/bike-dirt';
import {ExplorationProgress} from '../src/exploration';
import {freightPath,roadPath} from '../src/navigation';
import {context} from './canvas-stub';
(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};

const {forest,forestSite}=interior,points=forest.points;
const start=points[0],end=points.at(-1)!;
const cells=new Map<string,[number,number]>();
for(const p of points){
 const x=Math.round(p.x/256),z=Math.round(p.z/256);
 cells.set(x+','+z,[x,z]);
}

test('forest route follows adjacent chunk seams and has a clear lane in both directions',()=>{
 const build=horizonRoads(),props=interiorScenery(),hits:Obstacle[]=[];
 const borders=new Map<string,number>();let repeated=0;
 for(const [x,z] of cells.values()){
  const group=new Group(),near=new Group();
  for(const _ of build(x,z,group,hits)){}
  for(const _ of props.build(x,z,group,hits,near)){}
  const tile=terrain(x*256,z*256),v=tile.geometry.attributes.position;
  for(let i=0;i<v.count;i++){
   if(i%33!==0&&i%33!==32&&i>=33&&i<v.count-33)continue;
   const key=v.getX(i)+','+v.getZ(i);
   if(borders.has(key)){assert.equal(v.getY(i),borders.get(key));repeated++}
   borders.set(key,v.getY(i));
  }
  tile.geometry.dispose();tile.material.dispose();
 }
 assert.ok(repeated>500);
 // Check actual colliders at the verge as well as clearance down the centre.
 const debris=hits.filter(o=>o.halfZ!==undefined&&o.halfZ<.72&&
  points.some(p=>(p.x-o.x)**2+(p.z-o.z)**2<2.5**2)&&blocked(o,o.x,o.z,.1));
 assert.ok(debris.filter(({halfX=0,halfZ=0})=>halfX>=.89&&halfZ<.22).length>20,'fallen logs');
 assert.ok(debris.filter(({halfX=0,halfZ=0})=>halfX>.26&&halfX<.6&&halfZ>.31).length>50,'rocks');
 const surfaces=new Set<string>();
 for(const path of [points,points.slice().reverse()]){
  let previous=ground(path[0].x,path[0].z);
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],step=a.distanceTo(b)/5;
   for(let j=1;j<=5;j++){
    const x=a.x+(b.x-a.x)*j/5,z=a.z+(b.z-a.z)*j/5,y=ground(x,z);
    assert.ok(Number.isFinite(y)&&Math.abs(y-previous)<step*.24,'grade '+i+' '+x+','+z);
    assert.ok(!deepWater(x,z));
    assert.ok(!hits.some(o=>blocked(o,x,z,.66)),'blocked '+x+','+z);
    surfaces.add(contactSurface(x,z));
    previous=y;
   }
  }
  // Drive the physical bike at a controlled touring speed. Only heading and
  // speed are guided. Translation, collisions and suspension stay in Ride.
  const bike=new Ride();
  bike.x=path[0].x;bike.z=path[0].z;
  bike.heading=Math.atan2(path[1].x-bike.x,path[1].z-bike.z);bike.contact();
  let maxGap=0;
  for(const p of path.slice(1)){
   const near=hits.filter(o=>Math.hypot(o.x-p.x,o.z-p.z)<o.r+12);
   for(let n=0;Math.hypot(p.x-bike.x,p.z-bike.z)>.25;n++){
    assert.ok(n<75,'stuck '+p.x+','+p.z);
    bike.heading=Math.atan2(p.x-bike.x,p.z-bike.z);
    bike.speed=8;
    bike.step(1/60,0,0,0,near);
    assert.ok(!bike.fallen);
    maxGap=Math.max(maxGap,Math.abs(bike.y-ground(bike.x,bike.z)));
   }
  }
  assert.ok(maxGap<.35&&bike.distance>5000);
 }
 for(const material of ['terra','lama','cascalho'])assert.ok(surfaces.has(material));
});

test('a coasting bike crosses the stream and raised deck both ways without a fall',()=>{
 assert.ok(height(footbridge.x,footbridge.z)<footbridge.level-1);
 assert.equal(ground(footbridge.x,footbridge.z),footbridge.level+pavementLift);
 for(const side of [-1,1])for(const site of [forestFord,footbridge]){
  const ride=new Ride();
  ride.x=site.x-11*side;ride.z=site.z;ride.heading=side*Math.PI/2;ride.speed=9;ride.contact();
  let wet=0,enter=0,exit=0;
  for(let i=0;i<360&&(ride.x-site.x)*side<11;i++){
   const before=ride.distance;
   ride.step(1/60,0,0,0,[]);
   if(inForestFord(ride.x,ride.z)){
    enter ||= ride.speed;exit=ride.speed;
    wet+=roadGrime(ride.sampleContact(ride.x,ride.z),1,ride.distance-before).bike;
   }
   assert.ok(!ride.fallen&&Math.abs(ride.y-ground(ride.x,ride.z))<.3);
  }
  assert.ok((ride.x-site.x)*side>=11);
  if(site===forestFord)assert.ok(wet>0&&exit<enter);
 }
});

test('bridge discovery persists and unlocks a shortcut without repricing freight',()=>{
 let raw:string|null=null;
 const storage={getItem:()=>raw,setItem:(_:string,v:string)=>{raw=v}};
 const progress=new ExplorationProgress(places,storage);
 progress.addServices([forestSite]);
 progress.visit(start.x,start.z);
 assert.ok(!progress.known(forestSite));
 const old=roadPath(start,end,'curta',false)!;
 assert.equal(freightPath(start,end)!.metres,old.metres);
 progress.visit(footbridge.x-25,footbridge.z);
 assert.ok(!progress.known(forestSite));
 progress.visit(footbridge.x-23,footbridge.z);
 const restored=new ExplorationProgress(places,storage);
 restored.addServices([forestSite]);
 assert.ok(restored.known(forestSite));
 assert.equal(restored.discoveredCount,0);
 const route=roadPath(start,end,'curta',progress.known(forestSite))!;
 assert.ok(route.metres<old.metres);
 assert.ok(route.points.some(p=>p.x===forestFord.x&&p.z===forestFord.z));
});
