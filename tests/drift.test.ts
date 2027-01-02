import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Drift} from '../src/drift';
import {Ride} from '../src/riding';
import {TireParticles} from '../src/tire-particles';
import {Controller} from '../src/input';
import {AeroPostureControl,manualPosture} from '../src/aero-posture-control';
import {surfaces,type ContactSurface} from '../src/traction';
import {getVehicle,vehicles} from '../src/vehicles';

test('locking mid-corner keeps the path turning while the tail swings out, then rejoins smoothly',()=>{
 for(const surface of ['terra','cascalho','asfalto'] as const)
 for(const sign of [-1,1])for(const speed of [12,20]){
  const r=new Ride(()=>0);r.spec=getVehicle('africaTwin');
  r.sampleContact=()=>surface;r.softGround=surface!=='asfalto';
  r.heading=0;r.speed=speed;r.contact();
  const label=[surface,sign,speed].join(' ');
  const step=(held:boolean,steer=.75*sign)=>{
   const {x,z}=r;
   r.step(1/60,0,0,steer,[],false,0,true,false,0,held);
   // Measure the direction actually travelled, independently of chassis yaw.
   return sign*Math.atan2(r.x-x,r.z-z);
  };
  let last=0;
  for(let i=0;i<45;i++){r.speed=speed;last=step(false)}
  const entry=last;
  for(let i=0;i<24;i++){
   const course=step(true);
   assert.ok(course>last,label+' opened the bend at tick '+i);
   last=course;
  }
  assert.ok(last-entry>.10&&sign*r.heading-last>.06,label);
  assert.ok(r.speed>speed*.65&&r.speed<speed&&!r.fallen,label);
  let slip=Math.abs(r.drift.slip);
  for(let i=0;i<60;i++){
   const course=step(false,i<12?.75*sign:0);
   assert.ok(Math.abs(course-last)<.045,label+' snapped on release');
   assert.ok(Math.abs(r.drift.slip)<=slip+1e-7,label);
   slip=Math.abs(r.drift.slip);last=course;
  }
  assert.ok(!r.drift.active&&slip<.002,label);
 }
});

test('releasing during countersteer does not flick the rear through centre',()=>{
 for(const sign of [-1,1])for(const fps of [30,60,120]){
  const d=new Drift();
  for(let i=0;i<fps;i++)d.update(1/fps,true,16,sign,'terra',.7,1);
  for(let i=0;i<Math.round(.15*fps);i++)d.update(1/fps,true,16,-sign,'terra',.7,1);
  const start=d.slip;assert.ok(sign*start>0);
  for(let i=0;i<fps;i++){
   const before=d.slip,turn=-sign*.75/fps;
   d.update(1/fps,false,16,-sign,'terra',.7,1);
   assert.ok(sign*d.slip>=0&&Math.abs(d.slip)<=Math.abs(before));
   const course=d.chassisTurn(turn,before)-(d.slip-before);
   assert.ok(Math.abs(course-turn)<1e-8);
  }
  assert.ok(Math.abs(d.slip)<.002);
 }
});
test('rear lock tightens the turn progressively at lower speeds in either direction',()=>{
 for(const direction of [-1,1]){
  function curvature(speed:number,held:boolean){
   const r=new Ride();r.speed=speed;r.steer=.6*direction;
   const heading=r.heading,x=r.x,z=r.z;
   r.step(1/120,0,0,r.steer,[],false,0,true,false,0,held);
   return direction*(r.heading-heading)/Math.hypot(r.x-x,r.z-z);
  }
  const gains=[19,10,4].map(speed=>curvature(speed,true)/curvature(speed,false));
  assert.ok(gains[0]>1&&gains[1]>gains[0]&&gains[2]>gains[1]);
 }
});

