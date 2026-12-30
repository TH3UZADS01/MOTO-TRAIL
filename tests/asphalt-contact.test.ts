import test from 'node:test';
import assert from 'node:assert/strict';
import {distances} from '../src/asphalt';
import {asphaltContact} from '../src/asphalt-contact';
import {routes} from '../src/terrain';
import {Ride} from '../src/riding';

function roadPoint(station:number,side:number){
 const road=routes.find(t=>t.id==='main')!,s=distances(road);
 const i=s.findIndex(d=>d>station)-1;
 const a=road.points[i],b=road.points[i+1],dir=b.clone().sub(a);
 dir.y=0;dir.normalize();
 const p=a.clone().lerp(b,(station-s[i])/(s[i+1]-s[i]));
 return {x:p.x+side*dir.z,z:p.z-side*dir.x,dir};
}

test('a fast tyre crosses a hole between samples, but the opposite lane stays smooth',()=>{
 for(const sign of [1,-1]){
  const {x,z,dir}=roadPoint(221.4+.8*sign,1.488);
  assert.ok(Math.abs(asphaltContact(x,z,0,0,0))<1e-6);
  assert.ok(asphaltContact(x,z,0,dir.x*1.6*sign,dir.z*1.6*sign)<-.005);
 }
 const other=roadPoint(221.4,-1.488);
 assert.ok(Math.abs(asphaltContact(other.x,other.z,0,0,0))<1e-6);
});

test('the fork dips first, the rear follows and both settle without a jump',()=>{
 const r=new Ride(()=>0),{x,z,dir}=roadPoint(221.4,1.488);
 r.x=x-2*dir.x;r.z=z-2*dir.z;r.heading=Math.atan2(dir.x,dir.z);
 r.sampleContact=()=>'asfalto';
 r.gear=2;r.contact();
 const front:number[]=[],rear:number[]=[];
 for(let i=0;i<60;i++){
  r.speed=12;r.step(1/60,0,0,0,[]);
  assert.ok(!r.fallen&&!r.airborne);
  // Subtract slow compression from engine braking and load transfer.
  const {front:f,rear:b}=r.suspension;
  front.push(f.travel-f.compression);rear.push(b.travel-b.compression);
 }
 for(const axle of [front,rear]){
  assert.ok(Math.min(...axle)<-.006&&Math.min(...axle)>=-.025);
  assert.ok(Math.max(...axle)>.001&&Math.max(...axle)<.015);
  assert.ok(Math.abs(axle.at(-1)!)<.001);
 }
 const peak=(a:number[])=>a.indexOf(Math.min(...a));
 assert.ok(Math.abs((peak(rear)-peak(front))*.2-r.spec.wheelbase)<.3);
});
