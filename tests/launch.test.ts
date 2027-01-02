import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {vehicles,type VehicleSpec} from '../src/vehicles';
import {tyreMix} from '../src/tyre-audio';
import {Sound} from '../src/audio';

function rig(spec:VehicleSpec){
 const ride=new Ride(()=>0);
 ride.spec=spec;ride.sampleContact=()=>'asfalto';ride.contact();
 return ride;
}

test('All vehicles gain torque near idle without altering their peak-power gearing',()=>{
 for(const spec of vehicles){
  const {engine}=rig(spec);
  engine.clutch=1;
  for(const rpm of [spec.idleRpm,spec.peakPowerRpm]){
   engine.rpm=rpm;
   const speed=engine.speedAtRpm(rpm,spec);
   const nominal=engine.torqueAtRpm(rpm,spec)*engine.getTotalRatio(spec)/spec.wheelRadius;
   const ratio=engine.wheelForce(spec,speed)/nominal;
   if(rpm===spec.idleRpm)assert.ok(ratio>1.08,spec.id);
   else assert.ok(Math.abs(ratio-1)<1e-6,spec.id);
  }
 }
});

test('A revved neutral shift launches immediately on every multi-gear vehicle',()=>{
 for(const spec of vehicles){
  if(spec.gears===1)continue;
  const ride=rig(spec);
  ride.gear=0;
  const tick=()=>ride.step(1/60,1,0,0,[],false,0,false);
  for(let i=0;i<60;i++)tick();
  assert.equal(ride.speed,0);
  assert.ok(ride.engine.requestShift(1,0,spec,ride.topSpeed));
  assert.ok(ride.engine.rpm>.9*spec.redlineRpm,spec.id);
  for(let i=0;i<15;i++)tick();
  assert.ok(ride.speed>1,spec.id);
  assert.ok(ride.engine.releaseImpulse>.7,spec.id);
 }
});

test('Clutch dumps produce audible spin on the driven axle, including from rest',()=>{
 for(const spec of vehicles.filter(v=>v.id==='gsx750'||v.id==='saveiro')){
  const ride=rig(spec);
  const tick=(lever:number)=>ride.step(1/60,1,0,0,[],false,0,false,false,lever);
  for(let i=0;i<60;i++)tick(1);
  assert.equal(tyreMix(ride).slide,0);
  let peak=0;
  for(let i=0;i<36;i++){
   tick(0);
   peak=Math.max(peak,tyreMix(ride).slide);
  }
  assert.ok(peak>.8,spec.id);
 }
});

test('Saveiro engine gain increases by 250% on idle, load and coast',()=>{
 const sound=new Sound();
 const param=()=>({value:0,setTargetAtTime(value:number){this.value=value}});
 const layers=[0,1,2].map(i=>({bank:'saveiro',idle:i===0,idleSound:i===0?'saveiro-idle':undefined,
  load:i===1,gain:{gain:param()},filter:{frequency:param()},source:{playbackRate:param()}}));
 Object.assign(sound,{vehicle:'saveiro',volume:1,ready:true,ctx:{currentTime:0},layers});
 for(const [i,gas,rpm,base] of [[0,0,850,1],[1,1,4000,.9],[2,0,4000,.47]]){
  sound.update(10,1,gas,false,0,{running:true,rpm});
  assert.ok(Math.abs(layers[i].gain.gain.value-3.5*base)<1e-6);
 }
});
