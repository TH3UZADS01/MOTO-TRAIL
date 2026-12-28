import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Scene} from 'three';
import {forestFord,inForestFord,streamSection} from '../src/alem-da-rodovia';
import {forestStream} from '../src/forest-stream';
import {Ride} from '../src/riding';
import {inlandWater} from '../src/inland-water';
import {waterSurfaceAt,bridges,lakes,creekX} from '../src/terrain';
import {shoreline} from '../src/coast';
import {horizons,riverX,waterY} from '../src/map-layout';
import {basins,ford} from '../src/interior-terrain';
import {crossings} from '../src/reservoir-bridge';

test('water contact follows the sea, inland channels, ponds and reservoirs but excludes decks',()=>{
 assert.equal(waterSurfaceAt(shoreline(0)+3,0),0);
 assert.equal(waterSurfaceAt(shoreline(0)-5,0),undefined);
 assert.equal(waterSurfaceAt(riverX(200),200),waterY(200));
 const creek=horizons.creek;
 assert.equal(waterSurfaceAt(creekX(creek.z+100),creek.z+100),42);
 assert.equal(waterSurfaceAt(creek.x,creek.z),undefined);
 for(const b of bridges)assert.equal(waterSurfaceAt(b.x,b.z),undefined);
 for(const c of crossings){
  const p=c.track.points[Math.floor((c.first+c.last)/2)];
  assert.equal(waterSurfaceAt(p.x,p.z),undefined);
 }
 for(const l of lakes)assert.equal(waterSurfaceAt(l.x,l.z),12);
 for(const b of basins)assert.equal(waterSurfaceAt(b.x,b.z),b.level);
 assert.ok(waterSurfaceAt(ford.x,ford.z)!>0);
});

test('beach spray uses world coordinates and stops on dry sand',()=>{
 const water=inlandWater(),fx=forestStream(new Scene(),water),ride=new Ride();
 ride.x=shoreline(0)+3;ride.z=0;ride.heading=0;ride.contact();ride.speed=8;
 for(let i=0;i<4;i++)fx.update(ride,1/60,true);
 assert.ok(water.active.value&&fx.drops.count>0);
 assert.equal(water.rings.filter(w=>w.z<1&&Math.abs(w.x-ride.x)<.01).length,2);
 ride.x-=10;
 for(let i=0;i<70;i++)assert.equal(fx.update(ride,1/60,true),false);
 assert.equal(fx.drops.count,0);
 assert.ok(!water.active.value);
});

test('the stream follows both curved banks and stays shallow over the trail',()=>{
 const {mesh}=forestStream(new Scene()),v=mesh.geometry.attributes.position;
 const {x,z}=forestFord;
 for(let i=0;i<v.count;i++){
  const d=v.getZ(i),{center,radius}=streamSection(d);
  assert.ok(Number.isFinite(v.getY(i)));
  assert.ok(Math.abs(v.getX(i)-center)<=radius+1e-5);
  assert.equal(inForestFord(x+center,z+d),Math.abs(d)<31);
  assert.ok(!inForestFord(x+center+radius+.01,z+d));
 }
});

test('brake and throttle throw water up and behind a stationary bike from the rear tyre only',()=>{
 for(const heading of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  const fx=forestStream(new Scene()),ride=new Ride();
  ride.x=forestFord.x;ride.z=forestFord.z;ride.heading=heading;ride.contact();
  for(let i=0;i<10;i++){
   ride.step(1/60,1,1,0,[],false,0,true);
   fx.update(ride,1/60,true);
  }
  assert.equal(ride.speed,0);
  assert.ok(ride.burnoutSpeed>0&&fx.drops.count>0);
  const sx=Math.sin(heading),sz=Math.cos(heading),offset=ride.spec.wheelbase*.5*Math.cos(ride.pitch);
  const x=ride.x-offset*sx,z=ride.z-offset*sz,y=waterSurfaceAt(x,z)!;
  const matrix=new Matrix4();
  for(let i=0;i<fx.drops.count;i++){
   fx.drops.getMatrixAt(i,matrix);
   const [dx,dy,dz]=matrix.elements.slice(12,15);
   assert.ok(dy>y);
   assert.ok((dx-x)*sx+(dz-z)*sz<0);
  }
  ride.step(1/60,0,1,0,[],false,0,true);
  for(let i=0;i<70;i++)fx.update(ride,1/60,true);
  assert.equal(fx.drops.count,0);
 }
});

test('rear wheel spray requires water, ground contact and an active rider',()=>{
 const fx=forestStream(new Scene()),ride=new Ride();
 ride.burnoutSpeed=20;ride.heading=0;
 const tick=(riding:boolean)=>fx.update(ride,.1,riding);
 ride.x=shoreline(0)-5;ride.z=0;ride.contact();
 assert.equal(tick(true),false);
 ride.x=forestFord.x;ride.z=forestFord.z;ride.contact();
 assert.equal(tick(false),false);
 Object.defineProperty(ride,'rearWheelGrounded',{value:false});
 assert.equal(tick(true),false);
 assert.equal(fx.drops.count,0);
});

test('only moving grounded wheels disturb the stream and the wake fades after crossing',()=>{
 const fx=forestStream(new Scene()),ride=new Ride();
 ride.x=forestFord.x;ride.z=forestFord.z;ride.heading=Math.PI/2;ride.contact();
 const tick=()=>fx.update(ride,1/60,true);
 for(let i=0;i<60;i++)tick();
 assert.equal(fx.drops.count,0);
 ride.speed=9;
 for(let i=0;i<3;i++)tick();
 assert.ok(fx.drops.count>0);
 assert.equal(fx.rings.filter(w=>w.z<1).length,2);
 ride.x+=50;
 for(let i=0;i<75;i++)tick();
 assert.equal(fx.drops.count,0);
 assert.ok(fx.rings.every(w=>w.z>=1));
 ride.x=forestFord.x;
 Object.defineProperty(ride,'frontWheelGrounded',{value:false});
 for(let i=0;i<3;i++)tick();
 assert.equal(fx.rings.filter(w=>w.z<1).length,1);
});
