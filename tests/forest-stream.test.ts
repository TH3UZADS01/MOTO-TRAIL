import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {forestFord,inForestFord,streamSection} from '../src/alem-da-rodovia';
import {forestStream} from '../src/forest-stream';
import {Ride} from '../src/riding';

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