test('locked rear steps out in a turn and recovers smoothly on release at different frame rates',()=>{
 for(const surface of Object.keys(surfaces) as ContactSurface[]){
  const peaks=[];
  for(const fps of [30,60,120]){
   const d=new Drift(),step=(held:boolean,steer:number)=>d.update(1/fps,held,12,steer,surface,surfaces[surface].lat,1);
   step(true,0);assert.ok(d.active);assert.equal(d.slip,0);
   for(let i=0;i<fps;i++)step(true,.8);
   const peak=d.slip;peaks.push(peak);assert.ok(peak>.06&&d.active);
   step(false,.8);assert.ok(!d.active&&d.slip>0&&d.slip<peak);
   for(let i=0;i<fps;i++)step(false,.8);
   assert.ok(d.slip<.002);
  }
  assert.ok(Math.max(...peaks)-Math.min(...peaks)<1e-6);
 }
});
test('held rear brake slows the bike under power and releases on the next physics step',()=>{
 const r=new Ride();r.speed=10;r.gear=2;r.contact=()=>{r.pitch=0};
 const step=(held:boolean,turn=0)=>r.step(1/60,1,0,turn,[],false,0,true,false,0,held);
 const initial=r.speed;
 // Release during the moving skid, before the stronger rear lock stops the bike.
 for(let i=0;i<15;i++)step(true,.45);
 assert.ok(r.drift.active&&r.brakeInput===1&&r.speed<initial&&r.drift.slip>.01);
 const slowed=r.speed;
 for(let i=0;i<30;i++){step(false);assert.ok(!r.drift.active&&r.brakeInput===0)}
 assert.ok(r.speed>slowed);
 r.speed=0;
 for(let i=0;i<30;i++){step(true);assert.equal(r.speed,0);assert.equal(r.burnoutSpeed,0)}
});
test('Simcade maps the held drift control to a smooth rear brake only while tucked',()=>{
 const ride=(standing=false)=>{
  const r=new Ride();r.speed=18;r.gear=2;r.contact=()=>{r.pitch=0};r.posture.standing=standing;return r;
 };
 const run=(r:Ride,brake:number,body:number,held:boolean,turn=.45,ticks=60)=>{
  for(let i=0;i<ticks;i++)r.step(1/60,0,brake,turn,[],false,body,true,false,0,held);
 };
 for(const standing of [false,true]){
  const r=ride(standing);run(r,0,0,true);
  assert.ok(r.drift.active&&r.drift.slip>.01);
 }
 const rearOnly=ride(),coasting=ride(),headingBefore=rearOnly.heading;
 run(rearOnly,0,1,true);run(coasting,0,1,false);
 assert.ok(!rearOnly.drift.active&&rearOnly.brakeInput>0);
 assert.ok(rearOnly.speed<coasting.speed&&rearOnly.heading!==headingBefore);
 const both=ride(),frontOnly=ride();
 run(both,.5,1,true);run(frontOnly,.5,1,false);
 assert.ok(both.speed<frontOnly.speed);
 const transition=ride();
 run(transition,0,1,true,0,30);assert.ok(!transition.drift.active);
 transition.step(1/60,0,0,.45,[],false,0,true,false,0,true);
 assert.ok(!transition.drift.active);
 run(transition,0,0,true,.45,29);assert.ok(transition.drift.active);
 run(transition,0,1,true,0,30);assert.ok(!transition.drift.active);
});
test('gamepad forward posture input selects Simcade rear braking without changing its bindings',()=>{
 const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
 buttons[11].pressed=true;
 const pad={id:'test',mapping:'standard',connected:true,axes:[0,-1,0,0],buttons} as unknown as Gamepad;
 const input=new Controller().poll(.1,1,[pad],10);
 assert.ok(input.drift&&input.body>0);
 const control=new AeroPostureControl();
 assert.equal(control.update('toggle',input.body,input.body,false).bodyInput,1);
 assert.equal(control.update('toggle',input.body,input.body,false).bodyInput,1);
 control.update('toggle',0,0,false);
 assert.equal(control.update('toggle',input.body,input.body,false).bodyInput,0);
 const r=new Ride();r.speed=12;
 r.step(1/60,0,0,0,[],false,input.body,true,false,0,input.drift);
 assert.equal(r.drift.active,false);assert.ok(r.brakeInput>0);
});
test('CBS adds capped rear braking without activating drift',()=>{
 for(const spec of vehicles)for(const turn of [0,.4]){
  const make=(cbs:boolean)=>{
   const r=new Ride();r.spec=getVehicle(spec.id);r.speed=18;r.contact=()=>{r.pitch=0};
   for(let i=0;i<30;i++)r.step(1/60,0,.5,turn,[],false,0,true,false,0,false,cbs);
   return r;
  };
  const frontOnly=make(false),combined=make(true);
  assert.ok(combined.speed<frontOnly.speed,`${spec.id} turn=${turn}`);
  if(turn){
   assert.ok(Math.abs(combined.heading)>0);
   if(spec.id==='saveiro')assert.equal(combined.lean,0);
   else assert.ok(Math.abs(combined.lean)>0);
  }
  assert.equal(combined.drift.active,false);
 }
 const partial=(cbs:boolean)=>{
  const r=new Ride();
  r.step(1/60,0,.4,0,[],false,0,true,false,0,false,cbs);
  return r.brakeInput;
 };
 assert.ok(Math.abs(partial(true)/partial(false)-1.3)<1e-10);
});
test('CBS and the dedicated rear command do not double-count braking or cancel intentional drift',()=>{
 const seated=(cbs:boolean)=>{
  const r=new Ride();r.speed=15;
  for(let i=0;i<30;i++)r.step(1/60,0,.5,.5,[],false,0,true,false,0,true,cbs);
  return r;
 };
 const driftWithCbs=seated(true),driftWithoutCbs=seated(false);
 assert.ok(driftWithCbs.drift.active&&driftWithCbs.drift.slip>0);
 assert.equal(driftWithCbs.speed,driftWithoutCbs.speed);
 const tucked=new Ride();tucked.speed=15;
 for(let i=0;i<60;i++)tucked.step(1/60,0,.5,0,[],false,1,true,false,0,true,true);
 assert.equal(tucked.drift.active,false);
 assert.ok(Math.abs(tucked.brakeInput-.8)<1e-8);
});
test('toggle requires full forward stick travel and a release between pushes',()=>{
 const axes=[0,0,0,0];
 const pad={id:'test',mapping:'standard',connected:true,axes,buttons:[]} as unknown as Gamepad;
 const controller=new Controller(),control=new AeroPostureControl();
 function frame(forward:number){
  axes[1]=-forward;
  const {body}=controller.poll(.12,1.8,[pad]);
  return control.update('toggle',body,manualPosture('toggle',body),false).bodyInput;
 }
 for(const value of [.2,.8,.999,0,.999])assert.equal(frame(value),0);
 for(const value of [1,.999,1,.6,.1,.9,.999])assert.equal(frame(value),1);
 for(const value of [1,.97,1,.5,0,.99])assert.equal(frame(value),0);
 assert.equal(frame(1),1);
 assert.equal(new AeroPostureControl().update('hold',.45,.45,false).bodyInput,.45);
});

