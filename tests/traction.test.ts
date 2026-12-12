import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WheelContact,surfaces,type ContactSurface} from '../src/traction';
import {BRAKING_TUNING,Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';
import {routes,contactSurface} from '../src/terrain';
import {villages} from '../src/map-layout';

function brakeRide(mode:'arcade'|'simcade',bike='pop',surface:ContactSurface='asfalto',speedKmh=60,pitch?:number){
 // Preserve the surveyed starting road and direction for distance calibration.
 // Only the grade comparisons supply an artificial plane (including pitch 0).
 // Both tyres must sample the requested slope on every substep. Overriding
 // contact() after construction only replaces the spawn/reset operation.
 const ride=pitch===undefined?new Ride():new Ride((_x,z)=>Math.tan(pitch)*z);
 ride.spec=vehicles.find(spec=>spec.id===bike)!;ride.setHandlingMode(mode);ride.engine.stop();
 ride.x=-310;ride.speed=speedKmh/3.6;ride.sampleContact=()=>surface;
 if(pitch!==undefined){ride.z=0;ride.heading=0;ride.contact()}
 return ride;
}
function pipelineRide(mode:'arcade'|'simcade',surface:ContactSurface='asfalto',speedKmh=60,bike='sahara'){
 const ride=new Ride();ride.spec=vehicles.find(spec=>spec.id===bike)!;ride.setHandlingMode(mode);ride.engine.stop();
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

test('service braking preserves steering and avoids wheel lock across the fleet',()=>{
 for(const spec of vehicles)for(const realistic of [false,true])for(const kind of ['asfalto','terra'] as const){
  const r=new Ride();r.spec=spec;r.setHandlingMode('simcade');
  r.sampleContact=()=>kind;r.contact=()=>{r.pitch=0};
  r.gear=Math.min(3,spec.gears);r.speed=16;r.heading=0;
  const {x,z}=r;
  for(let i=0;i<60;i++){
   r.x=x;r.z=z;r.step(1/60,0,1,.4,[],false,0,false,realistic);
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
  const r=new Ride();r.spec=spec;r.setHandlingMode('simcade');
  r.sampleContact=()=> 'asfalto';r.contact=()=>{r.pitch=0};
  r.gear=Math.min(3,spec.gears);r.speed=16;r.heading=0;
  for(let i=0;i<60;i++)r.step(1/60,0,1,.2,[]);
  assert.ok(r.speed<12,`${spec.id} strong service braking ${r.speed}`);
  assert.equal(r.fallen,false);
 }
 const arcadeWheel=new WheelContact(),simcadeWheel=new WheelContact();
 for(let i=0;i<120;i++){
  arcadeWheel.update(1/60,'asfalto','original',1,900,0,700,12,false);
  simcadeWheel.update(1/60,'asfalto','original',1,900,0,700,12,true);
 }
 assert.ok(simcadeWheel.lateralGrip>arcadeWheel.lateralGrip);
 assert.ok(Math.abs(simcadeWheel.lateralSlip)<=Math.abs(arcadeWheel.lateralSlip)+1e-6);
 for(let i=0;i<30;i++){
  arcadeWheel.update(1/60,'asfalto','original',1,900,0,0,12,false);
  simcadeWheel.update(1/60,'asfalto','original',1,900,0,0,12,true);
 }
 assert.ok(Math.abs(simcadeWheel.lateralSlip)<Math.abs(arcadeWheel.lateralSlip));
});

test('Arcade and Simcade stopping distances remain within the asphalt calibration bands',()=>{
 const bands=[[8,12],[16,23],[29,41],[45,62]] as const;
 for(const mode of ['arcade','simcade'] as const){
  [40,60,80,100].forEach((speed,index)=>{
   const result=travelWithBrake(brakeRide(mode,'pop','asfalto',speed),10);
   const [minimum,maximum]=bands[index];
   assert.ok(result.distance>=minimum&&result.distance<=maximum,`${mode} ${speed} km/h: ${result.distance.toFixed(1)} m`);
  });
 }
});

test('both modes use direct configured braking without suppressing steering or lean',()=>{
 assert.equal(BRAKING_TUNING.deceleration,7.5);
 for(const mode of ['arcade','simcade'] as const){
  const runs=[-1,0,1].map(turn=>{
   const ride=pipelineRide(mode,'asfalto',60);
   ride.step(1/60,0,1,turn,[]);
   return ride;
  });
  const forces=runs.map(ride=>ride.brakingDiagnostics!.appliedLongitudinalForce);
  assert.ok(Math.max(...forces)-Math.min(...forces)<1e-8,`${mode} braking changed with steering: ${forces.join(', ')}`);
  const noBrake=pipelineRide(mode,'asfalto',60);
  noBrake.step(1/60,0,0,1,[]);
  assert.equal(runs[2].steer,noBrake.steer,`${mode} brake input changed steering response`);
  assert.ok(runs[0].steer<0&&runs[2].steer>0);
  assert.ok(runs[0].lean>0&&runs[2].lean<0,`${mode} lean did not follow turn direction`);
  assert.ok(runs[0].brakingDiagnostics!.appliedLongitudinalForce>0);
  const grades=[-.15,0,.15].map(pitch=>{
   const ride=brakeRide(mode,'sahara','asfalto',60,pitch);
   ride.setBrakingDiagnostics(true);
   ride.step(1/60,0,1,0,[]);
   return ride.brakingDiagnostics!.appliedLongitudinalForce;
  });
  assert.ok(Math.max(...grades)-Math.min(...grades)<1e-8,`${mode} braking changed with road grade`);
 }
});

test('Arcade and Simcade produce identical brake-only deceleration in a straight and both turns',()=>{
 for(const surface of Object.keys(surfaces) as ContactSurface[])for(const turn of [-1,0,1]){
  const brakeEffects=(['arcade','simcade'] as const).map(mode=>{
   const coast=pipelineRide(mode,surface,60,'sahara'),braking=pipelineRide(mode,surface,60,'sahara');
   coast.step(1/60,0,0,turn,[]);
   braking.step(1/60,0,1,turn,[]);
   const directDeceleration=braking.brakingDiagnostics!.appliedLongitudinalForce/
     ((braking.spec.mass??100)+braking.spec.riderMass);
   return {effect:coast.speed-braking.speed,directDeceleration};
  });
  assert.ok(Math.abs(brakeEffects[0].effect-brakeEffects[1].effect)<1e-8,`${surface} turn ${turn}: mode brake effects differ`);
  for(const result of brakeEffects){
   assert.ok(Math.abs(result.effect-result.directDeceleration/60)<1e-8,`${surface} turn ${turn}: later physics changed the applied brake`);
  }
 }
});

test('front suspension compression follows the deceleration actually applied',()=>{
 const ride=pipelineRide('simcade','asfalto',60);
 for(let i=0;i<30;i++)ride.step(1/60,0,1,0,[]);
 assert.ok(ride.suspension.front.compression>0);
 assert.ok(ride.suspension.rear.compression<0);
});

test('brake input is progressive, analog and stable across 30, 60 and 120 FPS',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const distances=[30,60,120].map(fps=>travelWithBrake(brakeRide(mode,'sahara','asfalto',80),10,fps).distance);
  assert.ok(Math.max(...distances)-Math.min(...distances)<1,`${mode} frame-rate spread: ${distances.join(', ')}`);
 }
 const partial=[.25,.5,1].map(level=>{const ride=brakeRide('simcade','pop','asfalto',57.6);const result=travelWithBrake(ride,1,60,level);return {speed:result.speed,input:ride.brakeInput}});
 assert.ok(partial[0].speed>partial[1].speed&&partial[1].speed>partial[2].speed);
 assert.ok(Math.abs(partial[0].input-.25)<.001&&Math.abs(partial[1].input-.5)<.001&&Math.abs(partial[2].input-1)<.001);
});

test('surface grip and road grade affect braking without preventing downhill deceleration',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const remaining=['asfalto','paralelepipedo','terra','cascalho','areia','lama'].map(surface=>travelWithBrake(brakeRide(mode,'sahara',surface,64.8),1).speed);
  assert.ok(remaining[0]<remaining[1]&&remaining[1]<remaining[2]&&remaining[2]<remaining[3]&&remaining[2]<remaining[4]&&remaining[3]<remaining[5],`${mode} surface braking: ${remaining.join(', ')}`);
  assert.ok(remaining[5]>remaining[3],`${mode} mud should have less braking grip than gravel`);
  const downhill=travelWithBrake(brakeRide(mode,'sahara','asfalto',64.8,-.08),1).speed;
  const flat=travelWithBrake(brakeRide(mode,'sahara','asfalto',64.8,0),1).speed;
  const uphill=travelWithBrake(brakeRide(mode,'sahara','asfalto',64.8,.08),1).speed;
  assert.ok(downhill>flat&&flat>uphill,`${mode} grade response: ${downhill}, ${flat}, ${uphill}`);
  assert.ok(downhill<18,`${mode} failed to brake downhill`);
 }
});

