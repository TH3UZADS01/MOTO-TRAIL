import * as T from 'three';
import {BODY_TUNING,clamp} from './body-control';
// Rotate around the rear axle, not the centre: the rear tyre stays on its original contact.
const terrainQ=new T.Quaternion(),liftQ=new T.Quaternion(),pivot=new T.Vector3(),offset=new T.Vector3(),xAxis=new T.Vector3(1,0,0),euler=new T.Euler();
export function applyBikePose(bike:{riderRig?:{restSide?:number;alignSupportFoot:(roll:number,compression:number,pitchDelta:number)=>void;clearInsideLeg?:(roll:number,compression:number,pitchDelta:number)=>void};stand?:T.Group;contactOffsets?:[number,number];body:T.Group;wheels:T.Group[];setSuspension?:(front:number,rear:number)=>void},pitch:number,lean:number,wheelie:number,stopPose=0,front=0,rear=0,wheelbase=1,fallen=false,pushSide=0,dismount=0){
 if(bike.body.userData.pickup){
  if(bike.stand)bike.stand.visible=false;
  bike.setSuspension?.(front,rear);
  bike.body.position.set(0,-(front+rear)*.5,0);
  bike.body.rotation.set(-pitch-Math.atan2(rear-front,wheelbase),0,clamp(lean,-.12,.12));
  return;
 }
 const pitchDelta=Math.atan2(rear-front,wheelbase);
 pitch+=pitchDelta;
 if(fallen&&wheelie<BODY_TUNING.loopOutAngle)lean*=1.7;
 // Lower onto the left stand once the swinging leg clears the saddle.
 // The same blend lifts the bike on mounting, regardless of the rider's side.
 const parked=fallen?0:T.MathUtils.smoothstep(dismount,.55,1);
 const supported=parked*(1-Math.abs(pushSide));
 if(bike.stand)bike.stand.visible=supported>.85;
 const correction=supported/Math.cos(BODY_TUNING.parkLean);
 bike.setSuspension?.(front-(bike.contactOffsets?.[1]??0)*correction,rear-(bike.contactOffsets?.[0]??0)*correction);
 const rest=T.MathUtils.lerp(clamp(stopPose,0,1)*.08*(bike.riderRig?.restSide??1),BODY_TUNING.parkLean,parked);
 const roll=lean-rest*(1-Math.abs(pushSide))-.27*pushSide;
 const angle=Math.max(0,wheelie);terrainQ.setFromEuler(euler.set(-pitch,0,roll));liftQ.setFromAxisAngle(xAxis,-angle);
 pivot.copy(bike.wheels[0].position);offset.copy(pivot).applyQuaternion(liftQ).negate().add(pivot).applyQuaternion(terrainQ);
 offset.y-=(front+rear)*.5;
 bike.body.position.copy(offset);bike.body.quaternion.copy(terrainQ).multiply(liftQ);
 if(!fallen&&!pushSide&&!dismount&&!angle&&stopPose>0)
  bike.riderRig?.alignSupportFoot(roll,(front+rear)*.5,pitchDelta);
 if(!fallen&&!pushSide&&!dismount&&!angle&&Math.abs(roll)>.3&&stopPose<.01)
  bike.riderRig?.clearInsideLeg?.(roll,(front+rear)*.5,pitchDelta);
}