test('aerodynamic posture hold and toggle modes use press edges and low-speed lockout',()=>{
 const hold=new AeroPostureControl();
 assert.equal(hold.update('hold',1,1,false).bodyInput,1);
 assert.equal(hold.update('hold',1,1,true).bodyInput,0);
 assert.equal(hold.update('hold',1,1,false).bodyInput,0);
 hold.update('hold',0,0,false);
 assert.equal(hold.update('hold',1,1,false).bodyInput,1);
 const toggle=new AeroPostureControl();
 assert.equal(toggle.update('toggle',1,1,false).bodyInput,1);
 assert.equal(toggle.update('toggle',1,1,false).bodyInput,1);
 assert.equal(toggle.update('toggle',-1,-1,false).bodyInput,-1);
 assert.equal(toggle.update('toggle',0,0,false).bodyInput,1);
 assert.equal(toggle.update('toggle',0,0,false).bodyInput,1);
 assert.equal(toggle.update('toggle',1,1,false).bodyInput,0);
 toggle.update('toggle',0,0,false);
 assert.equal(toggle.update('toggle',1,1,false).bodyInput,1);
 assert.equal(toggle.update('toggle',0,0,true).bodyInput,0);
 assert.equal(toggle.update('toggle',0,0,false).bodyInput,0);
 assert.equal(toggle.update('toggle',1,1,false).bodyInput,1);
 assert.equal(toggle.update('toggle',1,1,false,false).bodyInput,0);
 const automatic=new AeroPostureControl();
 assert.equal(automatic.update('toggle',0,1,false).bodyInput,1);
 assert.equal(automatic.update('toggle',0,1,true).bodyInput,0);
 assert.equal(automatic.update('toggle',0,1,false).bodyInput,0);
 automatic.update('toggle',0,0,false);
 assert.equal(automatic.update('toggle',1,1,false).bodyInput,1);
});
test('low-speed tuck cancellation keeps contextual rear braking until its button is released',()=>{
 const r=new Ride();r.speed=20/3.6;
 r.step(1/60,0,1,0,[],false,0,true,false,0,true,false,true);
 assert.equal(r.drift.active,false);assert.ok(r.brakeInput>0);
 for(let i=0;i<30;i++)r.step(1/60,0,0,.5,[],false,0,true,false,0,true,false,true);
 assert.equal(r.drift.active,false);
 r.step(1/60,0,0,.5,[],false,0,true,false,0,false,false,false);
 assert.equal(r.drift.active,false);
});
test('drift uses the free stick click while held for every posture binding',()=>{
 for(const posture of [8,10,11]){
  const c=new Controller(),buttons=Array.from({length:17},()=>({pressed:false,value:0}));
  const pad={id:'test',mapping:'standard',connected:true,axes:[],buttons} as unknown as Gamepad;
  buttons[posture===11?10:11].pressed=true;
  const input=c.poll(.1,1,[pad],posture);assert.ok(input.drift&&!input.posture);
  assert.equal(c.poll(.1,1,[pad],posture).drift,true);
  buttons[posture===11?10:11].pressed=false;assert.equal(c.poll(.1,1,[pad],posture).drift,false);
  buttons[posture].pressed=true;assert.equal(c.poll(.1,1,[pad],posture).posture,true);
 }
});
test('the service brake slows the bike without initiating drift',()=>{
 const r=new Ride();r.speed=18;
 for(let i=0;i<90;i++)r.step(1/60,0,1,.5,[]);
 assert.ok(r.speed<18);assert.equal(r.drift.slip,0);
 for(let i=0;i<180;i++)r.step(1/60,0,1,0,[]);
 assert.equal(r.speed,0);assert.equal(r.pushing,false);
});
test('front shimmy is bounded on dirt and gravel across the speed range',()=>{
 const r=new Ride();
 function peak(kmh:number,surface:ContactSurface){
  r.suspension.step(1/60,getVehicle('twister'),0,0,0,0,0);
  r.instability.reset();let peak=0;
  for(let i=0;i<240;i++){
   r.instability.step(1/60,getVehicle('twister'),kmh/3.6,r.suspension,r.frontContact,r.equipment,0,0,0,0,0,1,surface);
   peak=Math.max(peak,Math.abs(r.instability.shimmy));assert.equal(r.instability.physicalAngle,0);
  }
  return peak;
 }
 const [slow,onset,mid,fast,limit]=[10,25,40,60,80].map(v=>peak(v,'terra'));
 assert.equal(slow,0);assert.ok(onset>=0&&onset<.001&&mid>.0015&&fast>mid&&limit<=.012,JSON.stringify({slow,onset,mid,fast,limit}));
 assert.ok(peak(60,'cascalho')>fast);
 for(const surface of ['asfalto','grama'] as const)assert.equal(peak(80,surface),0);
});
test('locked rear emits bounded white smoke on asphalt and lets it fade after release',()=>{
 const scene=new T.Scene(),wheel=new T.Object3D();wheel.position.y=.3;scene.add(wheel);const p=new TireParticles(scene,()=>.5);
 p.update('asfalto',15,wheel,0,.1,true);assert.ok(p.count>0&&p.count<=96);
 const colors=p.points.geometry.getAttribute('particleColor');assert.ok(colors.getX(0)>.7);assert.equal(colors.getX(0),colors.getY(0));assert.equal(colors.getX(0),colors.getZ(0));
 p.update('asfalto',15,wheel,0,.1,false);assert.ok(p.count>0);
 for(let i=0;i<30;i++)p.update('asfalto',0,wheel,0,.1,false);
 assert.equal(p.count,0);p.dispose();
});

