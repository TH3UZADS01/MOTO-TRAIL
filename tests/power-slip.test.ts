import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {getVehicle,type VehicleId} from '../src/vehicles';

function clutchStart(surface:'asfalto'|'terra'|'lama',wet=0,hz=60,releaseSeconds=0,gear=1,gas=1,id:VehicleId='ktm450'){
 const r=new Ride(()=>0);
 r.spec=getVehicle(id);r.gear=gear;r.x=-310;r.z=0;r.heading=0;
 r.sampleContact=()=>surface;r.wetness=wet;r.contact();
 const step=(lever:number)=>r.step(1/hz,gas,0,0,[],false,0,false,false,lever);
 for(let i=0;i<hz;i++)step(1);
 assert.equal(r.speed,0);
 let lift=0,slide=0,spin=0,peak=0;
 for(let i=1;i<=hz*1.5;i++){
  step(releaseSeconds?Math.max(0,1-i/(hz*releaseSeconds)):0);
  lift=Math.max(lift,r.wheelie);
  slide=Math.max(slide,Math.abs(r.drift.slip));
  spin=Math.max(spin,r.rearContact.slipRatio);
  peak=Math.max(peak,r.engine.releaseImpulse);
 }
 assert.equal(r.engine.releaseImpulse,0);
 return {lift,slide,spin,peak,fallen:r.fallen};
}

test('clutch release without rearward input keeps the front down and preserves the dirt launch',()=>{
 const start=(id:VehicleId)=>clutchStart('asfalto',0,60,0,1,1,id);
 const gsx=start('gsx750'),cg=start('cg150');
 for(const result of [gsx,cg,start('ktm450'),start('r1200gs'),start('africaTwin')]){
  assert.equal(result.lift,0);
  assert.equal(result.fallen,false);
 }
 const dirt=clutchStart('terra',0,60,0,1,1,'gsx750');
 assert.ok(dirt.lift===0&&dirt.spin>.75&&dirt.spin<1,JSON.stringify(dirt));
});

test('abrupt lever release from rest transfers torque on dry pavement and spins on slippery surfaces',()=>{
 for(const hz of [30,60,120]){
  const dry=clutchStart('asfalto',0,hz);
  assert.ok(dry.peak>.9&&dry.lift===0);
  for(const slippery of [clutchStart('terra',0,hz),clutchStart('lama',0,hz),clutchStart('asfalto',1,hz)]){
   assert.ok(slippery.spin>dry.spin+.1&&slippery.slide>.005); 
   assert.equal(slippery.lift,0);
  }
 }
});

test('gradual engagement, neutral and low revs do not trigger a clutch kick',()=>{
 assert.equal(clutchStart('asfalto',0,60,.6).peak,0);
 assert.equal(clutchStart('asfalto',0,60,0,0).peak,0);
 assert.equal(clutchStart('asfalto',0,60,0,1,.2).peak,0);
});

test('no stored impulse after changing gear or losing rear contact',()=>{
 for(const changeGear of [true,false]){
  const r=new Ride(()=>0);
  r.spec=getVehicle('ktm450');r.gear=1;
  for(let i=0;i<30;i++)r.step(1/60,1,0,0,[],false,0,false,false,1);
  if(changeGear)r.gear=2;
  else r.engine.updateLeverRelease(1/60,r.spec,0,1,1,false);
  for(let i=0;i<30;i++){
   r.step(1/60,1,0,0,[],false,0,false);
   assert.equal(r.engine.releaseImpulse,0);
  }
 }
});

function launch(id:VehicleId,surface:'terra'|'asfalto'|'lama',throttle=1,wetness=0){
 const ride=new Ride(()=>0);
 ride.wetness=wetness;
 ride.spec=getVehicle(id);
 ride.x=-310;ride.z=0;ride.heading=0;ride.gear=1;
 ride.sampleContact=()=>surface;
 ride.contact();
 let lift=0,slide=0,spin=0,offset=0;
 for(let i=0;i<240;i++){
  ride.step(1/60,throttle,0,0,[]);
  lift=Math.max(lift,ride.wheelie);
  slide=Math.max(slide,Math.abs(ride.drift.slip));
  if(Math.abs(ride.drift.slip)>.065)assert.ok(ride.handlebarAngle*ride.drift.slip<0);
  spin=Math.max(spin,ride.rearContact.slipRatio);
  offset=Math.max(offset,Math.abs(ride.x+310));
 }
 assert.ok(!ride.fallen);
 return {ride,lift,slide,spin,offset};
}

test('power alone keeps the front planted even at full throttle',()=>{
 for(const id of ['gsx750','ktm450','r1200gs','africaTwin'] as const){
  const full=launch(id,'asfalto');
  assert.equal(full.lift,0,id);
  assert.equal(full.slide,0);
  assert.equal(launch(id,'asfalto',.4).lift,0);
 }
 for(const id of ['pop','cg150'] as const)assert.equal(launch(id,'asfalto').lift,0);
});

test('wet asphalt lets the rear spin and slide under power, mud countersteers too',()=>{
 const dry=launch('gsx750','asfalto'),wet=launch('gsx750','asfalto',1,1);
 assert.ok(wet.spin>dry.spin+.1&&wet.slide>.025);
 assert.ok(launch('ktm450','lama').spin>.05);
});

test('countersteering follows the skid in both directions without reversing the turn',()=>{
 for(const side of [-1,1]){
  const r=new Ride(()=>0);
  r.sampleContact=()=>'asfalto';r.heading=0;r.speed=16;r.contact();
  for(let i=0;i<32;i++)r.step(1/60,0,0,side,[],false,0,true,false,0,true);
  assert.ok(r.drift.slip*side>.065&&r.heading*side>0);
  assert.ok(r.handlebarAngle*side<0);
  for(let i=0;i<90;i++)r.step(1/60,0,0,0,[]);
  assert.ok(Math.abs(r.handlebarAngle)<.002);
 }
});

test('loose ground turns excess drive into recoverable wheelspin and lateral motion',()=>{
 for(const id of ['gsx750','ktm450'] as const){
  const {ride,slide,spin,lift,offset}=launch(id,'terra');
  // The gradual take-up keeps the KTM closer to grip than a dumped clutch.
  if(id==='ktm450')assert.ok(spin<clutchStart('terra').spin);
  assert.ok(spin>(id==='ktm450'?.01:.05)&&slide<=.32&&(id==='gsx750'?slide>.03&&offset>.02:slide<.03&&offset<.02),JSON.stringify({id,spin,slide,offset}));
  assert.ok(lift<.18,JSON.stringify({id,lift}));
  assert.ok(launch(id,'terra',.4).slide<=slide,id);
  for(let i=0;i<60;i++)ride.step(1/60,0,0,0,[]);
  assert.ok(Math.abs(ride.drift.slip)<.001);
 }
});
