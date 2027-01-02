import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WheelContact,surfaces,type ContactSurface} from '../src/traction';
import {BRAKING_TUNING,Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';
import {routes,contactSurface} from '../src/terrain';
import {shoreline} from '../src/coast';
import {villages} from '../src/map-layout';

function brakeRide(bike='pop',surface:ContactSurface='asfalto',speedKmh=60,pitch?:number){
 // Preserve the surveyed starting road and direction for distance calibration.
 // Only the grade comparisons supply an artificial plane (including pitch 0).
 // Both tyres must sample the requested slope on every substep. Overriding
 // contact() after construction only replaces the spawn/reset operation.
 const ride=pitch===undefined?new Ride():new Ride((_x,z)=>Math.tan(pitch)*z);
 ride.spec=vehicles.find(spec=>spec.id===bike)!;ride.engine.stop();
 ride.x=-310;ride.speed=speedKmh/3.6;ride.sampleContact=()=>surface;
 if(pitch!==undefined){ride.z=0;ride.heading=0;ride.contact()}
 return ride;
}
function pipelineRide(surface:ContactSurface='asfalto',speedKmh=60,bike='sahara'){
 const ride=new Ride();ride.spec=vehicles.find(spec=>spec.id===bike)!;ride.engine.stop();
 ride.x=-310;ride.z=0;ride.heading=0;ride.speed=speedKmh/3.6;ride.sampleContact=()=>surface;ride.setBrakingDiagnostics(true);
 return ride;
}
function travelWithBrake(ride:Ride,seconds:number,fps=60,brake=1,turn=0){
 let distance=0,steps=0,previousX=ride.x,previousZ=ride.z;
 while(steps<seconds*fps&&ride.speed>.01&&!ride.fallen){
  ride.step(1/fps,0,brake,turn,[]);
  distance+=Math.hypot(ride.x-previousX,ride.z-previousZ);previousX=ride.x;previousZ=ride.z;steps++;
 }
 return {distance,seconds:steps/fps,speed:ride.speed};
}
function advancePipeline(ride:Ride,seconds:number,brake:number,turn:number,throttle=0){
 let steps=0;
 while(steps<seconds*60&&ride.speed>.01&&!ride.fallen){ride.step(1/60,throttle,brake,turn,[]);steps++}
 return {seconds:steps/60,speed:ride.speed,fallen:ride.fallen};
}

test('modulated braking preserves steering and avoids wheel lock across the fleet',()=>{
 for(const spec of vehicles)for(const kind of ['asfalto','terra'] as const){
  const r=new Ride();r.spec=spec;
  r.sampleContact=()=>kind;r.contact=()=>{r.pitch=0};
  r.gear=Math.min(3,spec.gears);r.speed=16;r.heading=0;
  const {x,z}=r;
  for(let i=0;i<60;i++){
   r.x=x;r.z=z;r.step(1/60,0,kind==='terra'?.55:1,.4,[],false,0,false);
   assert.ok(Math.abs(r.frontContact.slipRatio)<.2,`${spec.id} front ${kind}`);
   assert.ok(Math.abs(r.rearContact.slipRatio)<.4,`${spec.id} rear ${kind}`);
   assert.equal(r.drift.active,false);
  }
  assert.ok(r.speed<14,`${spec.id} braking ${kind}`);
  assert.ok(r.heading>.015,`${spec.id} steering ${kind}`);
  assert.equal(r.fallen,false);
 }
});

test('simcade braking gains strength and simcade lateral grip recovers faster',()=>{
 for(const spec of vehicles){
  const r=new Ride();r.spec=spec;
  r.sampleContact=()=> 'asfalto';r.contact=()=>{r.pitch=0};
  r.gear=Math.min(3,spec.gears);r.speed=16;r.heading=0;
  for(let i=0;i<60;i++)r.step(1/60,0,1,.2,[]);
  assert.ok(r.speed<12,`${spec.id} strong service braking ${r.speed}`);
  assert.equal(r.fallen,false);
 }
 const wheel=new WheelContact();
 for(let i=0;i<120;i++)wheel.update(1/60,'asfalto','original',1,900,0,700,12);
 assert.ok(Math.abs(wheel.lateralGrip-surfaces.asfalto.lat*1.12)<1e-6);
 const slip=Math.abs(wheel.lateralSlip);
 assert.ok(slip>0);
 for(let i=0;i<30;i++)wheel.update(1/60,'asfalto','original',1,900,0,0,12);
 assert.ok(Math.abs(wheel.lateralSlip)<slip*.002);
});

test('Simcade stopping distances remain within the asphalt calibration bands',()=>{
 const bands=[[8,12],[16,23],[29,41],[45,62]] as const;
 [40,60,80,100].forEach((speed,index)=>{
  const result=travelWithBrake(brakeRide('pop','asfalto',speed),10);
  const [minimum,maximum]=bands[index];
  assert.ok(result.distance>=minimum&&result.distance<=maximum,`${speed} km/h: ${result.distance.toFixed(1)} m`);
 });
});

test('Simcade uses direct configured braking without suppressing steering or lean',()=>{
 assert.equal(BRAKING_TUNING.deceleration,7.5);
 const runs=[-1,0,1].map(turn=>{
  const ride=pipelineRide('asfalto',60);
  ride.step(1/60,0,1,turn,[]);
  return ride;
 });
 const forces=runs.map(ride=>ride.brakingDiagnostics!.appliedLongitudinalForce);
 assert.ok(Math.max(...forces)-Math.min(...forces)<1e-8,`braking changed with steering: ${forces.join(', ')}`);
 const noBrake=pipelineRide('asfalto',60);
 noBrake.step(1/60,0,0,1,[]);
 assert.equal(runs[2].steer,noBrake.steer,`brake input changed steering response`);
 assert.ok(runs[0].steer<0&&runs[2].steer>0);
 assert.ok(runs[0].lean>0&&runs[2].lean<0,`lean did not follow turn direction`);
 assert.ok(runs[0].brakingDiagnostics!.appliedLongitudinalForce>0);
 const grades=[-.15,0,.15].map(pitch=>{
  const ride=brakeRide('sahara','asfalto',60,pitch);
  ride.setBrakingDiagnostics(true);
  ride.step(1/60,0,1,0,[]);
  return ride.brakingDiagnostics!.appliedLongitudinalForce;
 });
 assert.ok(Math.max(...grades)-Math.min(...grades)<1e-8,`braking changed with road grade`);
});

test('brake-only deceleration matches the applied force in a straight and both turns',()=>{
 for(const surface of Object.keys(surfaces) as ContactSurface[])for(const turn of [-1,0,1]){
   const coast=pipelineRide(surface,60,'sahara'),braking=pipelineRide(surface,60,'sahara');
   coast.step(1/60,0,0,turn,[]);
   braking.step(1/60,0,1,turn,[]);
   const directDeceleration=braking.brakingDiagnostics!.appliedLongitudinalForce/
     ((braking.spec.mass??100)+braking.spec.riderMass);
   assert.ok(Math.abs(coast.speed-braking.speed-directDeceleration/60)<1e-8);
 }
});

test('front suspension compression follows the deceleration actually applied',()=>{
 const ride=pipelineRide('asfalto',60);
 for(let i=0;i<30;i++)ride.step(1/60,0,1,0,[]);
 assert.ok(ride.suspension.front.compression>0);
 assert.ok(ride.suspension.rear.compression<0);
});

test('brake input is progressive, analog and stable across 30, 60 and 120 FPS',()=>{
 const distances=[30,60,120].map(fps=>travelWithBrake(brakeRide('sahara','asfalto',80),10,fps).distance);
 assert.ok(Math.max(...distances)-Math.min(...distances)<1,`frame-rate spread: ${distances.join(', ')}`);
 const partial=[.25,.5,1].map(level=>{const ride=brakeRide('pop','asfalto',57.6);const result=travelWithBrake(ride,1,60,level);return {speed:result.speed,input:ride.brakeInput}});
 assert.ok(partial[0].speed>partial[1].speed&&partial[1].speed>partial[2].speed);
 assert.ok(Math.abs(partial[0].input-.25)<.001&&Math.abs(partial[1].input-.5)<.001&&Math.abs(partial[2].input-1)<.001);
});

test('surface grip and road grade affect braking without preventing downhill deceleration',()=>{
 const remaining=['asfalto','paralelepipedo','terra','cascalho','areia','lama'].map(surface=>travelWithBrake(brakeRide('sahara',surface,64.8),1).speed);
 assert.ok(remaining[2]<remaining[3]&&remaining[2]<remaining[4]&&remaining[2]<remaining[5],`surface braking: ${remaining.join(', ')}`);
 const downhill=travelWithBrake(brakeRide('sahara','asfalto',64.8,-.08),1).speed;
 const flat=travelWithBrake(brakeRide('sahara','asfalto',64.8,0),1).speed;
 const uphill=travelWithBrake(brakeRide('sahara','asfalto',64.8,.08),1).speed;
 assert.ok(downhill>flat&&flat>uphill,`grade response: ${downhill}, ${flat}, ${uphill}`);
 assert.ok(downhill<18,`failed to brake downhill`);
});

test('cobbles use intermediate grip and seven surfaces share longitudinal and lateral traction',()=>{
 assert.equal(contactSurface(villages[0].x,villages[0].z),'paralelepipedo');
 assert.ok(surfaces.asfalto.long>surfaces.paralelepipedo.long); 
 const asphalt=travelWithBrake(brakeRide('sahara','asfalto'),1).speed;
 const cobbles=travelWithBrake(brakeRide('sahara','paralelepipedo'),1).speed;
 assert.ok(cobbles>asphalt,`should account for lower cobblestone grip`);
 for(const surface of Object.keys(surfaces) as ContactSurface[]){
  const run=(turn:number,tyre:'original'|'pista'|'trilha')=>{
   const wheel=new WheelContact();
   for(let i=0;i<120;i++)wheel.update(1/60,surface,tyre,1,900,850,turn,12);
   return wheel;
  };
  const straight=run(0,'original'),turn=run(700,'original');
  assert.ok(turn.slipRatio>straight.slipRatio&&turn.lateralSlip>0);
  const before=turn.slipRatio;
  for(let i=0;i<60;i++)turn.update(1/60,surface,'original',1,900,0,0,12);
  assert.ok(turn.slipRatio<before*.05&&turn.state==='GRIP');
  if(surface!=='asfalto'&&surface!=='paralelepipedo')assert.ok(run(700,'trilha').slipRatio<run(700,'pista').slipRatio);
 }
});

test('full Ride pipeline stops under sustained steering',()=>{
 const diagnosticsOffByDefault=new Ride();
 assert.equal(diagnosticsOffByDefault.brakingDiagnosticsEnabled,false);
 assert.equal(diagnosticsOffByDefault.brakingDiagnostics,undefined);
 for(const speed of [40,60,80]){
  for(const turn of [-1,-.55,0,.55,1]){
   const ride=pipelineRide('asfalto',speed);
   const initial=ride.speed,initialHeading=ride.heading;
   const firstSecond=advancePipeline(ride,1,1,turn);
   const diagnostic=ride.brakingDiagnostics!;
   assert.ok(firstSecond.speed<initial-.5,`${speed} km/h turn ${turn}: failed to slow over 1s`);
   assert.ok(diagnostic.appliedLongitudinalForce>0,`${speed} km/h turn ${turn}: no brake force applied`);
   if(turn!==0)assert.ok(diagnostic.requestedLateralForce!==0,`${speed} km/h turn ${turn}: no corner demand`);
   if(turn!==0)assert.ok(Math.abs(ride.heading-initialHeading)>.01,`${speed} km/h turn ${turn}: steering stopped working`);
   assert.ok(Math.abs(diagnostic.appliedLongitudinalForce-diagnostic.requestedLongitudinalForce)<1e-8,`braking was limited by tyre contact forces`);
   assert.ok(Math.abs(diagnostic.postIntegrationSpeedDelta)<1e-8,'a later pipeline stage changed the integrated speed');
   if(turn!==0)assert.equal(Math.sign(ride.lean),-Math.sign(turn),`lean reversed while braking`);
   const stopped=advancePipeline(ride,15,1,turn);
   assert.ok(stopped.speed<=.1,`${speed} km/h turn ${turn}: did not stop, ${stopped.speed}`);
   assert.equal(stopped.fallen,false,`${speed} km/h turn ${turn}: unexpected fall`);
  }
 }
});

test('full Ride pipeline supports partial trail braking, entry braking, gamepad values and varied surfaces',()=>{
 const partial=pipelineRide('asfalto',60),partialStart=partial.speed;
 const partialResult=advancePipeline(partial,2,.45,.65);
 assert.ok(partialResult.speed<partialStart-1,`partial trail braking did not slow`);
 assert.equal(partialResult.fallen,false);

 const entry=pipelineRide('asfalto',80),entryStart=entry.speed;
 for(let i=0;i<18;i++)entry.step(1/60,0,0,.2,[]);
 const entryResult=advancePipeline(entry,8,1,.7);
 assert.ok(entryResult.speed<entryStart-2,`curve-entry braking did not slow`);
 assert.equal(entryResult.fallen,false);

 const analog=pipelineRide('asfalto',60),analogStart=analog.speed;
 const analogResult=advancePipeline(analog,2,.65,-.55);
 assert.ok(analogResult.speed<analogStart-1,`analog gamepad-equivalent inputs did not slow`);
 assert.equal(analogResult.fallen,false);

 for(const surface of ['asfalto','terra','paralelepipedo'] as const){
  const ride=pipelineRide(surface,60),start=ride.speed;
  const result=advancePipeline(ride,3,1,.6);
  assert.ok(result.speed<start-2,`${surface} braking did not slow`);
  assert.equal(result.fallen,false);
 }
});

test('full Ride pipeline brakes every motorcycle through sustained curves',()=>{
 for(const spec of vehicles){
  const ride=pipelineRide('asfalto',60,spec.id);
  const result=advancePipeline(ride,15,1,.7);
  assert.ok(result.speed<=.1,`${spec.id} did not stop in a curve: ${result.speed}`);
  assert.equal(result.fallen,false,`${spec.id} fell during braking`);
 }
});

test('real acceleration to 60 km/h, cornering, braking and full stop work in both directions',()=>{
 for(const turn of [-1,1]){
  const ride=new Ride();ride.spec=vehicles.find(spec=>spec.id==='sahara')!;ride.gear=2;
  for(let i=0;i<1200&&ride.speed<60/3.6;i++)ride.step(1/60,1,0,0,[]);
  assert.ok(ride.speed>=60/3.6,`failed to accelerate to 60 km/h`);
  const initialHeading=ride.heading;
  for(let i=0;i<900&&ride.speed>.01&&!ride.fallen;i++)ride.step(1/60,0,1,turn,[]);
  assert.ok(ride.speed<=.1,`turn ${turn} did not stop`);
  assert.equal(ride.fallen,false,`turn ${turn} fell while braking`);
  assert.ok((ride.heading-initialHeading)*turn>.1,`turn ${turn} lost steering while braking`);
  assert.equal(Math.sign(ride.lean),-Math.sign(turn),`turn ${turn} lean no longer follows steering`);
 }
});

test('service braking progressively stops reverse motion',()=>{
 const ride=pipelineRide('asfalto',60);
 ride.speed=-5;
 ride.step(1/60,0,1,0,[]);
 assert.ok(ride.speed>-5&&ride.speed<0,`reverse braking was not progressive`);
 for(let i=0;i<120&&ride.speed<0;i++)ride.step(1/60,0,1,0,[]);
 assert.equal(ride.speed,0,`failed to stop reverse motion`);
});

test('full pipeline braking stops multiple bikes on every surface',()=>{
 for(const bike of ['pop','sahara'])for(const surface of Object.keys(surfaces) as ContactSurface[]){
  const ride=pipelineRide(surface,60,bike),initialHeading=ride.heading;
  const result=advancePipeline(ride,30,Math.min(1,surfaces[surface].long*.88),.25);
  assert.ok(result.speed<=.1,`${bike} ${surface} did not stop`);
  assert.equal(result.fallen,false,`${bike} ${surface} fell`);
  assert.ok(ride.heading-initialHeading>.01,`${bike} ${surface} stopped turning`);
 }
});

test('road samples, engine braking, sand climb and mixed contacts work on each bike',()=>{
 const points=new Map<ContactSurface,{x:number;z:number}>();
 points.set('areia',{x:shoreline(0)-12,z:0});
 for(const route of routes)for(const p of route.points){
  const kind=contactSurface(p.x,p.z);
  if(kind===contactSurface(p.x,p.z-1)&&kind===contactSurface(p.x,p.z+1))points.set(kind,p);
 }
 for(const spec of vehicles){
  function run(kind:ContactSurface,grade:number,gas:number){
   // Gravel and mud are still supported by the tyre model, but no road uses them.
   const simulated=kind==='cascalho'||kind==='lama';
   const p=points.get(simulated?'terra':kind)!;assert.ok(p);
   const r=new Ride();r.spec=spec;
   if(simulated)r.sampleContact=()=>kind;
   r.gear=Math.min(2,spec.gears);r.contact=()=>{r.pitch=grade};
   for(let i=0;i<90;i++){
    r.x=p.x;r.z=p.z;r.heading=0;r.speed=9;r.step(1/60,gas,0,.35,[],false,0,false);
   }
   assert.equal(r.frontContact.surface,kind);assert.equal(r.rearContact.surface,kind);
   return r;
  }
  assert.ok(run('areia',.07,1).speed<run('terra',0,1).speed);
  const coast=run('terra',0,0);
  const driven=spec.id==='saveiro'?coast.frontContact:coast.rearContact;
  assert.ok(driven.slipRatio<0&&coast.engine.engineBrakeTorque>0,spec.id);
  if(spec.id==='saveiro')assert.equal(coast.rearContact.slipRatio,0);
  for(const kind of ['asfalto','cascalho','lama'] as const)run(kind,0,1);
  const r=run('asfalto',0,1);
  r.heading=0;const middle=r.z;r.sandAt=(_x,z)=>z>middle;
  r.step(1/60,1,0,0,[]);
  assert.equal(r.frontContact.surface,'areia');assert.equal(r.rearContact.surface,'asfalto');
  assert.ok(r.frontContact.rollingResistance>0&&r.frontContact.rollingResistance<surfaces.areia.roll);
 }
});