test('cobbles use intermediate grip and seven surfaces share longitudinal and lateral traction',()=>{
 assert.equal(contactSurface(villages[0].x,villages[0].z),'paralelepipedo');
 assert.ok(surfaces.asfalto.long>surfaces.paralelepipedo.long&&surfaces.paralelepipedo.long>surfaces.cascalho.long);
 for(const mode of ['arcade','simcade'] as const){
  const asphalt=travelWithBrake(brakeRide(mode,'sahara','asfalto'),1).speed;
  const cobbles=travelWithBrake(brakeRide(mode,'sahara','paralelepipedo'),1).speed;
  assert.ok(cobbles>asphalt,`${mode} should account for lower cobblestone grip`);
 }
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

test('full Ride pipeline stops under sustained steering in both modes',()=>{
 const diagnosticsOffByDefault=new Ride();
 assert.equal(diagnosticsOffByDefault.brakingDiagnosticsEnabled,false);
 assert.equal(diagnosticsOffByDefault.brakingDiagnostics,undefined);
 for(const mode of ['arcade','simcade'] as const){
  for(const speed of [40,60,80]){
   for(const turn of [-1,-.55,0,.55,1]){
    const ride=pipelineRide(mode,'asfalto',speed);
    const initial=ride.speed,initialHeading=ride.heading;
    const firstSecond=advancePipeline(ride,1,1,turn);
    const diagnostic=ride.brakingDiagnostics!;
    assert.ok(firstSecond.speed<initial-.5,`${mode} ${speed} km/h turn ${turn}: failed to slow over 1s`);
    assert.ok(diagnostic.appliedLongitudinalForce>0,`${mode} ${speed} km/h turn ${turn}: no brake force applied`);
    if(turn!==0)assert.ok(diagnostic.requestedLateralForce!==0,`${mode} ${speed} km/h turn ${turn}: no corner demand`);
    if(turn!==0)assert.ok(Math.abs(ride.heading-initialHeading)>.01,`${mode} ${speed} km/h turn ${turn}: steering stopped working`);
    if(mode==='arcade')assert.equal(diagnostic.lateralForceScale,1,'braking must not attenuate Arcade lateral force');
    assert.ok(Math.abs(diagnostic.appliedLongitudinalForce-diagnostic.requestedLongitudinalForce)<1e-8,`${mode} braking was limited by tyre contact forces`);
    assert.ok(Math.abs(diagnostic.postIntegrationSpeedDelta)<1e-8,'a later pipeline stage changed the integrated speed');
    if(turn!==0)assert.equal(Math.sign(ride.lean),-Math.sign(turn),`${mode} lean reversed while braking`);
    const stopped=advancePipeline(ride,15,1,turn);
    assert.ok(stopped.speed<=.1,`${mode} ${speed} km/h turn ${turn}: did not stop, ${stopped.speed}`);
    assert.equal(stopped.fallen,false,`${mode} ${speed} km/h turn ${turn}: unexpected fall`);
   }
  }
 }
});

test('full Ride pipeline supports partial trail braking, entry braking, gamepad values and varied surfaces',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const partial=pipelineRide(mode,'asfalto',60),partialStart=partial.speed;
  const partialResult=advancePipeline(partial,2,.45,.65);
  assert.ok(partialResult.speed<partialStart-1,`${mode} partial trail braking did not slow`);
  assert.equal(partialResult.fallen,false);

  const entry=pipelineRide(mode,'asfalto',80),entryStart=entry.speed;
  for(let i=0;i<18;i++)entry.step(1/60,0,0,.2,[]);
  const entryResult=advancePipeline(entry,8,1,.7);
  assert.ok(entryResult.speed<entryStart-2,`${mode} curve-entry braking did not slow`);
  assert.equal(entryResult.fallen,false);

  const analog=pipelineRide(mode,'asfalto',60),analogStart=analog.speed;
  const analogResult=advancePipeline(analog,2,.65,-.55);
  assert.ok(analogResult.speed<analogStart-1,`${mode} analog gamepad-equivalent inputs did not slow`);
  assert.equal(analogResult.fallen,false);

  for(const surface of ['asfalto','terra','paralelepipedo'] as const){
   const ride=pipelineRide(mode,surface,60),start=ride.speed;
   const result=advancePipeline(ride,3,1,.6);
   assert.ok(result.speed<start-2,`${mode} ${surface} braking did not slow`);
   assert.equal(result.fallen,false);
  }
 }
});

