import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';

const identity=new Quaternion();
for(const {id} of vehicles)test(id+' levers follow the fingers independently in steering space',()=>{
 const bike=createBike(id);
 try{
  const rig=bike.riderRig;
  const frame=(clutchLever:number,frontBrake:number)=>{
   rig.update(12,.2,1/60,true,0,.8,false,0,0,false,undefined,0,false,0,0,0,3,1,{clutchLever,frontBrake});
  };
  const limbs=rig.limbs.filter(({side})=>id!=='biz'||side===-1);
  const tip=(i:number)=>bike.steering.worldToLocal(bike.levers[i].localToWorld(new Vector3(.145,0,.046)));
  const hinge=(i:number)=>bike.steering.worldToLocal(bike.levers[i].getWorldPosition(new Vector3()));
  assert.equal(bike.levers.length,id==='biz'?1:2);
  if(id==='biz'){
   assert.equal(bike.steering.getObjectByName('Clutch perch'),undefined);
   assert.equal(bike.levers[0].name,'Front brake lever');
  }
  for(const arm of bike.levers){
   arm.geometry.computeBoundingBox();
   assert.ok(arm.geometry.boundingBox!.max.z>.053);
  }
  const rest=bike.levers.map((_,i)=>tip(i)),pivots=bike.levers.map((_,i)=>hinge(i));
  for(const [clutch,brake] of [[1,0],[0,1],[.35,.6],[0,0]]){
   bike.setSteering(clutch>.5?-.43:.4);
   for(let k=0;k<30;k++){
    frame(clutch,brake);
    if(id==='biz')assert.deepEqual(rig.limbs.find(l=>l.side===1)!.glove.morphTargetInfluences!.slice(1,3),[0,0]);
    limbs.forEach(({glove},i)=>{
     assert.ok(Math.abs(bike.levers[i].quaternion.angleTo(identity)-glove.morphTargetInfluences![2]*.265)<1e-6);
    });
   }
   limbs.forEach(({side,gripCenter,gripRotation},i)=>{
    const amount=side===1?clutch:brake;
    assert.ok(hinge(i).distanceTo(pivots[i])<1e-6);
    const delta=tip(i).sub(rest[i]).applyQuaternion(gripRotation.clone().invert());
    if(amount)assert.ok(delta.z<-.03*amount);
    else assert.ok(delta.length()<1e-6);
    const anchor=hinge(i).sub(gripCenter).applyQuaternion(gripRotation.clone().invert());
    assert.ok(side*anchor.x<-.08&&anchor.z>0);
   });
  }
  bike.applyStyle({mirrors:'none',kit:{guards:'on'}});
  for(let k=0;k<20;k++)frame(1,1);
  assert.ok(bike.levers.every(arm=>arm.visible&&arm.rotation.y>.2));
  rig.onFoot(0,0,0,0,1,1,0,0,0);
  assert.ok(bike.levers.every(arm=>arm.quaternion.equals(identity)));
 }finally{disposeBike(bike)}
});
