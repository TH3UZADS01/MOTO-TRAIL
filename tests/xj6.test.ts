import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Box3,Vector3} from 'three';
import {createBike} from '../src/vehicle-models';
import {getVehicle} from '../src/vehicles';

test('XJ6 uses its own idle, acceleration and coast loops without the GSX',async()=>{
 const {Sound}=await import('../src/audio');
 const sound=new Sound();
 Object.assign(sound,{ready:true,ctx:{currentTime:0},vehicle:'xj6',volume:1,requestIdleAudio:()=>{}});
 const param=()=>({value:0,setTargetAtTime(v:number){this.value=v}});
 const layers=['idle','on','off','gsx'].map(mode=>({
  bank:mode==='gsx'?'gsx750':'xj6',idle:mode==='idle',idleSound:'xj6-idle',load:mode==='on'||mode==='gsx',
  source:{playbackRate:param()},filter:{frequency:param()},gain:{gain:param()}
 }));
 sound.layers=layers as unknown as typeof sound.layers;
 for(const i of [0,1,2]){
  sound.update(i?15:0,i?2:1,i===1?1:0,false,0,{ratio:i?.75:0});
  layers.forEach((layer,j)=>assert.equal(layer.gain.gain.value>0,i===j));
 }
 assert.notDeepEqual(getVehicle('xj6').gearRatios,getVehicle('gsx750').gearRatios);
});

test('XJ6 wheel contacts, suspension and headlamp follow the imported mounts',()=>{
 const bike=createBike('xj6');
 bike.root.updateMatrixWorld(true);
 const [rear,front]=bike.wheels;
 const center=(wheel:typeof rear)=>wheel.getWorldPosition(new Vector3());
 for(const wheel of bike.wheels)assert.ok(Math.abs(new Box3().setFromObject(wheel,true).min.y)<.003);
 assert.ok(Math.abs(center(front).z-center(rear).z-getVehicle('xj6').wheelbase)<.001);
 assert.equal(bike.headlight.lens.parent,bike.steering);
 assert.equal(bike.brakeLight.lens.name,'Body_TailLens');
 const before=center(front);
 bike.setSuspension(.06,.04);
 assert.ok(Math.abs(center(front).y-before.y-.06)<.001);
 assert.ok(center(front).z<before.z);
 assert.ok(center(rear).y>.33);
});
