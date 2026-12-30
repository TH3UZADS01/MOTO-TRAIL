import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DirtStrip,waterAt} from '../src/dirt-strip';
import {tracks} from '../src/map-layout';
import {roadBed} from '../src/terrain';
import {WheelContact} from '../src/traction';
import {besideTrack} from '../src/alem-da-rodovia';

const road=tracks.find(t=>t.id==='vale-milho')!;
test('ruts preserve the surveyed edges and join across cell boundaries',()=>{
 function segment(i:number){
  const strip=new DirtStrip(1),group=new T.Group();
  strip.append(road,i,.102);
  strip.addTo(group,new T.MeshStandardMaterial());
  return (group.children[0] as T.Mesh).geometry;
 }
 const a=segment(1100),b=segment(1101);
 const position=a.attributes.position,profile=a.attributes.profile;
 const count=position.count/4;
 for(let k=0;k<count;k++){
  const p=new T.Vector3().fromBufferAttribute(position,position.count-count+k);
  assert.ok(p.equals(new T.Vector3().fromBufferAttribute(b.attributes.position,k)));
  const u=profile.getX(k),q=besideTrack(road,1100,u*road.width/2);
  assert.ok(Math.hypot(q.x-position.getX(k),q.z-position.getZ(k))<.004);
  const h=position.getY(k)-roadBed(q.x,q.z);
  if(Math.abs(Math.abs(u)-.41)<.01)assert.ok(h<.095);
  if(u===0)assert.ok(h>.12);
 }
});

test('standing water retreats as the road dries and avoids asphalt',()=>{
 let full=0,partial=0;
 for(let i=1100;i<1140;i++){
  const p=besideTrack(road,i,.41*road.width/2);
  assert.equal(waterAt(p.x,p.z,0),0);
  full+=waterAt(p.x,p.z,1);
  partial+=waterAt(p.x,p.z,.64);
 }
 assert.ok(full>partial&&partial>0);
 const p=tracks[0].points[100];
 assert.equal(waterAt(p.x,p.z,1),0);
});

test('a full puddle only reduces wet dirt grip slightly',()=>{
 function grip(water:number,surface:'asfalto'|'terra'){
  const wheel=new WheelContact();
  wheel.wetness=1;wheel.puddle=water;
  for(let i=0;i<90;i++)wheel.update(1/60,surface,'original',1,800,0,0,10);
  return wheel.lateralGrip;
 }
 const ratio=grip(1,'terra')/grip(0,'terra');
 assert.ok(ratio>.92&&ratio<.94);
 assert.equal(grip(1,'asfalto'),grip(0,'asfalto'));
});