test('full Ride pipeline brakes every motorcycle through sustained curves',()=>{
 for(const mode of ['arcade','simcade'] as const)for(const spec of vehicles){
  const ride=pipelineRide(mode,'asfalto',60,spec.id);
  const result=advancePipeline(ride,15,1,.7);
  assert.ok(result.speed<=.1,`${mode} ${spec.id} did not stop in a curve: ${result.speed}`);
  assert.equal(result.fallen,false,`${mode} ${spec.id} fell during braking`);
 }
});

test('real acceleration to 60 km/h, cornering, braking and full stop work in both directions',()=>{
 for(const mode of ['arcade','simcade'] as const)for(const turn of [-1,1]){
  const ride=new Ride();ride.spec=vehicles.find(spec=>spec.id==='sahara')!;ride.setHandlingMode(mode);ride.gear=2;
  for(let i=0;i<1200&&ride.speed<60/3.6;i++)ride.step(1/60,1,0,0,[]);
  assert.ok(ride.speed>=60/3.6,`${mode} failed to accelerate to 60 km/h`);
  const initialHeading=ride.heading;
  for(let i=0;i<900&&ride.speed>.01&&!ride.fallen;i++)ride.step(1/60,0,1,turn,[]);
  assert.ok(ride.speed<=.1,`${mode} turn ${turn} did not stop`);
  assert.equal(ride.fallen,false,`${mode} turn ${turn} fell while braking`);
  assert.ok((ride.heading-initialHeading)*turn>.1,`${mode} turn ${turn} lost steering while braking`);
  assert.equal(Math.sign(ride.lean),-Math.sign(turn),`${mode} turn ${turn} lean no longer follows steering`);
 }
});

