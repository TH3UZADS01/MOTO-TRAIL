import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {VerticalPhysics} from '../src/vertical-physics';
import {getVehicle,type VehicleId} from '../src/vehicles';
import {reservoirBridge} from '../src/reservoir-bridge';
import {besideTrack} from '../src/alem-da-rodovia';
import {ground} from '../src/terrain';

test('an abrupt descent permits a short front drop, then both supports settle at 30/60/120 fps',()=>{
 const base=getVehicle('africaTwin').wheelbase,road=(_x:number,z:number)=>-.24*Math.max(0,z);
 for(const fps of [30,60,120]){
  const p=new VerticalPhysics();p.align(0,0,base);
  let release=0,highest=0,z=-1;
  for(let f=0;f<fps*3;f++){
   const next=z+7.2/fps;
   p.step(1/fps,0,z,0,next,0,base,0,'simcade',road);z=next;
   if(!p.frontWheelContact)release+=1/fps;
   const gap=p.y+Math.sin(p.pitch)*base/2-road(0,z+Math.cos(p.pitch)*base/2);
   highest=Math.max(highest,gap);
   assert.ok(gap>-.005);
  }
  assert.ok(release>.1&&release<.4&&highest<.15);
  assert.ok(p.frontWheelContact&&p.rearWheelContact&&Math.abs(p.pitch-Math.atan(-.24))<1e-5);
 }
});

function motorcycle(id:VehicleId,grade:number,speed:number){
 const r=new Ride((x,z)=>grade*(z+8000)+.10*(x+17800)+64);
 r.x=-17800;r.z=-8000;r.heading=0;r.spec=getVehicle(id);
 r.sampleContact=()=> 'asfalto';
 r.gear=speed>15?4:speed>6?2:1;r.speed=speed;
 r.setHandlingMode('simcade');r.contact();
 return r;
}
function run(r:Ride,gas:number,brake:number,turn=0,ticks=120){
 for(let i=0;i<ticks;i++){
  r.step(1/60,gas,brake,turn,[],false,0,true,true);
  assert.ok(Number.isFinite(r.y+r.pitch+r.speed)&&!r.fallen);
 }
 return r;
}
test('grade affects takeoff, coast, braking and restart without replacing rider lean',()=>{
 const speeds:number[]=[];
 for(const id of ['pop','sahara','africaTwin'] as const){
  const start=run(motorcycle(id,.14,0),1,0);
  assert.ok(start.speed>0&&start.speed<run(motorcycle(id,0,0),1,0).speed,id);
  assert.ok(start.suspension.loadShift>0);
  speeds.push(start.speed);
  assert.ok(run(motorcycle(id,.14,20),0,0).speed<20);
  const coast=run(motorcycle(id,-.14,7),0,0);
  assert.ok(coast.speed>7&&run(motorcycle(id,-.14,7),1,0).speed>coast.speed);
  const stop=run(motorcycle(id,-.14,12),0,.75);
  assert.ok(stop.speed<8&&stop.suspension.loadShift<0&&stop.suspension.front.compression>0);
  const restart=run(motorcycle(id,.14,5),0,1);
  assert.equal(restart.speed,0);
  assert.ok(run(restart,1,0).speed>0);
  const turn=run(motorcycle(id,.08,9),.2,0,.23,45);
  assert.ok(Math.abs(turn.heading)>.01&&Math.abs(turn.terrainBank)>.001);
  assert.ok(Math.abs(turn.lean)>.001&&turn.visualLean!==turn.lean);
 }
 assert.ok(speeds[0]<speeds[1]&&speeds[1]<speeds[2]);
});

test('both directions of the curved reservoir crossing keep the axles supported on the deck',()=>{
 const {track,first,last}=reservoirBridge;
 for(const dir of [1,-1])for(const id of ['pop','africaTwin'] as const){
  const wheelbase=getVehicle(id).wheelbase,b=new VerticalPhysics();
  const start=dir>0?first-14:last+14,end=dir>0?last+14:first-14;
  let a=besideTrack(track,start,-dir*2.5);
  const dx=dir*Math.sin(a.angle)*wheelbase/2,dz=dir*Math.cos(a.angle)*wheelbase/2;
  b.align(ground(a.x+dx,a.z+dz),ground(a.x-dx,a.z-dz),wheelbase);
  for(let i=start;i!==end;i+=dir){
   const q=besideTrack(track,i+dir,-dir*2.5),heading=Math.atan2(q.x-a.x,q.z-a.z);
   const steps=Math.ceil(Math.hypot(q.x-a.x,q.z-a.z)*60/14);
   for(let j=0;j<steps;j++){
    const x=(q.x-a.x)/steps,z=(q.z-a.z)/steps;
    b.step(1/60,a.x+x*j,a.z+z*j,a.x+x*(j+1),a.z+z*(j+1),heading,wheelbase,0,'simcade',ground);
    if(i>first+1&&i<last-1)assert.ok(b.frontWheelContact&&b.rearWheelContact&&Math.abs(b.pitch)<.0001);
    assert.ok(b.y>50.7&&b.landingImpact<1,id+' at '+i);
   }
   a=q;
  }
 }
});
