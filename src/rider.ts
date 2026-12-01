import {seatedCornerLean} from './rider-posture';
import {BODY_TUNING} from './body-control';
import * as T from 'three';
import {roadHelmetGeometry} from './road-helmet';
import traveller from './assets/traveller.json';

export const FIRST_PERSON_CAMERA_HEIGHT_OFFSET=.15;

// Each rigid piece keeps the local origin and proportions of its animation anchor.
function travellerGeometry(name:keyof typeof traveller){
 const part=traveller[name],positions:number[]=[],colors:number[]=[];
 const swatches=part.colors.map(hex=>new T.Color('#'+hex));
 for(const [a,b,c,slot] of part.triangles){
  const tint=swatches[slot];
  for(const i of [a,b,c]){
   positions.push(part.positions[i*3],part.positions[i*3+1],part.positions[i*3+2]);
   colors.push(tint.r,tint.g,tint.b);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 return geometry;
}
// Radians, metres and response tuning shared by local and remote riders.
export const RIDER_TUNING={bodyScale:.85,seatSetback:.15,intensity:.30,response:7,maxLean:.28,fullEffectSpeed:12,counterweightLean:.39,steerSpeedScale:5.8,hipShift:.22,kneeOpening:.10,upperArmLength:.32,forearmLength:.29,wristOffset:.045,throttleWrist:.85,throttleElbowDrop:.08,throttleElbowBack:.10,wheelieSideShift:.34,wheelieSideLean:.18,wheelieSideResponse:6,wheelieResponse:7,wheelieHipShift:.14,wheelieTorsoShift:.12,wheelieTorsoLean:.32,wheelieKneeExtension:.9,headRollFactor:.4,headRollMax:20*Math.PI/180,headRollDeadZone:3*Math.PI/180,headRollTimeConstant:.15};
export type RiderRig=ReturnType<typeof createRider>;
export function createRider(steering:T.Group,eyeHeight=1.48,handleY=1.02,_jacketColor=0xc88b48,kneeWidth=.22,seatLift=0,gripLocalZ=-.12,gripHalfWidth=.31,seatedForwardLean=0){
 const root=new T.Group(),head=new T.Group(),headRollPivot=new T.Group(),headModel=new T.Group();root.name='animated-rider';
 // Scale anatomy around the saddle, not the rig: grip and ground targets stay in bike space.
 const size=RIDER_TUNING.bodyScale;
 headRollPivot.position.y=-.12*size;headModel.position.y=.12*size;root.add(head);head.add(headRollPivot);headRollPivot.add(headModel);
 const mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.8});
 const skin=mat(0xb97d55),cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
 const mesh=(parent:T.Object3D,g:T.BufferGeometry,m:T.Material)=>{const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o};
 const ell=(parent:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number,piece?:keyof typeof traveller)=>{const o=mesh(parent,piece?travellerGeometry(piece):new T.SphereGeometry(1,12,8),m);const offset=parent===root?1:size;o.position.set(x*offset,y*offset,z*offset);o.scale.set(a*size,b*size,c*size);return o};
 const neck=mesh(root,new T.CylinderGeometry(1,1,1,8),skin);
 const hips=ell(root,cloth,0,.86,-.21,.14,.11,.14,"hips"),torso=ell(root,cloth,0,1.13,-.17,.175,.25,.12,"torso");
 const openHelmet=ell(headModel,cloth,0,0,0,.133,.156,.133,"helmet");
 const integral=mesh(headModel,roadHelmetGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.15}));
 integral.scale.copy(openHelmet.scale);integral.visible=false;
 function setFullFace(enabled:boolean){integral.visible=enabled;openHelmet.visible=!enabled}
 const limbs=[-1,1].map(side=>{const hand=new T.Group();root.add(hand);const glove=ell(hand,cloth,0,0,0,.045,.04,.055,'glove');glove.scale.x*=-side;return {side,upperArm:mesh(root,travellerGeometry("upperArm"),cloth),forearm:mesh(root,travellerGeometry("forearm"),cloth),thigh:mesh(root,travellerGeometry("thigh"),cloth),shin:mesh(root,travellerGeometry("shin"),cloth),hand,foot:ell(root,cloth,side*.21,.29,.02,.055,.04,.09,"boot"),knee:new T.Vector3()}});
 const axis=new T.Vector3(0,1,0),delta=new T.Vector3(),hand=new T.Vector3(),shoulder=new T.Vector3(),elbow=new T.Vector3(),hip=new T.Vector3(),ankle=new T.Vector3(),straightKnee=new T.Vector3();let lean=0,foreAft=0,throttlePose=0,stopPose=0,headRollCompensation=0;
 const worldUp=new T.Vector3(0,1,0),forwardAxis=new T.Vector3(0,0,1),torsoWorldQ=new T.Quaternion(),parentWorldQ=new T.Quaternion(),projectedWorldUp=new T.Vector3(),projectedTorsoUp=new T.Vector3(),rollCross=new T.Vector3();
 function worldRoll(q:T.Quaternion){
  forwardAxis.set(0,0,1).applyQuaternion(q).normalize();
  projectedWorldUp.copy(worldUp).addScaledVector(forwardAxis,-worldUp.dot(forwardAxis));
  projectedTorsoUp.set(0,1,0).applyQuaternion(q);
  projectedTorsoUp.addScaledVector(forwardAxis,-projectedTorsoUp.dot(forwardAxis));
  if(projectedWorldUp.lengthSq()<1e-8||projectedTorsoUp.lengthSq()<1e-8)return 0;
  projectedWorldUp.normalize();projectedTorsoUp.normalize();
  rollCross.crossVectors(projectedWorldUp,projectedTorsoUp);
  return Math.atan2(forwardAxis.dot(rollCross),projectedWorldUp.dot(projectedTorsoUp));
 }
 function segment(mesh:T.Mesh,a:T.Vector3,b:T.Vector3,r:number){delta.copy(b).sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.set(r,delta.length(),r);mesh.quaternion.setFromUnitVectors(axis,delta.normalize())}
 // Human-scale limbs keep the bike from looking miniature; grip and foot anchors stay fixed.
 // Two rigid bones: throttle changes the elbow angle/plane, never the arm lengths.
 const wrist=new T.Vector3(),reach=new T.Vector3(),bend=new T.Vector3();
 const wristTurn=new T.Quaternion(),gripAxis=new T.Vector3(1,0,0);
 const openElbow=new T.Vector3();
 function solveArm(side:number,pose:number,standing=0){
  const upper=RIDER_TUNING.upperArmLength,lower=RIDER_TUNING.forearmLength;
  reach.copy(wrist).sub(shoulder);let distance=reach.length();reach.normalize();
  // At extreme body/steering poses the shoulder follows the reach slightly instead
  // of stretching a bone or pulling the hand off its handlebar.
  const reachable=T.MathUtils.clamp(distance,Math.abs(upper-lower)+.001,upper+lower-.001);
  shoulder.addScaledVector(reach,distance-reachable);distance=reachable;
  bend.set(side*.16,-.24-RIDER_TUNING.throttleElbowDrop*pose,RIDER_TUNING.throttleElbowBack*pose);
  if(standing>0){
   // Aim outside the chest and slightly back; the turning grip defines the reach axis.
   openElbow.set(side*.36,-.035-.04*pose,-.14+.035*pose).applyQuaternion(torso.quaternion);
   bend.lerp(openElbow,standing);
  }
  bend.addScaledVector(reach,-bend.dot(reach)).normalize();
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  elbow.copy(shoulder).addScaledVector(reach,along).addScaledVector(bend,height);
 }
 const neckBase=new T.Vector3(),neckTop=new T.Vector3();
 const eye=new T.Vector3(),neckPivot=new T.Vector3();let fallBlend=0,wheelieSide=0,wheelieWeight=0,leftSupport=1,reverseBlend=0,reversePhase=0,landingFlex=0;
 const reverseFoot=new T.Vector3(),reverseKnee=new T.Vector3(),reverseHand=new T.Vector3(),reverseWrist=new T.Quaternion();
 function update(speed:number,steer:number,dt:number,firstPerson=false,bodyInput=0,throttle=0,fallen=false,wheelie=0,chassisLean=0,burnout=false,pose?:import('./rider-posture').RiderPose,wheelieImpulse=0,airborne=false,verticalVelocity=0,landingImpact=0){
  reverseBlend=T.MathUtils.lerp(reverseBlend,!fallen&&speed<-.05?1:0,1-Math.exp(-8*Math.max(0,dt)));
  reversePhase+=Math.max(0,-speed)*Math.max(0,dt)*7;
  leftSupport=T.MathUtils.lerp(leftSupport,burnout&&steer<0?0:1,1-Math.exp(-14*Math.max(0,dt)));
  foreAft=T.MathUtils.lerp(foreAft,T.MathUtils.clamp(bodyInput,-1,1),1-Math.exp(-RIDER_TUNING.response*Math.max(0,dt)));
  const sideTarget=fallen?0:T.MathUtils.smoothstep(wheelie,.08,.65);
  wheelieSide=T.MathUtils.lerp(wheelieSide,sideTarget,1-Math.exp(-RIDER_TUNING.wheelieSideResponse*Math.max(0,dt)));
  const wheelieBlend=fallen?0:T.MathUtils.smoothstep(wheelie,.08,.65);
  const wheelieBackTarget=fallen?0:Math.max(
   T.MathUtils.clamp(-foreAft,0,1)*wheelieBlend,
   wheelieBlend*.55,
   T.MathUtils.clamp(wheelieImpulse,0,1),
  );
  wheelieWeight=T.MathUtils.lerp(wheelieWeight,wheelieBackTarget,1-Math.exp(-RIDER_TUNING.wheelieResponse*Math.max(0,dt)));
  fallBlend=T.MathUtils.lerp(fallBlend,fallen?1:0,1-Math.exp(-4*Math.max(0,dt)));
  throttlePose=T.MathUtils.lerp(throttlePose,T.MathUtils.clamp(throttle,0,1),1-Math.exp(-10*Math.max(0,dt)));
  const stopTarget=1-T.MathUtils.smoothstep(Math.abs(speed),.12,.65);stopPose=T.MathUtils.lerp(stopPose,stopTarget,1-Math.exp(-5*Math.max(0,dt)));
  const grounded=1-T.MathUtils.smoothstep(wheelie,0,BODY_TUNING.airborneThreshold);
  const seatedTarget=seatedCornerLean(speed,steer,chassisLean,foreAft,pose?.stand??0)*grounded;
  const target=fallen?0:pose?pose.sideLean*grounded:seatedTarget;
  lean=T.MathUtils.lerp(lean,target,1-Math.exp(-RIDER_TUNING.response*Math.max(0,dt)));
  hips.position.y=.86;hips.position.z=-.21-RIDER_TUNING.seatSetback-foreAft*.035;hips.position.x=-lean*RIDER_TUNING.hipShift+wheelieSide*.06;hips.rotation.z=lean*.4;torso.position.x=hips.position.x-lean*.35+wheelieSide*.20;torso.rotation.z=lean-wheelieSide*RIDER_TUNING.wheelieSideLean;torso.rotation.x=.20+foreAft*.5;torso.position.z=-.17-RIDER_TUNING.seatSetback+foreAft*.12;torso.position.y=.86+(.27-Math.max(0,foreAft)*.06)*size+Math.max(0,eyeHeight-1.48)*.15;
  hips.position.z-=wheelieWeight*RIDER_TUNING.wheelieHipShift;
  hips.position.y-=wheelieWeight*.018;
  torso.position.z-=wheelieWeight*RIDER_TUNING.wheelieTorsoShift;
  torso.position.y+=wheelieWeight*.012;
  torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,.32,wheelieWeight);
  const stand=fallen?0:pose?.stand??0,rise=fallen?0:pose?.rise??0,brace=fallen?0:pose?.brace??0;
  hips.position.y+=rise;hips.position.z+=stand*.18+Math.min(0,brace)*.045;
  torso.position.y+=rise*.75;torso.position.z+=stand*.24+brace*.055;
  torso.rotation.x+=stand*.25+brace*.11;
  const sportLean=seatedForwardLean*(1-stand*.5);
  torso.rotation.x+=sportLean;
  torso.position.z+=Math.sin(sportLean)*.27*size+sportLean*(.28+.12*stand);
  hips.position.z+=sportLean*.28;
  torso.position.y-=(1-Math.cos(sportLean))*.27*size;
  const airReaction=airborne?T.MathUtils.clamp(Math.abs(verticalVelocity)/8,0,1):0;
  landingFlex=Math.max(landingFlex,T.MathUtils.clamp(landingImpact/9,0,.4));
  landingFlex*=Math.exp(-10*Math.max(0,dt));
  hips.position.y+=airReaction*.025-landingFlex*.025;
  torso.position.y+=airReaction*.018-landingFlex*.018;
  torso.rotation.x+=airReaction*.035+landingFlex*.08;
  torso.rotation.y=Math.PI/4*reverseBlend;
  torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,.12,reverseBlend);
  // Attach head and neck to the oriented torso, including tuck, lean and wheelie poses.
  // The helmet remains upright in wheelies, but its attachment moves with the chest.
  neckBase.set(0,.19*size,0).applyQuaternion(torso.quaternion).add(torso.position);
  head.position.set(0,.35*size,.015*size).applyQuaternion(torso.quaternion).add(torso.position);
  root.position.set(0,seatLift-.2*fallBlend,-.8*fallBlend);root.rotation.set(-.95*fallBlend,0,.12*fallBlend);
  root.updateWorldMatrix(true,false);
  const parentRoll=root.parent?(root.parent.getWorldQuaternion(parentWorldQ),worldRoll(parentWorldQ)):0;
  torso.getWorldQuaternion(torsoWorldQ);
  const effectiveTorsoRoll=worldRoll(torsoWorldQ)+chassisLean-parentRoll,rollMagnitude=Math.abs(effectiveTorsoRoll);
  const rollActivation=T.MathUtils.smoothstep(rollMagnitude,RIDER_TUNING.headRollDeadZone,RIDER_TUNING.headRollDeadZone*2);
  const headRollTarget=fallen?0:-Math.sign(effectiveTorsoRoll)*Math.min(RIDER_TUNING.headRollMax,rollMagnitude*RIDER_TUNING.headRollFactor)*rollActivation*grounded;
  headRollCompensation+=(headRollTarget-headRollCompensation)*(1-Math.exp(-Math.max(0,dt)/RIDER_TUNING.headRollTimeConstant));
  head.rotation.z=torso.rotation.z*(pose?.75:1);headRollPivot.rotation.z=headRollCompensation;head.rotation.x=fallen?0:Math.min(wheelie,Math.PI/2);
  // Head is a sibling of the torso: 135 degrees total, not an extra 135.
  head.rotation.y=Math.PI*.75*reverseBlend;
  neckTop.set(0,-.12*size,0).applyQuaternion(head.quaternion).add(head.position);
  segment(neck,neckBase,neckTop,.047*size);head.visible=!firstPerson;neck.visible=!firstPerson;
  eye.copy(head.position);eye.y+=seatLift-rise*.25;eye.z+=.10*size;
  neckPivot.copy(neckTop);neckPivot.y+=(.04+FIRST_PERSON_CAMERA_HEIGHT_OFFSET)*size;neckPivot.z-=.015*size;
  for(const l of limbs){const side=l.side,inside=side*steer>0&&lean*steer<0?Math.abs(lean)/RIDER_TUNING.maxLean:0;hip.set(side*.12+hips.position.x,.84+rise,hips.position.z+.01);const leftStop=(1-stand)*stopPose*(side===1?leftSupport:1-leftSupport);ankle.set(side*(.21+leftStop*.27),.3-leftStop*(.3-(.035+.04*size)),-.05+leftStop*.10);if(burnout){
    const x=side*.48,y=.04*size;
    ankle.x=T.MathUtils.lerp(ankle.x,x*Math.cos(chassisLean)+y*Math.sin(chassisLean),leftStop);
    ankle.y+=leftStop*(y*(Math.cos(chassisLean)-1)-x*Math.sin(chassisLean));
   }
   ankle.y-=seatLift*leftStop;
   l.knee.set(side*(kneeWidth+inside*RIDER_TUNING.kneeOpening+leftStop*.20)+hips.position.x*.4,.60+rise*.48-leftStop*.15,.16*size+stand*.12+(pose?.absorption??0)*.8-RIDER_TUNING.seatSetback*.45+leftStop*.05);if(leftStop>0){straightKnee.copy(hip).lerp(ankle,.5);straightKnee.z+=.1;l.knee.lerp(straightKnee,leftStop*.75)}
   if(wheelieWeight>0){
    straightKnee.copy(hip).lerp(ankle,.58);
    straightKnee.x+=side*.025;
    straightKnee.z+=.10;
    l.knee.lerp(straightKnee,wheelieWeight*RIDER_TUNING.wheelieKneeExtension);
   }
   segment(l.thigh,hip,l.knee,.064*size);segment(l.shin,l.knee,ankle,.052*size);l.foot.position.copy(ankle);l.foot.position.y-=.035;
   if(reverseBlend>0){
    const phase=reversePhase+(side===1?0:Math.PI),stride=Math.sin(phase);
    reverseFoot.set(side*.39,.075-seatLift+.10*Math.max(0,Math.cos(phase)),-.08+stride*.24);
    ankle.lerp(reverseFoot,reverseBlend);
    reverseKnee.copy(hip).lerp(ankle,.5);reverseKnee.z+=.12;
    l.knee.lerp(reverseKnee,reverseBlend);
    segment(l.thigh,hip,l.knee,.064*size);segment(l.shin,l.knee,ankle,.052*size);
    l.foot.position.copy(ankle);l.foot.position.y-=.035;
   }
   // Hands are evaluated in the same parent coordinates as the turning handlebar.
   hand.set(side*gripHalfWidth,handleY,gripLocalZ).applyQuaternion(steering.quaternion).add(steering.position);hand.y-=seatLift;
   const twist=side===-1?throttlePose:0;
   l.hand.position.copy(hand);
   l.hand.quaternion.copy(steering.quaternion).multiply(wristTurn.setFromAxisAngle(gripAxis,-RIDER_TUNING.throttleWrist*twist));
   if(side===1&&reverseBlend>0){
    reverseHand.copy(hip).lerp(l.knee,.55);reverseHand.y+=.06*size;
    hand.lerp(reverseHand,reverseBlend);l.hand.position.copy(hand);
    l.hand.quaternion.slerp(reverseWrist,reverseBlend);
   }
   if(l.hand.rotation.x===0)l.hand.rotation.x=0;
   // Follow the back of the rotating hand, not its grip centre, keeping the cuff attached.
   wrist.set(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(l.hand.quaternion).add(hand);
   shoulder.set(side*.16*size,.14*size,.05*size).applyQuaternion(torso.quaternion).add(torso.position);
   solveArm(side,twist,stand);
   segment(l.upperArm,shoulder,elbow,.051*size);segment(l.forearm,elbow,wrist,.043*size);
  }
 }
 // Blend the existing articulated rider into a standing or walking gait.
 const up=new T.Vector3(0,1,0),a=new T.Vector3(),targetJoint=new T.Vector3(),grip=new T.Vector3();
 const bodyQ=new T.Quaternion(),standingQ=new T.Quaternion(),worldOffset=new T.Vector3(),rootStart=new T.Vector3();
 const neutralRotation=new T.Quaternion();
 function onFoot(x:number,y:number,z:number,heading:number,mix:number,side:number,phase:number,stride:number,holding:number){
  if(!root.parent||mix<=0)return;
  headRollCompensation=0;headRollPivot.rotation.z=0;
  root.parent.updateWorldMatrix(true,false);root.parent.getWorldQuaternion(bodyQ).invert();
  standingQ.setFromAxisAngle(up,heading).premultiply(bodyQ);
  rootStart.copy(root.position);worldOffset.set(x,y,z);root.parent.worldToLocal(worldOffset);
  root.position.copy(worldOffset);root.position.y+=seatLift*(1-mix);
  root.quaternion.slerp(standingQ,mix);
  const arc=Math.sin(Math.PI*mix),swing=Math.sin(phase)*stride;
  const lift=arc*.12+Math.abs(swing)*.025*mix;
  // The walking skeleton has its own upright targets even if the bike is still overturned.
  hips.position.lerp(a.set(0,.86,-.04),mix);
  torso.position.lerp(a.set(0,.86+.27*size,0),mix);
  for(const part of [hips,torso]){
   part.position.y+=lift;part.position.x+=side*arc*.07;
   part.quaternion.slerp(neutralRotation,mix);
  }
  torso.rotation.z+=side*arc*.22;
  head.quaternion.slerp(neutralRotation,mix);
  if(holding>0){
   // Keep the boots beside the bike and lean the rider across the bars.
   hips.position.x-=side*.10*holding;
   torso.rotation.z=T.MathUtils.lerp(torso.rotation.z,side*.14,holding);
   torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,.24,holding);
   // Build the chest from the pelvis so bending keeps the waist together.
   a.set(0,.25*size,.025).applyQuaternion(torso.quaternion).add(hips.position);
   torso.position.lerp(a,holding);
   head.rotation.z=torso.rotation.z*.55;
  }
  head.position.set(0,.35*size,.015*size).applyQuaternion(torso.quaternion).add(torso.position);
  neckBase.set(0,.19*size,0).applyQuaternion(torso.quaternion).add(torso.position);
  neckTop.set(0,-.12*size,0).applyQuaternion(head.quaternion).add(head.position);
  segment(neck,neckBase,neckTop,.047*size);
  for(const l of limbs){
   const sign=l.side,step=swing*sign,raised=sign===-side?arc:0;
   hip.copy(hips.position);hip.x+=sign*.095;hip.y-=.015;
   a.set(sign*.12,.46+lift+.065*Math.max(0,step),.075+step*.13);
   l.knee.lerp(a,mix);l.knee.y+=raised*.45;l.knee.z-=raised*.23;
   ankle.copy(l.foot.position);ankle.y+=.035;
   a.set(sign*.12,.07+.09*Math.max(0,step),step*.23);
   ankle.lerp(a,mix);ankle.y+=raised*.78;ankle.z-=raised*.29;
   segment(l.thigh,hip,l.knee,.064*size);segment(l.shin,l.knee,ankle,.052*size);
   l.foot.position.copy(ankle);l.foot.position.y-=.035;
   if(holding>0)grip.set(sign*gripHalfWidth,handleY,gripLocalZ).applyQuaternion(steering.quaternion).add(steering.position);
   else grip.copy(l.hand.position).add(rootStart);
   root.parent.localToWorld(grip);root.worldToLocal(grip);
   const release=T.MathUtils.smoothstep(mix,sign===side?.28:0,sign===side?.90:.54);
   shoulder.set(sign*.16*size,.14*size,.05*size).applyQuaternion(torso.quaternion).add(torso.position);
   targetJoint.set(sign*.07,-1,-step*.29).normalize()
    .multiplyScalar(RIDER_TUNING.upperArmLength+RIDER_TUNING.forearmLength-.001).add(shoulder);
   targetJoint.z+=RIDER_TUNING.wristOffset;
   l.hand.position.copy(grip).lerp(targetJoint,release*(1-holding));
   if(holding>0)l.hand.quaternion.copy(root.quaternion).invert().multiply(steering.quaternion);
   else l.hand.quaternion.slerp(neutralRotation,release);
   wrist.set(0,0,-RIDER_TUNING.wristOffset);
   if(holding>0)wrist.applyQuaternion(l.hand.quaternion);
   wrist.add(l.hand.position);
   solveArm(sign,0);segment(l.upperArm,shoulder,elbow,.051*size);segment(l.forearm,elbow,wrist,.043*size);
  }
 }
 // The crash body owns the root transform; only local joints animate here.
 function accident(dt:number,grounded:boolean){
  const blend=1-Math.exp(-7*dt);
  headRollCompensation=0;headRollPivot.rotation.z=0;
  head.visible=neck.visible=true;
  torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,grounded?.18:.3,blend);
  for(const l of limbs){
   const side=l.side;
   hip.copy(hips.position);hip.x+=side*.10;
   l.knee.lerp(new T.Vector3(side*.18,hips.position.y-.30,hips.position.z+.12),blend);
   l.foot.position.lerp(new T.Vector3(side*.22,hips.position.y-.70,hips.position.z+.06),blend);
   segment(l.thigh,hip,l.knee,.064*size);segment(l.shin,l.knee,l.foot.position,.052*size);
   shoulder.set(side*.16*size,.14*size,.05*size).applyQuaternion(torso.quaternion).add(torso.position);
   l.hand.position.lerp(new T.Vector3(side*.29,torso.position.y+.02,torso.position.z+.32),blend);
   wrist.copy(l.hand.position);solveArm(side,0);segment(l.upperArm,shoulder,elbow,.051*size);segment(l.forearm,elbow,wrist,.043*size);
  }
 }
 update(0,0,0);return {accident,onFoot,root,head,headRollPivot,setFullFace,neck,neckPivot,hips,torso,limbs,eye,update,get lean(){return lean},get foreAft(){return foreAft},get stopPose(){return stopPose}};
}