test('service braking progressively stops reverse motion in both modes',()=>{
 for(const mode of ['arcade','simcade'] as const){
  const ride=pipelineRide(mode,'asfalto',60);
  ride.speed=-5;
  ride.step(1/60,0,1,0,[]);
  assert.ok(ride.speed>-5&&ride.speed<0,`${mode} reverse braking was not progressive`);
  for(let i=0;i<120&&ride.speed<0;i++)ride.step(1/60,0,1,0,[]);
  assert.equal(ride.speed,0,`${mode} failed to stop reverse motion`);
 }
});

test('full pipeline braking stops multiple bikes on every surface in both modes',()=>{
 for(const mode of ['arcade','simcade'] as const)for(const bike of ['pop','sahara'])for(const surface of Object.keys(surfaces) as ContactSurface[]){
  const ride=pipelineRide(mode,surface,60,bike),initialHeading=ride.heading;
  const result=advancePipeline(ride,15,1,.55);
  assert.ok(result.speed<=.1,`${mode} ${bike} ${surface} did not stop`);
  assert.equal(result.fallen,false,`${mode} ${bike} ${surface} fell`);
  assert.ok(ride.heading-initialHeading>.01,`${mode} ${bike} ${surface} stopped turning`);
 }
});

test('road samples, engine braking, sand climb and mixed contacts work on each bike',()=>{
 const points=new Map<ContactSurface,{x:number;z:number}>();
 for(const route of routes)for(const p of route.points){
  const kind=contactSurface(p.x,p.z);
  if(kind===contactSurface(p.x,p.z-1)&&kind===contactSurface(p.x,p.z+1))points.set(kind,p);
 }
 for(const spec of vehicles){
  function run(kind:ContactSurface,grade:number,gas:number){
   const p=points.get(kind)!;assert.ok(p);
   const r=new Ride();r.spec=spec;r.setHandlingMode('simcade');
   r.gear=Math.min(2,spec.gears);r.contact=()=>{r.pitch=grade};
   for(let i=0;i<90;i++){
    r.x=p.x;r.z=p.z;r.heading=0;r.speed=9;r.step(1/60,gas,0,.35,[],false,0,false,true);
   }
   assert.equal(r.frontContact.surface,kind);assert.equal(r.rearContact.surface,kind);
   return r;
  }
  assert.ok(run('areia',.07,1).speed<run('terra',0,1).speed);
  const coast=run('terra',0,0);assert.ok(coast.rearContact.slipRatio<0&&coast.engine.engineBrakeTorque>0);
  for(const kind of ['asfalto','cascalho','lama'] as const)run(kind,0,1);
  const r=run('asfalto',0,1);
  r.heading=0;const middle=r.z;r.sandAt=(_x,z)=>z>middle;
  r.step(1/60,1,0,0,[]);
  assert.equal(r.frontContact.surface,'areia');assert.equal(r.rearContact.surface,'asfalto');
  assert.ok(r.frontContact.rollingResistance>0&&r.frontContact.rollingResistance<surfaces.areia.roll);
 }
});
