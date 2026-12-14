import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Mesh,Vector3} from 'three';
import {createBike} from '../src/vehicle-models';
import {getVehicle} from '../src/vehicles';

test('Harley speedometer stays centered on the tank when steering',()=>{
 const bike=createBike('harley');
 const gauge=bike.body.getObjectByName('Speedometer')!;
 assert.equal(gauge.parent,bike.body);
 const glass=gauge.getObjectByName('Speedometer_spdglass') as Mesh;
 assert.ok(!Array.isArray(glass.material) && glass.material.transparent && !glass.material.depthWrite && !glass.castShadow);
 const center=(name:string)=>new Box3().setFromObject(gauge.getObjectByName('Speedometer_'+name)!,true).getCenter(new Vector3());
 bike.root.updateMatrixWorld(true);
 const rest=center('spdglass');
 assert.ok(Math.abs(rest.x)<.001);
 for(const angle of [-.5,0,.5]){
  bike.setSteering(angle);
  bike.root.updateMatrixWorld(true);
  assert.ok(center('spdglass').distanceTo(rest)<1e-6);
  for(const part of ['chrome','texture2mate','texture3aluminium'])
   assert.ok(center(part).distanceTo(rest)<.02,part);
 }
});

test('Harley uses separate copies of the three temporary Africa Twin samples',()=>{
 const {audio}=getVehicle('harley');
 assert.equal(audio,'harley');
 for(const sound of ['idle','on-high','off-high']){
  const sample=(bank:string)=>readFileSync(new URL('../public/audio/'+bank+'-'+sound+'.wav',import.meta.url));
  assert.ok(sample(audio).equals(sample('africa')));
 }
});

test('Harley wheels meet the ground, move with suspension and use the cruiser wheelbase',()=>{
 const bike=createBike('harley');
 bike.root.updateMatrixWorld(true);
 const [rear,front]=bike.wheels;
 const center=(wheel:typeof rear)=>wheel.getWorldPosition(new Vector3());
 for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel).min.y)<.003);
 assert.ok(Math.abs(center(front).z-center(rear).z-getVehicle('harley').wheelbase)<.001);
 assert.equal(bike.headlight.lens.parent,bike.steering);
 assert.equal(bike.brakeLight.lens.name,'Body_TailLens');
 const before=center(front);
 bike.setSuspension(.06,.04);
 assert.ok(Math.abs(center(front).y-before.y-.06)<.001);
 assert.ok(center(front).z<before.z);
 assert.ok(center(rear).y>.33);
});

test('Harley plays idle, acceleration and coast four semitones below the Africa Twin',async()=>{
 const {Sound}=await import('../src/audio');
 function rates(bank:'harley'|'africaTwin'){
  const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
  const sound=new Sound();
  Object.assign(sound,{ready:true,ctx:{currentTime:0},vehicle:bank,volume:1,requestIdleAudio:()=>{}});
  const layers=['idle','on','off'].map(mode=>({bank,idle:mode==='idle',idleSound:bank==='harley'?'harley-idle':'africa-idle',load:mode==='on',
   source:{playbackRate:param()},filter:{frequency:param()},gain:{gain:param()}}));
  sound.layers=layers as unknown as typeof sound.layers;
  return layers.map((layer,i)=>{
   sound.update(i?15:0,i?2:1,i===1?1:0,false,0,{ratio:i?.75:0});
   assert.ok(layer.gain.gain.value>0);
   return layer.source.playbackRate.value;
  });
 }
 const africa=rates('africaTwin');
 rates('harley').forEach((rate,i)=>assert.ok(Math.abs(rate/africa[i]-2**(-4/12))<1e-6));
});
