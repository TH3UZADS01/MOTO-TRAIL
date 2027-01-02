import {soilMaterials} from './bike-dirt';
import {helmets,skinTones,skinToneIndex} from './outfits';
import {trailHelmetGeometry} from './trail-helmet';
import {jetHelmet} from './jet-helmet';
import {stormHelmet} from './storm-helmet';
import {wardrobe} from './rider-outfit';
import {ignitionModel} from './ignition-model';
import type {Ignition} from './ignition';
import {handGeometry,type HandLevers} from './rider-hand';
import {joint,rigidChain} from './rider-anatomy';
import {cornerWeight,pivotCounterweight,seatedCornerLean,tankTuckWeight} from './rider-posture';
import {BODY_TUNING} from './body-control';
import * as T from 'three';
import {roadHelmetGeometry} from './road-helmet';
import {fittedCalf,fittedJacket,jeansLeg,napeHair,tiedBun,openFace,ponytail,ridingJeans,looseHair} from './female-rider';
import traveller from './assets/traveller.json';

export const FIRST_PERSON_CAMERA_HEIGHT_OFFSET=.15;
// Ankle path in bike coordinates from the far peg, just behind the saddle. Allow a little
// overlap with the seat to keep the thigh below the hip. Reverse it to mount, mirror for either side.
const saddleSweep=new T.CatmullRomCurve3([
 new T.Vector3(-.22,.31,-.06),new T.Vector3(-.34,.42,-.22),
 new T.Vector3(-.32,.53,-.47),new T.Vector3(-.22,.75,-.76),
 new T.Vector3(.04,.90,-.94),new T.Vector3(.31,.83,-.91),
 new T.Vector3(.51,.54,-.58),new T.Vector3(.55,.23,-.20),
 new T.Vector3(.60,.07,.12)
]);

// Each rigid piece keeps the local origin and proportions of its animation anchor.
function travellerGeometry(name:keyof typeof traveller,shape?:typeof openFace,faceOnly=false){
 const part=traveller[name],positions:number[]=[],colors:number[]=[];
 const swatches=part.colors.map(hex=>new T.Color('#'+hex));
 for(const [a,b,c,slot] of part.triangles){
  if(faceOnly&&(slot>3||slot===2&&![a,b,c].every(i=>part.positions[i*3+1]>0&&part.positions[i*3+1]<.09)))continue;
  const tint=swatches[slot];
  for(const i of [a,b,c]){
   const x=part.positions[i*3],y=part.positions[i*3+1],z=part.positions[i*3+2];
   if(shape)positions.push(...shape(x,y,z,slot));
   else positions.push(x,y,z);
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
export const RIDER_TUNING={bodyScale:.85,seatSetback:.15,intensity:.30,response:7,maxLean:.28,fullEffectSpeed:12,counterweightLean:.39,steerSpeedScale:5.8,hipShift:.22,kneeOpening:.10,upperArmLength:.335,forearmLength:.305,wristOffset:.045,throttleWrist:.85,throttleElbowDrop:.08,throttleElbowBack:.10,wheelieSideShift:.34,wheelieSideLean:.18,wheelieSideResponse:6,wheelieResponse:7,wheelieHipShift:.14,wheelieTorsoLean:.60,wheelieKneeExtension:.9,headRollFactor:.4,headRollMax:20*Math.PI/180,headRollDeadZone:3*Math.PI/180,headRollTimeConstant:.15};
export type RiderRig=ReturnType<typeof createRider>;
export function createRider(steering:T.Group,eyeHeight=1.48,handleY=1.02,_jacketColor=0xc88b48,kneeWidth=.22,seatLift=0,gripLocalZ=-.12,gripHalfWidth=.31,seatedForwardLean=0,pegZ=-.05,gripSlope?:{drop:number;sweep:number;sideOffsetZ?:number},pegWidth=.21,pegHeight=.3){
 const root=new T.Group(),head=new T.Group(),headRollPivot=new T.Group(),headModel=new T.Group();root.name='animated-rider';
 // Scale anatomy around the saddle, not the rig: grip and ground targets stay in bike space.
 const size=RIDER_TUNING.bodyScale;
 root.add(head);headRollPivot.position.y=-.12*size;headModel.position.y=.12*size;headRollPivot.add(headModel);
 const mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.8});
 const skin=mat(skinTones[1].color),cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
 const clean=cloth.clone(),clothingDirt=soilMaterials([cloth]);
 const mesh=(parent:T.Object3D,g:T.BufferGeometry,m:T.Material)=>{const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o};
 const ell=(parent:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number,piece?:keyof typeof traveller)=>{const o=mesh(parent,piece?travellerGeometry(piece):new T.SphereGeometry(1,12,8),m);const offset=parent===root?1:size;o.position.set(x*offset,y*offset,z*offset);o.scale.set(a*size,b*size,c*size);return o};
 const hips=joint(root,'Pelvis'),spine=joint(hips,'Spine',0,.025*size),chest=joint(spine,'Chest',0,.24*size);
 const pants=mesh(hips,ridingJeans(false),cloth);
 pants.scale.setScalar(size);
 const jacket=ell(chest,cloth,0,0,0,.175,.25,.12,'torso');
 const {bind,bindHelmet,setOutfit:dress,updateHood,setTiedHair,needsBun}=wardrobe(chest,cloth,size,jacket);
 bind(jacket,'torso');bind(pants,'hips');
 const neckJoint=joint(chest,'Neck',0,.205*size),skull=joint(neckJoint,'Head',0,.145*size,.015*size);
 skull.add(headRollPivot);
 const collar=mesh(neckJoint,new T.CylinderGeometry(1,1,1,8),skin);
 collar.position.y=.045*size;collar.scale.set(.047*size,.09*size,.047*size);
 // Preserve the rider-space pose API used by the camera, workshop and contact diagnostics.
 const torso=Object.assign(new T.Object3D(),{material:jacket.material}),neck=new T.Object3D();
 root.add(torso);torso.scale.copy(jacket.scale);neck.scale.copy(collar.scale);
 const bodyOffset=new T.Vector3();
 const longReach=gripHalfWidth>.32||seatedForwardLean>0;
 function placeChest(){
  torso.rotation.x=T.MathUtils.clamp(torso.rotation.x,-.55,1.32);
  torso.rotation.z=T.MathUtils.clamp(torso.rotation.z,-.78,.78);
  spine.quaternion.copy(hips.quaternion).invert().multiply(torso.quaternion);
  bodyOffset.copy(spine.position).applyQuaternion(hips.quaternion);
  torso.position.copy(chest.position).applyQuaternion(torso.quaternion).add(bodyOffset).add(hips.position);
 }
 let tankTuck=0,extraTuckPitch=0;
 function placeHead(walkSwing=0,tuck=0){
  tankTuck=tuck;
  skull.position.y=.145*size;
  // Extend the neck toward the rider's back as the shoulders roll forward.
  skull.position.z=(.015-.047*tuck)*size;
  head.position.copy(skull.position).add(neckJoint.position).applyQuaternion(torso.quaternion).add(torso.position);
  skull.quaternion.copy(torso.quaternion).invert().multiply(head.quaternion);
  neck.position.set(0,.25*size,0).applyQuaternion(torso.quaternion).add(torso.position);
  neck.quaternion.copy(torso.quaternion);
  neckTop.set(0,-.12*size,0).applyQuaternion(head.quaternion).add(head.position);
  skull.visible=head.visible;collar.visible=neck.visible;
  if(female&&isFemale&&loose){
   syncHair();
   const sway=.065*walkSwing+wind*(.075*Math.sin(hairPhase)-lean*.35);
   const lift=Math.max(.08,1.04-.85*Math.max(0,torso.rotation.x));
   female.back.position.set(0,(.235-.05*tuck)*size,(-.104+.022*tuck)*size);
   female.back.rotation.set(wind*(lift+.045*Math.sin(hairPhase*1.5)),0,sway,'ZXY');
   female.front.rotation.set(-wind*.065,0,sway*.3);
  }
  if(female?.tail.visible){
   // Stay outside the jacket even when the rider tucks with the head upright.
   const back=T.MathUtils.clamp(torso.rotation.x-head.rotation.x,0,1.25);
   const lift=Math.min(1.38,back+wind*(.85+.045*Math.sin(hairPhase*1.7)));
   female.tail.rotation.set(lift,0,.12*walkSwing+wind*(.11*Math.sin(hairPhase)-lean*.55),'ZXY');
  }
 }
 // Compose the player's gaze after the pose. Leave the camera anchor and
 // steering targets alone, especially when switching to first person.
 let gazeYaw=0,gazePitch=0;
 const gaze={yaw:0,pitch:0};
 const gazeAngles=new T.Euler(0,0,0,'YXZ'),gazeRotation=new T.Quaternion();
 function followCamera(dt:number,yaw:number,pitch:number,enabled:boolean){
  if(!enabled||!head.visible){
   gazeYaw=gazePitch=0;
   gaze.yaw=gaze.pitch=0;
   return;
  }
  const turn=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  // Ease back to neutral in the blind spot instead of snapping across ±π.
  const side=1-T.MathUtils.smoothstep(Math.abs(turn),2.25,Math.PI);
  const response=1-Math.exp(-10*Math.min(.1,Math.max(0,dt)));
  gazeYaw=T.MathUtils.lerp(gazeYaw,T.MathUtils.clamp(turn*.85,-1.14,1.14)*side,response);
  gazePitch=T.MathUtils.lerp(gazePitch,T.MathUtils.clamp(pitch*.64,-.38,.43),response);
  const weight=(1-reverseBlend)*(1-.78*tankTuck);
  gaze.yaw=gazeYaw*weight;
  gaze.pitch=gazePitch*weight;
  applyGaze(gaze.yaw,gaze.pitch);
 }
 // Remote angles already include the rider's smoothing and tank tuck.
 function applyGaze(yaw:number,pitch:number){
  const down=Math.max(0,pitch);
  // Pivot near the ears and lift the jaw clear of the collar on downward looks.
  const nod=down/.43;
  skull.position.y+=.044*size*nod;
  skull.position.z+=.022*size*nod*Math.cos(yaw);
  gazeAngles.set(pitch-.068*nod,yaw,0,'YXZ');
  skull.quaternion.multiply(gazeRotation.setFromEuler(gazeAngles));
 }
 const openHelmet=ell(headModel,clean,0,0,0,.133,.156,.133,"helmet");
 const integral=mesh(headModel,roadHelmetGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.15}));
 integral.scale.copy(openHelmet.scale);integral.visible=false;
 bindHelmet(openHelmet,helmets.open.shell,helmets.open.decal);
 bindHelmet(integral,helmets.full.shell,helmets.full.decal,0x373940);
 let trail:T.Mesh|undefined;
 let jet:ReturnType<typeof jetHelmet>|undefined;
 let storm:ReturnType<typeof stormHelmet>|undefined;
 function setFullFace(enabled:boolean,offRoad=false,openSport=false,stormSport=false){
  const useStorm=enabled&&!offRoad&&!openSport&&stormSport;
  if(useStorm&&!storm){
   storm=stormHelmet();
   storm.scale.copy(openHelmet.scale);
   storm.scale.y*=1.10;
   storm.traverse(o=>o.layers.mask=openHelmet.layers.mask);
   headModel.add(storm);
   bindHelmet(storm,helmets.storm.shell,helmets.storm.decal);
  }
  if(storm)storm.visible=useStorm;
  if(openSport&&!jet){
   jet=jetHelmet();
   jet.scale.copy(openHelmet.scale);
   headModel.add(jet);
   const face=mesh(jet,travellerGeometry('helmet',openFace,true),clean);
   jet.traverse(o=>o.layers.mask=openHelmet.layers.mask);
   bindHelmet(jet,helmets.jet.shell,helmets.jet.decal);
   bindHelmet(face,helmets.jet.shell,helmets.jet.decal);
  }
  if(jet)jet.visible=openSport;
  if(offRoad&&!trail){
   trail=mesh(headModel,trailHelmetGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.08,side:T.DoubleSide}));
   bindHelmet(trail,helmets.trail.shell,helmets.trail.decal,0xb1b6b5);
   trail.name='Capacete de trilha';
   trail.scale.copy(openHelmet.scale);trail.layers.mask=openHelmet.layers.mask;
  }
  if(trail)trail.visible=offRoad&&!openSport;
  integral.visible=enabled&&!offRoad&&!openSport&&!useStorm;
  openHelmet.visible=!enabled&&!offRoad&&!openSport&&!isFemale;
  if(female)female.helmet.visible=!enabled&&!offRoad&&!openSport&&isFemale;
 }
 // Lazily attach the alternative clothing to the same joints, preserving
 // the existing camera, hand/foot targets and rear-view mirror layers.
 function femaleModel(){
  function part(parent:T.Object3D,name:string,geometry:T.BufferGeometry){
   const piece=mesh(parent,geometry,parent===headModel?clean:cloth);
   piece.name=name;piece.scale.setScalar(size);piece.layers.mask=jacket.layers.mask;
   piece.userData.cosmetic=true;
   return piece;
  }
  const top=part(chest,'Riding jacket',fittedJacket());
  const jeans=part(hips,'Riding jeans',ridingJeans());
  bind(top,'torso');bind(jeans,'hips');
  const legs=limbs.map(l=>{
   const fitted=jeansLeg(true,l.side);
   const leg=part(l.leg.upper,'Jeans leg',fitted);
   leg.position.copy(l.thighSkin.position);leg.scale.copy(l.thighSkin.scale);
   const calf=part(l.leg.lower,'Jeans calf',fittedCalf());
   calf.position.copy(l.shinSkin.position);calf.scale.copy(l.shinSkin.scale);
   return {thigh:bind(leg,'thigh'),calf:bind(calf,'shin',l.side),fitted};
  });
  const helmet=part(headModel,'Open helmet',travellerGeometry('helmet',openFace));
  bindHelmet(helmet,helmets.open.shell,helmets.open.decal);
  helmet.scale.copy(openHelmet.scale);
  const hair=part(headModel,'Nape',napeHair());
  const tail=part(headModel,'Ponytail',ponytail());
  const bun=part(headModel,'Coque',tiedBun());
  const back=part(chest,'Cabelo solto',looseHair(false));
  const front=part(chest,'Cabelo sobre os ombros',looseHair(true));
  for(const locks of [back,front]){
   locks.position.set(0,.235*size,-.104*size);
   locks.material=clean;
   locks.userData.hair=true;
  }
  bun.userData.hair=hair.userData.hair=tail.userData.hair=true;
  tail.position.set(0,-.113*size,-.145*size);
  return {top,jeans,legs,helmet,hair,tail,bun,back,front};
 }
 let female:ReturnType<typeof femaleModel>|undefined,isFemale=false,loose=false,wind=0,hairPhase=0;
 function syncHair(){
  if(!female)return;
  const covered=needsBun();
  female.bun.visible=isFemale&&!loose&&covered;
  setTiedHair(female.bun.visible);
  female.hair.visible=isFemale&&!female.bun.visible;
  female.tail.visible=isFemale&&!loose&&!covered;
  female.front.visible=isFemale&&loose&&head.visible&&covered;
  female.back.visible=isFemale&&loose&&head.visible&&!covered;
 }
 function setOutfit(...args:Parameters<typeof dress>){
  loose=args[0]?.hair==='loose';
  skin.color.setHex(skinTones[skinToneIndex(args[2])].color);
  dress(...args);
  syncHair();
 }
 function setFemale(enabled:boolean){
  if(enabled===isFemale)return;
  isFemale=enabled;
  female??=femaleModel();
  jacket.visible=pants.visible=!enabled;
  female.top.visible=female.jeans.visible=enabled;
  syncHair();
  for(const {thigh,calf} of female.legs)thigh.visible=calf.visible=enabled;
  for(const limb of limbs){
   limb.thighSkin.visible=limb.shinSkin.visible=!enabled;
   // Let the glove cuff overlap the sleeve when the relaxed wrist turns in.
   limb.glove.scale.z=limb.gloveDepth*(enabled?1.16:1);
  }
  setFullFace(integral.visible||!!storm?.visible,trail?.visible,jet?.visible,storm?.visible);
  wind=hairPhase=0;
  placeHead();
 }
 const limbs=[-1,1].map(side=>{
  const label=side===1?'Left':'Right';
  const shoulderJoint=joint(chest,label+' Shoulder',side*.16*size,.14*size,.05*size);
  const hipJoint=joint(hips,label+' Hip',side*.12,-.02,.01);
  const piece=(name:'upperArm'|'forearm'|'shin')=>bind(mesh(root,travellerGeometry(name),cloth),name,side);
  const glove=mesh(root,handGeometry(),cloth);
  glove.scale.set(-side*.045*size,.04*size,.055*size);
  const boot=ell(root,cloth,0,0,0,.055,.04,.09,'boot');
  bind(glove,'glove');
  const arm=rigidChain(shoulderJoint,piece('upperArm'),piece('forearm'),glove,label+' Arm',
   RIDER_TUNING.upperArmLength,RIDER_TUNING.forearmLength,.051*size,.043*size,new T.Vector3(0,0,RIDER_TUNING.wristOffset),.45,Math.PI-.085);
  const thighSkin=bind(mesh(root,jeansLeg(false),cloth),'thigh',side);
  const shinSkin=piece('shin');
  const leg=rigidChain(hipJoint,thighSkin,shinSkin,boot,label+' Leg',
   .49,.47,.064*size,.052*size,new T.Vector3(0,-.035,0),.48,Math.PI-.09);
  const cuffPivot=joint(leg.tip,label+' Sneaker cuff');
  bind(boot,'boot',side,cuffPivot);
  const hand=new T.Group(),foot=new T.Group();root.add(hand,foot);foot.scale.copy(boot.scale);
  const lever:{enabled:boolean;reach:number;pull:number;move?:(amount:number)=>void}={enabled:true,reach:0,pull:0};
  const gripCenter=new T.Vector3(side*gripHalfWidth,handleY,gripLocalZ+side*(gripSlope?.sideOffsetZ??0));
  const gripRotation=new T.Quaternion();
  if(gripSlope){
   // Apply throttle around the local grip axis after mirroring the clip-ons.
   hand.rotation.order='YZX';
   gripRotation.setFromEuler(new T.Euler(0,side*Math.atan(gripSlope.sweep),
    -side*Math.atan2(gripSlope.drop,Math.hypot(1,gripSlope.sweep)),'YZX'));
  }
  // Fingers point down, thumbs forward and palms towards the thighs.
  const relaxedHand=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,side*Math.PI/2,0,'YXZ'));
  return {side,arm,leg,hand,lever,gripCenter,gripRotation,foot,cuffPivot,thighSkin,shinSkin,glove,gloveDepth:glove.scale.z,relaxedHand,gripTarget:new T.Vector3(),ankleTarget:new T.Vector3(),plantWeight:0,plantTarget:new T.Vector3(),plantHint:new T.Vector3(),knee:new T.Vector3(),upperArm:arm.upperPose,forearm:arm.lowerPose,thigh:leg.upperPose,shin:leg.lowerPose};
 });
 const hand=new T.Vector3(),shoulder=new T.Vector3(),elbow=new T.Vector3(),hip=new T.Vector3(),ankle=new T.Vector3(),straightKnee=new T.Vector3();let lean=0,foreAft=0,throttlePose=0,stopPose=0,dabPose=0,headRollCompensation=0;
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
 const wrist=new T.Vector3(),bend=new T.Vector3(),openElbow=new T.Vector3();
 let pivotWeight=0;
 const wristTurn=new T.Quaternion(),gripAxis=new T.Vector3(1,0,0),neutralRotation=new T.Quaternion();
 function placeArm(l:typeof limbs[number],twist:number,standing=0,lowerArm=false,release=0,pressure?:number,dt=0){
  const {lever,glove}=l;
  if(pressure===undefined){
   lever.reach=lever.pull=0;
  }else{
   // Reach before closing the fingers, then let the lever out before regripping.
   const active=pressure>.015;
   const contact=active||lever.pull>.12;
   const step=Math.max(0,dt);
   lever.reach=T.MathUtils.clamp(lever.reach+step*(contact?14:-11),0,1);
   const target=active&&lever.reach>.7?Math.min(pressure,1):0;
   lever.pull=T.MathUtils.damp(lever.pull,target,27,step);
   if(!active&&lever.pull<.001)lever.pull=0;
  }
  const weights=glove.morphTargetInfluences!;
  weights[0]=release;
  weights[1]=lever.reach*(1-lever.pull);
  weights[2]=lever.reach*lever.pull;
  lever.move?.(weights[2]);
  shoulder.copy(l.arm.socket.position).applyQuaternion(torso.quaternion).add(torso.position);
  bend.set(l.side*.16,-.24-RIDER_TUNING.throttleElbowDrop*twist,RIDER_TUNING.throttleElbowBack*twist);
  if(lowerArm)bend.set(0,-.25,.08);
  openElbow.set(l.side*.36,-.035-.04*twist,-.14+.035*twist).applyQuaternion(torso.quaternion);
  elbow.copy(shoulder).add(bend.lerp(openElbow,standing));
  wrist.set(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(l.hand.quaternion).add(l.hand.position);
  l.gripTarget.copy(l.hand.position);
  l.arm.apply(shoulder,wrist,elbow,torso.quaternion,l.hand.quaternion);
  l.hand.position.set(0,0,RIDER_TUNING.wristOffset).applyQuaternion(l.hand.quaternion).add(wrist);
 }
 const calfAxis=new T.Vector3(),inverseAnkle=new T.Quaternion();
 function placeLeg(l:typeof limbs[number],bootRotation=neutralRotation,roadUp?:T.Vector3,minHeight=0){
  hip.copy(l.leg.socket.position).applyQuaternion(hips.quaternion).add(hips.position);
  l.ankleTarget.copy(ankle);
  l.leg.apply(hip,ankle,l.knee,hips.quaternion,bootRotation,roadUp,minHeight);
  if(l.cuffPivot.visible){
   // Aim the cuff at the knee in foot space, preserving the shoe's heading.
   calfAxis.set(0,-1,0).applyQuaternion(inverseAnkle.copy(l.leg.tip.quaternion).invert());
   l.cuffPivot.quaternion.setFromUnitVectors(worldUp,calfAxis);
  }
  if(isFemale&&female){
   // Cancel the twist of the +Y bone as it swings down. Local +Z then
   // follows the hamstring on both sides, including when the knee bends.
   const {thigh,fitted}=female.legs[l.side===-1?0:1];
   const {x,z}=l.thigh.quaternion;
   if(thigh.geometry===fitted&&x*x+z*z>1e-8)thigh.quaternion.set(0,-z,0,x).normalize();
   else thigh.quaternion.identity();
  }
  l.foot.quaternion.copy(bootRotation);
  l.foot.position.set(0,-.035,0).applyQuaternion(bootRotation).add(ankle);
 }
 const neckTop=new T.Vector3();
 const eye=new T.Vector3(),neckPivot=new T.Vector3();let fallBlend=0,wheelieSide=0,wheelieWeight=0,leftSupport=1,reverseBlend=0,reversePhase=0,landingFlex=0;
 const reverseFoot=new T.Vector3(),reverseKnee=new T.Vector3(),reverseHand=new T.Vector3(),reverseWrist=new T.Quaternion();
 function gripInBike(target:T.Vector3,limb:typeof limbs[number]){
  target.copy(limb.gripCenter).applyQuaternion(steering.quaternion).add(steering.position);
 }
 function gripPosition(limb:typeof limbs[number]){
  gripInBike(hand,limb);
  hand.y-=seatLift;
 }
 const armReach=Math.sqrt(RIDER_TUNING.upperArmLength**2+RIDER_TUNING.forearmLength**2+
  2*RIDER_TUNING.upperArmLength*RIDER_TUNING.forearmLength*Math.cos(.085));
 function gripReachSquared(){
  let reach=0;
  for(const limb of limbs){
   gripPosition(limb);
   const twist=limb.side===-1?throttlePose:0;
   wristTurn.setFromAxisAngle(gripAxis,-RIDER_TUNING.throttleWrist*twist).premultiply(limb.gripRotation).premultiply(steering.quaternion);
   wrist.set(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(wristTurn).add(hand);
   shoulder.copy(limb.arm.socket.position).add(chest.position).applyQuaternion(torso.quaternion)
    .add(bodyOffset).add(hips.position);
   reach=Math.max(reach,wrist.distanceToSquared(shoulder));
  }
  return reach;
 }
 function reachGripsFromSeat(){
  const limit=armReach**2;
  const current=gripReachSquared();
  if(current<=limit)return;
  const original=torso.rotation.x;
  // The outboard shoulder travels farther from the bars during a pivot.
  // Let the torso pitch forward only as far as needed to keep the grip.
  let low=original,high=Math.min(1.32,original+.36+.32*pivotWeight);
  torso.rotation.x=high;
  const extended=gripReachSquared();
  if(extended>=current){torso.rotation.x=original;return}
  if(extended<=limit){
   for(let i=0;i<8;i++){
    torso.rotation.x=(low+high)*.5;
    if(gripReachSquared()>limit)low=torso.rotation.x;
    else high=torso.rotation.x;
   }
   torso.rotation.x=high;
  }
  placeChest();
 }
 let previousGear:number|undefined,shiftTime=0,shiftDirection=0,shiftPitch=0,brakePitch=0;
 const transferDuration=.34;
 let transfer=0,stoppedShift=false;
 function pedals(dt:number,gear:number|undefined,brake:number,canTransfer:boolean){
  // Local +Z points to the toes: positive pitch presses the pedal down.
  if(gear===undefined){
   shiftTime=shiftPitch=brakePitch=0;
   stoppedShift=false;
   transfer=0;
  }else{
   if(previousGear!==undefined&&gear!==previousGear){
    // Neutral to first is a downstroke, first to neutral is a half lift.
    shiftDirection=previousGear===0&&gear===1?1:previousGear===1&&gear===0?-.5:Math.sign(previousGear-gear);
    shiftTime=.25;
    stoppedShift=canTransfer;
   }
   if(!canTransfer||shiftTime===0)stoppedShift=false;
   // A second shift can reuse the planted right boot, even during the return.
   const wait=stoppedShift?(1-transfer)*transferDuration:0;
   transfer=T.MathUtils.clamp(transfer+(stoppedShift?dt:-dt)/transferDuration,0,1);
   shiftTime=Math.max(0,shiftTime-Math.max(0,dt-wait));
   const stroke=Math.sin(Math.PI*shiftTime/.25);
   shiftPitch=T.MathUtils.damp(shiftPitch,.32*shiftDirection*stroke,38,dt);
   brakePitch=T.MathUtils.damp(brakePitch,.26*T.MathUtils.clamp(brake,0,1),20,dt);
  }
  previousGear=gear;
 }
 let controls:ReturnType<typeof ignitionModel>|undefined;
 const keyTarget=new T.Vector3(),keyRotation=new T.Quaternion(),keyAngles=new T.Euler();
 function update(speed:number,steer:number,dt:number,firstPerson=false,bodyInput=0,throttle=0,fallen=false,wheelie=0,chassisLean=0,burnout=false,pose?:import('./rider-posture').RiderPose,wheelieImpulse=0,airborne=false,verticalVelocity=0,landingImpact=0,kick=0,gear?:number,brake=0,levers?:HandLevers,ignition?:Ignition){
  if(ignition){
   controls??=ignitionModel(steering,handleY,gripLocalZ,gripHalfWidth);
   controls.update(ignition);
  }else if(controls)controls.root.visible=false;
  const canTransfer=Math.abs(speed)<=.12&&!burnout&&!airborne&&!wheelie&&!kick;
  if(burnout||airborne||wheelie||kick)transfer=0;
  pedals(Math.max(0,dt),fallen||speed<-.05?undefined:gear,brake,canTransfer);
  reverseBlend=T.MathUtils.lerp(reverseBlend,!fallen&&speed<-.05?1:0,1-Math.exp(-8*Math.max(0,dt)));
  reversePhase+=Math.max(0,-speed)*Math.max(0,dt)*7;
  // Fade the normal left-hand stop lean without pulling either foot off
  // the ground immediately when the throttle or brake is released.
  const pivotResponse=1-Math.exp(-14*Math.max(0,dt));
  pivotWeight=T.MathUtils.lerp(pivotWeight,burnout?1:0,pivotResponse);
  const rightSupport=burnout?steer<0:pivotWeight>.25&&chassisLean>0;
  leftSupport=T.MathUtils.lerp(leftSupport,rightSupport?0:1,pivotResponse);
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
  // Roll the wrist forward while covering the fixed brake pivot. This only
  // affects the pose, including when holding throttle during a burnout.
  const coveringBrake=(levers?.frontBrake??0)>.015;
  throttlePose=T.MathUtils.damp(throttlePose,coveringBrake?0:T.MathUtils.clamp(throttle,0,1),coveringBrake?42:10,Math.max(0,dt));
  const stopTarget=1-T.MathUtils.smoothstep(Math.abs(speed),.12,.65);stopPose=T.MathUtils.lerp(stopPose,stopTarget,1-Math.exp(-5*Math.max(0,dt)));
  // Slow corner dab: from 9 km/h down, only while turning, the inside foot
  // starts reaching for the ground; straight-line riding keeps both pegs.
  const turning=Math.max(T.MathUtils.smoothstep(Math.abs(steer),.30,.65),T.MathUtils.smoothstep(Math.abs(chassisLean),.10,.22));
  const dabTarget=fallen||airborne||burnout?0:turning*(1-T.MathUtils.smoothstep(Math.abs(speed),1.1,2.5));
  dabPose=T.MathUtils.lerp(dabPose,dabTarget,1-Math.exp(-6*Math.max(0,dt)));;
  const grounded=1-T.MathUtils.smoothstep(wheelie,0,BODY_TUNING.airborneThreshold);
  const seatedTarget=pose?.sideLean??(burnout?pivotCounterweight(steer):seatedCornerLean(speed,steer,chassisLean,foreAft));
  const target=fallen?0:seatedTarget*grounded;
  const response=burnout?BODY_TUNING.burnoutLeanResponse:RIDER_TUNING.response;
  lean=T.MathUtils.lerp(lean,target,1-Math.exp(-response*Math.max(0,dt)));
  const stand=fallen?0:pose?.stand??0,brace=fallen?0:pose?.brace??0;
  const flex=fallen||airborne?0:(pose?.absorption??0)*grounded;
  const rise=fallen?0:(pose?.rise??0)-flex*(1-stand)*.35;
  // Shift onto the inner thigh only as the torso follows the bank.
  const corner=fallen||burnout||airborne?0:cornerWeight(speed,chassisLean,foreAft)*grounded*(1-stand)*
   T.MathUtils.smoothstep(lean*Math.sign(chassisLean),0,.20);
  const insideSide=-Math.sign(chassisLean);
  hips.position.y=.86;hips.position.z=-.21-RIDER_TUNING.seatSetback-foreAft*.035;hips.position.x=-lean*RIDER_TUNING.hipShift*stand+wheelieSide*.06;hips.rotation.set(0,0,lean*.4*stand);torso.rotation.z=lean-wheelieSide*RIDER_TUNING.wheelieSideLean;torso.rotation.x=(longReach?.20:.11)+foreAft*.5;
  hips.position.z-=wheelieWeight*RIDER_TUNING.wheelieHipShift;
  hips.position.x+=insideSide*.105*corner;
  hips.position.y-=.032*corner;
  torso.rotation.x+=corner*(.36-.24*Math.max(0,foreAft));
  if(!fallen&&!airborne&&!burnout)
   torso.rotation.x+=extraTuckPitch*T.MathUtils.smoothstep(foreAft,0,1)*(1-stand)*grounded;
  hips.position.y-=wheelieWeight*.018;
  torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,longReach?RIDER_TUNING.wheelieTorsoLean:.32,longReach?Math.max(wheelieWeight,wheelieSide):wheelieWeight);
  hips.position.y+=rise;hips.position.z+=stand*(.08+seatedForwardLean*.27)+Math.min(0,brace)*.045;
  torso.rotation.x+=stand*.25+brace*.11+flex*(3-2*stand);
  // Blend out the cruiser recline as the rider reaches forward during a wheelie.
  const sportLean=seatedForwardLean*(1-stand*.5)*(seatedForwardLean<0?1-wheelieWeight:1);
  torso.rotation.x+=sportLean;
  hips.position.z+=Math.max(0,sportLean)*.28;
  const airReaction=airborne?T.MathUtils.clamp(Math.abs(verticalVelocity)/8,0,1):0;
  landingFlex=Math.max(landingFlex,T.MathUtils.clamp(landingImpact/9,0,.4));
  landingFlex*=Math.exp(-10*Math.max(0,dt));
  hips.position.y+=airReaction*.025-landingFlex*.025;
  torso.rotation.x+=airReaction*.035+landingFlex*.08;
  torso.rotation.y=Math.PI/4*reverseBlend;
  torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,.12,reverseBlend);
  placeChest();
  // The bars can still be turned after steering input is released.
  if(!fallen&&!wheelieWeight&&reverseBlend<.01&&(Math.abs(steer)>.001||Math.abs(steering.quaternion.y)>.0005))reachGripsFromSeat();
  root.position.set(0,seatLift-.2*fallBlend,-.8*fallBlend);root.rotation.set(-.95*fallBlend,0,.12*fallBlend);
  root.updateWorldMatrix(true,false);
  const parentRoll=root.parent?(root.parent.getWorldQuaternion(parentWorldQ),worldRoll(parentWorldQ)):0;
  torso.getWorldQuaternion(torsoWorldQ);
  const effectiveTorsoRoll=worldRoll(torsoWorldQ)+chassisLean-parentRoll,rollMagnitude=Math.abs(effectiveTorsoRoll);
  const rollActivation=T.MathUtils.smoothstep(rollMagnitude,RIDER_TUNING.headRollDeadZone,RIDER_TUNING.headRollDeadZone*2);
  const headRollTarget=fallen?0:-Math.sign(effectiveTorsoRoll)*Math.min(RIDER_TUNING.headRollMax,rollMagnitude*RIDER_TUNING.headRollFactor)*rollActivation*grounded;
  headRollCompensation+=(headRollTarget-headRollCompensation)*(1-Math.exp(-Math.max(0,dt)/RIDER_TUNING.headRollTimeConstant));
  head.rotation.z=torso.rotation.z*(pose?.75:1);headRollPivot.rotation.z=headRollCompensation;head.rotation.x=fallen?0:Math.min(wheelie,Math.PI/2)+flex*.5;
  head.rotation.y=Math.PI*.75*reverseBlend;
  head.visible=neck.visible=!firstPerson;
  const tuck=fallen?0:T.MathUtils.smoothstep(torso.rotation.x,.55,1.18)*grounded;
  head.rotation.x+=.065*tuck;
  updateHood(fallen?0:speed,Math.max(0,dt),lean,tuck);
  if(isFemale){
   wind+=(T.MathUtils.smoothstep(speed,0,26)-wind)*(1-Math.exp(-5*Math.max(0,dt)));
   hairPhase=(hairPhase+dt*(6+wind*6))%(Math.PI*20);
  }
  placeHead(0,tuck);
  eye.copy(head.position);eye.x+=wheelieSide*.20;eye.y+=seatLift-rise*.25;eye.z+=.10*size;
  neckPivot.copy(neckTop);neckPivot.y+=(.04+FIRST_PERSON_CAMERA_HEIGHT_OFFSET)*size;neckPivot.z-=.015*size;
  for(const l of limbs){
   const side=l.side,inside=side*steer>0&&lean*steer<0?tankTuckWeight(foreAft)*Math.abs(lean)/RIDER_TUNING.maxLean:0;
   const kneeOut=side===insideSide?corner:0;
   l.leg.socket.position.x=side*.12;
   hip.set(side*.12+hips.position.x,.84+rise-.032*corner,hips.position.z+.01);
   // Overlap both soles on the ground before lifting either boot.
   const support=side===1?leftSupport:1-leftSupport;
   const planted=side===1?support*(1-T.MathUtils.smoothstep(transfer,.52,1)):
    Math.max(support,T.MathUtils.smoothstep(transfer,0,.48));
   const dab=side===insideSide?dabPose*(side===1&&transfer>0?planted:1):0;
   const leftStop=(1-stand)*Math.max(stopPose*planted,dab);
   // Invert the chassis roll at the same pivot used by Ride. On a high
   // saddle, keep the boot closer until the lean brings the ground in reach.
   const roll=burnout||pivotWeight>.01?chassisLean:0;
   const legReach=Math.max(0,seatLift)*(1-T.MathUtils.smoothstep(-side*roll,0,BODY_TUNING.burnoutLean*.8));
   const x=side*(BODY_TUNING.pivotLateral-legReach*.87);
   ankle.set(
    T.MathUtils.lerp(side*pegWidth,x*Math.cos(roll)+ankleHeight*Math.sin(roll),leftStop),
    T.MathUtils.lerp(pegHeight,ankleHeight*Math.cos(roll)-x*Math.sin(roll)-seatLift,leftStop),
    T.MathUtils.lerp(pegZ,BODY_TUNING.pivotForward-legReach*1.95,leftStop)
   );
   l.knee.set(side*(kneeWidth+inside*RIDER_TUNING.kneeOpening+leftStop*.20)+hips.position.x*.4,.60+rise*.48-leftStop*.15,.16*size+stand*.12+(pose?.absorption??0)*.8-RIDER_TUNING.seatSetback*.45+leftStop*.05);if(leftStop>0){straightKnee.copy(hip).lerp(ankle,.5);straightKnee.z+=.1;l.knee.lerp(straightKnee,leftStop*.75)}
   if(kneeOut>0){
    l.knee.x+=side*.105*kneeOut;
    l.knee.y-=.105*kneeOut;
    l.knee.z-=.075*kneeOut;
   }
   if(wheelieWeight>0){
    straightKnee.copy(hip).lerp(ankle,.58);
    straightKnee.x+=side*.025;
    straightKnee.z+=.10;
    l.knee.lerp(straightKnee,wheelieWeight*RIDER_TUNING.wheelieKneeExtension);
   }
   if(reverseBlend>0){
    const phase=reversePhase+(side===1?0:Math.PI),stride=Math.sin(phase);
    reverseFoot.set(side*.39,.075-seatLift+.10*Math.max(0,Math.cos(phase)),-.08+stride*.24);
    ankle.lerp(reverseFoot,reverseBlend);
    reverseKnee.copy(hip).lerp(ankle,.5);reverseKnee.z+=.12;
    l.knee.lerp(reverseKnee,reverseBlend);
   }
   if(side===-1&&kick>0){
    ankle.x-=.07*kick;ankle.y+=.19*kick;ankle.z+=.09*kick;
    l.knee.y+=.16*kick;l.knee.z+=.09*kick;
   }
   l.plantWeight=fallen||airborne||pivotWeight>.01||burnout?0:Math.max(leftStop,reverseBlend);
   l.plantTarget.copy(ankle);
   l.plantHint.copy(l.knee);
   // Keep the ankle on its peg. Ground support and the kick starter take priority.
   const pedalPitch=(side===1?shiftPitch:brakePitch*(1-kick))*(1-leftStop)*(1-reverseBlend);
   placeLeg(l,bootTurn.setFromEuler(bootAngles.set(pedalPitch,0,-roll*leftStop)));
   // Hands are evaluated in the same parent coordinates as the turning handlebar.
   gripPosition(l);
   const twist=side===-1?throttlePose:0;
   l.hand.position.copy(hand);
   l.hand.quaternion.copy(steering.quaternion).multiply(l.gripRotation).multiply(wristTurn.setFromAxisAngle(gripAxis,-RIDER_TUNING.throttleWrist*twist));
   if(side===1&&reverseBlend>0){
    reverseHand.copy(hip).lerp(l.knee,.55);reverseHand.y+=.06*size;
    hand.lerp(reverseHand,reverseBlend);l.hand.position.copy(hand);
    l.hand.quaternion.slerp(reverseWrist,reverseBlend);
   }
   const reach=side===1&&!fallen&&reverseBlend<.05?ignition?.reach??0:0;
   const press=side===-1&&!fallen?ignition?.press??0:0;
   if(reach&&controls&&ignition){
    keyTarget.copy(controls.socket.position);
    keyTarget.y+=controls.gripHeight+ignition.lift;
    keyTarget.applyQuaternion(steering.quaternion).add(steering.position);
    keyTarget.y-=seatLift;
    l.hand.position.lerp(keyTarget,reach);
    l.hand.position.y+=.078*Math.sin(Math.PI*reach);
    keyRotation.setFromEuler(keyAngles.set(.24,-.38-ignition.turn*1.1,.14,'YXZ')).premultiply(steering.quaternion);
    l.hand.quaternion.slerp(keyRotation,reach);
   }
   if(press){
    l.hand.position.addScaledVector(a.set(.036,.008,.006).applyQuaternion(steering.quaternion),press);
    l.hand.rotateX(-.23*press);
    l.hand.rotateY(.21*press);
   }
   if(l.hand.rotation.x===0)l.hand.rotation.x=0;
   const pressure=fallen||!levers||!l.lever.enabled||side===1&&reverseBlend>.05?undefined:
    (side===1?levers.clutchLever:levers.frontBrake)??0;
   placeArm(l,twist,stand,false,.68*Math.sin(Math.PI*reach),reach?undefined:pressure,dt);
  }
 }
 // Blend the existing articulated rider into a standing or walking gait.
 const up=new T.Vector3(0,1,0),a=new T.Vector3(),targetJoint=new T.Vector3(),grip=new T.Vector3();
 const bodyQ=new T.Quaternion(),standingQ=new T.Quaternion(),worldOffset=new T.Vector3(),rootStart=new T.Vector3();
 const leg=limbs[0].leg,ankleHeight=.035+.04*size,standingReach=leg.maxReach-.0006;
 const standingHeight=standingReach+ankleHeight-leg.socket.position.y;
 const bikeToRider=new T.Quaternion(),bootTurn=new T.Quaternion(),bootAngles=new T.Euler();
 const roadUp=new T.Vector3();
 function clearInsideLeg(roll:number,compression:number,pitchDelta:number){
  if(pivotWeight>.01)return;
  bootTurn.setFromEuler(bootAngles.set(-pitchDelta,0,roll)).invert();
  roadUp.copy(worldUp).applyQuaternion(bootTurn);
  const floor=compression-seatLift*roadUp.y;
  for(const l of limbs){
   if(l.side*roll>=0||l.plantWeight>.001)continue;
   ankle.copy(l.plantTarget);
   const lift=Math.max(0,floor+.112-ankle.dot(roadUp));
   if(!lift&&l.knee.dot(roadUp)>=floor+.09)continue;
   // Draw the boot slightly inward, then lift it along the bike rather
   // than pushing it through the engine on low saddles.
   const inward=Math.min(.032,lift*Math.abs(roadUp.x));
   ankle.x-=l.side*inward;
   ankle.y+=(lift-inward*Math.abs(roadUp.x))/roadUp.y;
   l.knee.copy(l.plantHint);
   placeLeg(l,neutralRotation,roadUp,floor+.09);
  }
 }
 // The foot was planted in road coordinates before the chassis settled.
 // Undo roll and suspension travel at the ankle, then solve the knee again.
 function alignSupportFoot(roll:number,compression:number,pitchDelta:number){
  for(const l of limbs){
   const weight=l.plantWeight;
   if(weight<.001)continue;
   bootTurn.setFromEuler(bootAngles.set(-pitchDelta,0,roll)).invert();
   ankle.copy(l.plantTarget);
   ankle.y+=seatLift+compression;
   ankle.applyQuaternion(bootTurn);
   ankle.y-=seatLift;
   ankle.lerp(l.plantTarget,1-weight);
   l.knee.copy(l.plantHint);
   // Blend back to the pedal angle as the boot leaves the ground.
   placeLeg(l,bootTurn.slerp(l.foot.quaternion,1-weight));
  }
 }
 const footPath=new T.Vector3(),plant=new T.Vector3();
 function relaxHand(l:typeof limbs[number],step:number,amount:number){
  shoulder.copy(l.arm.socket.position).applyQuaternion(torso.quaternion).add(torso.position);
  wristTurn.setFromAxisAngle(gripAxis,Math.atan(step*.29)).multiply(l.relaxedHand);
  // Keep the relaxed forearms clear of the wider seat of the riding jeans.
  const clearance=isFemale?.195:.09;
  targetJoint.set(l.side*clearance,-1,-step*.29).normalize().multiplyScalar(l.arm.maxReach-.0004).add(shoulder);
  targetJoint.add(a.set(0,0,RIDER_TUNING.wristOffset).applyQuaternion(wristTurn));
  l.hand.position.lerp(targetJoint,amount);
  l.hand.quaternion.slerp(wristTurn,amount);
 }
 function onFoot(x:number,y:number,z:number,heading:number,mix:number,side:number,phase:number,stride:number,holding:number,
  floor?:(x:number,z:number,referenceY:number)=>number,spraying=false,sitting=false){
  if(!root.parent||mix<=0)return;
  headRollCompensation=0;headRollPivot.rotation.z=0;
  root.parent.updateWorldMatrix(true,false);root.parent.getWorldQuaternion(bodyQ).invert();
  standingQ.setFromAxisAngle(up,heading).premultiply(bodyQ);
  rootStart.copy(root.position);worldOffset.set(x,y,z);root.parent.worldToLocal(worldOffset);
  root.position.copy(worldOffset);root.position.y+=seatLift*(1-mix);
  root.quaternion.slerp(standingQ,mix);
  const arc=Math.sin(Math.PI*mix),swing=Math.sin(phase)*stride;
  const stepZ=swing*T.MathUtils.lerp(.23,.15,holding),passing=Math.cos(phase)*stride;
  const lift=arc*.075*(1-T.MathUtils.smoothstep(mix,.50,.90))+Math.abs(passing)*.008*mix*holding;
  hips.position.lerp(a.set(0,T.MathUtils.lerp(standingHeight,1.01,holding),T.MathUtils.lerp(-leg.socket.position.z,-.04,holding)),mix);
  hips.position.y+=lift;hips.position.x+=side*arc*.07;
  hips.quaternion.slerp(neutralRotation,mix);torso.quaternion.slerp(neutralRotation,mix);
  // Shift weight onto the ground-side leg and open the pelvis so that
  // the far knee can turn outwards while the rider braces on the bars.
  hips.rotation.y-=side*arc*.55;
  hips.rotation.z-=side*arc*.22;
  torso.rotation.z+=side*arc*.14;
  torso.rotation.x+=arc*.54;
  torso.rotation.y-=side*arc*.24;
  head.quaternion.slerp(neutralRotation,mix);
  if(sitting){
   hips.position.set(0,.505,-.03);
   torso.rotation.x=.1;
  }
  if(holding>0){
   // Push through the shoulders with the weight over the boots.
   hips.position.x-=side*.05*holding;
   torso.rotation.z=T.MathUtils.lerp(torso.rotation.z,side*.14,holding);
   torso.rotation.x=T.MathUtils.lerp(torso.rotation.x,.50+seatedForwardLean*.55,holding);
   head.rotation.z=torso.rotation.z*.35;
   head.rotation.x=torso.rotation.x*.20;
  }
  placeChest();
  if(holding>0){
   // Stand back far enough to open the elbows while the farther grip stays reachable.
   let setback=-Infinity;
   for(const l of limbs){
    gripInBike(grip,l);
    root.parent.localToWorld(grip);root.worldToLocal(grip);
    wristTurn.copy(root.quaternion).invert().multiply(steering.quaternion);
    grip.add(a.set(0,0,-RIDER_TUNING.wristOffset).applyQuaternion(wristTurn));
    shoulder.copy(l.arm.socket.position).applyQuaternion(torso.quaternion).add(torso.position);
    const dx=grip.x-shoulder.x,dy=grip.y-shoulder.y;
    const reach=l.arm.maxReach*.975;
    setback=Math.max(setback,grip.z-shoulder.z-Math.sqrt(Math.max(0,reach*reach-dx*dx-dy*dy)));
   }
   const shift=T.MathUtils.clamp(setback,-.24,.55)*holding;
   hips.position.z+=shift;torso.position.z+=shift;
  }
  // Keep the boots under the hips, with room for small steering adjustments
  // before moving the stance. Sample the ground at the actual boot positions.
  const baseZ=sitting?.44:holding*T.MathUtils.clamp(0,hips.position.z-.05,hips.position.z+.08);
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const dx=.12*cos+stepZ*sin,dz=stepZ*cos-.12*sin;
  const left=floor?T.MathUtils.clamp(floor(x+baseZ*sin+dx,z+baseZ*cos+dz,y)-y,-.14,.14):0;
  const right=floor?T.MathUtils.clamp(floor(x+baseZ*sin-dx,z+baseZ*cos-dz,y)-y,-.14,.14):0;
  const leftLift=left+.085*Math.max(0,passing),rightLift=right+.085*Math.max(0,-passing);
  const strideDrop=standingReach-Math.sqrt(standingReach**2-stepZ**2);
  const heightShift=(Math.min(leftLift,rightLift)-strideDrop*(1-holding))*mix;
  hips.position.y+=heightShift;torso.position.y+=heightShift;
  // Keep the saddle clearance through the leg swing. Once both feet are
  // alongside the bike, bring the thigh pivots under the trouser seat.
  const hipWidth=T.MathUtils.lerp(.12,.105*size,T.MathUtils.smoothstep(mix,.85,1));
  for(const l of limbs)l.leg.socket.position.x=l.side*hipWidth;
  const crossing=mix<1;
  const sweep=T.MathUtils.clamp((mix-.06)/.83,0,1);
  if(crossing){
   bikeToRider.copy(root.quaternion).invert();
   saddleSweep.getPoint(sweep,footPath);
   footPath.x*=side;
   footPath.sub(root.position).applyQuaternion(bikeToRider);
   root.parent.getWorldPosition(plant);
   plant.x+=side*.57*cos;
   plant.z-=side*.57*sin;
   plant.y=(floor?.(plant.x,plant.z,y)??y)+ankleHeight;
   root.worldToLocal(plant);
   // Let the support leg carry the hips, including on high seats and slopes.
   const support=limbs[side>0?1:0].leg.socket.position;
   hip.copy(support).applyQuaternion(hips.quaternion).add(hips.position);
   const horizontal=(hip.x-plant.x)**2+(hip.z-plant.z)**2;
   const limit=plant.y+Math.sqrt(Math.max(0,standingReach**2-horizontal));
   const weight=T.MathUtils.smoothstep(mix,0,.14)*(1-T.MathUtils.smoothstep(mix,.84,.96));
   const lower=T.MathUtils.clamp(hip.y-limit,0,.12)*weight;
   hips.position.y-=lower;torso.position.y-=lower;
  }
  placeHead(swing*mix);
  for(const l of limbs){
   const sign=l.side,step=swing*sign;
   a.set(sign*.12,.46+lift+.065*Math.max(0,step),baseZ+.075+step*.13);
   l.knee.lerp(a,mix);
   ankle.copy(l.foot.position);ankle.y+=.035;
   a.set(sign*.12,ankleHeight+(sign===1?leftLift:rightLift),baseZ+sign*stepZ);
   bootTurn.identity();
   if(crossing&&sign===-side){
    const raised=Math.sin(Math.PI*sweep);
    const pickup=T.MathUtils.smoothstep(mix,.02,.15),land=T.MathUtils.smoothstep(mix,.81,.94);
    ankle.lerp(footPath,pickup).lerp(a,land);
    hip.copy(l.leg.socket.position).applyQuaternion(hips.quaternion).add(hips.position);
    // Guide the knee out past the seat instead of folding it into the tank.
    a.copy(hip).lerp(ankle,.5);
    a.x-=side*.34*raised;
    a.y-=.26*raised**2-.14*raised**6;
    a.z+=.42-.34*raised**2;
    l.knee.lerp(a,pickup*(1-land));
    bootTurn.setFromEuler(bootAngles.set(raised*.63,-side*raised*.42,side*raised*.16,'YXZ'));
   }else if(crossing){
    const settle=T.MathUtils.smoothstep(mix,.87,1);
    ankle.lerp(plant,T.MathUtils.smoothstep(mix,0,.13)).lerp(a,settle);
    ankle.y+=.045*Math.sin(Math.PI*settle);
   }else ankle.copy(a);
   placeLeg(l,bootTurn);
   if(holding>0)gripInBike(grip,l);
   else grip.copy(l.hand.position).add(rootStart);
   root.parent.localToWorld(grip);root.worldToLocal(grip);
   const release=T.MathUtils.smoothstep(mix,sign===side?.68:.45,sign===side?.97:.82)*(1-holding);
   l.hand.position.copy(grip);
   if(holding>0)l.hand.quaternion.copy(root.quaternion).invert().multiply(steering.quaternion).multiply(l.gripRotation);
   relaxHand(l,step,release);
   if(sitting)l.hand.position.set(sign*.175,.62,.32);
   if(spraying)l.hand.position.set(sign*.075,1.17,sign===1?.41:.3);
   placeArm(l,0,0,false,spraying?0:release);
  }
 }
 // Cabin seats use the same articulated limbs as bikes. The wheel turns in a
 // tilted plane, so the grip points follow the actual rim, including depth.
 const wheelPlane=new T.Quaternion(),wheelTurn=new T.Quaternion(),shifter=new T.Vector3();
 let carGear:number|undefined,carShiftTime=1,shiftReach=0,keyReach=0,keyTwist=0;
 function inCabin(firstPerson:boolean,wheel?:T.Group){
  hips.position.set(0,.055,0);hips.quaternion.identity();
  const lean=wheel?keyReach:0;
  torso.rotation.set(-.09+.095*lean,-.08*lean,.045*lean);head.rotation.set(.11*lean,-.09*lean,0);headRollPivot.rotation.z=0;
  head.visible=neck.visible=!firstPerson;
  placeChest();placeHead();
  if(wheel)wheelPlane.copy(wheel.quaternion);
  for(const l of limbs){
   l.leg.socket.position.x=l.side*.106;
   l.knee.set(l.side*.14,.035,.39);ankle.set(l.side*.128,-.19,.64);placeLeg(l);
   if(wheel){
    l.hand.position.set(.17*l.side,.028,-.009).applyQuaternion(wheelPlane).add(wheel.position).sub(root.position);
    l.hand.quaternion.copy(wheelPlane).multiply(wheelTurn.setFromAxisAngle(gripAxis,-.32))
     .multiply(wheelTurn.setFromAxisAngle(rimAxis,-l.side*Math.PI/2));
    if(l.side<0&&keyReach>0){
     const arc=Math.sin(Math.PI*keyReach);
     l.hand.position.lerp(keyTarget,keyReach);
     // Sweep around the outside of the rim before reaching behind it.
     l.hand.position.x-=.115*arc;
     l.hand.position.z-=.061*arc;
     keyRotation.setFromEuler(keyAngles.set(keyTwist-1.55,.55,1.12,'XYZ'));
     l.hand.quaternion.slerp(keyRotation,keyReach);
    }else if(l.side<0&&shiftReach>0){
     shifter.set(-.012,.625,.463+.018*Math.sin(carShiftTime*10)).sub(root.position);
     l.hand.position.lerp(shifter,shiftReach);
     l.hand.position.z-=.105*Math.sin(Math.PI*shiftReach);
     l.hand.quaternion.slerp(wheelTurn.setFromAxisAngle(gripAxis,.42),shiftReach);
    }
   }else{
    l.hand.position.set(l.side*.15,.13,.295);l.hand.quaternion.identity();
   }
   placeArm(l,0);
  }
 }
 const rimAxis=new T.Vector3(0,0,1);
 function driveCar(wheel:T.Group,firstPerson:boolean,dt:number,gear?:number,key?:T.Group,reach=0){
  root.position.set(.331,.51,.062);root.quaternion.identity();
  keyReach=key?reach:0;
  if(key&&keyReach>0){
   keyTarget.copy(key.position).sub(root.position);
   keyTarget.x-=.025;
   keyTwist=key.rotation.x;
   carShiftTime=1;
  }else if(gear!==undefined&&carGear!==undefined&&gear!==carGear&&carShiftTime>.38)carShiftTime=0;
  carGear=gear;
  carShiftTime+=dt;
  shiftReach=T.MathUtils.smoothstep(carShiftTime,0,.22)*(1-T.MathUtils.smoothstep(carShiftTime,.32,.58));
  inCabin(firstPerson,wheel);
  neckPivot.set(.331,1.205,.065);
 }
 // Reversible timeline from seated (0) to standing outside the open door (1).
 // Animate in the truck frame, even when the passenger rig belongs to a parked bike.
 function carEntry(t:number,side:number,door:T.Group,x:number,y:number,z:number,heading:number,seatX=.331){
  const cabin=door.parent;
  if(!root.parent||!cabin||t<=0)return;
  const open=T.MathUtils.smoothstep(t,.04,.29)*(1-T.MathUtils.smoothstep(t,.71,.96));
  door.rotation.y=-side*1.06*open;
  const step=(from:number,to:number)=>T.MathUtils.smoothstep(t,from,to);
  const lerp=T.MathUtils.lerp,slide=step(.26,.68),rise=step(.5,.77),outside=step(.58,.81);
  worldOffset.set(x,y,z);cabin.worldToLocal(worldOffset);
  const duck=step(.15,.41)*(1-step(.59,.79));
  root.position.set(lerp(seatX,side*1.26,slide),lerp(.51,worldOffset.y,rise),
   lerp(.062,-.38,outside));
  cabin.getWorldQuaternion(bodyQ).invert();
  standingQ.setFromAxisAngle(up,heading).premultiply(bodyQ);
  root.quaternion.identity().slerp(standingQ,rise);
  hips.position.set(0,lerp(.055,standingHeight,rise),-leg.socket.position.z*rise);
  hips.rotation.y=side*.56*duck;
  torso.rotation.set(-.09*(1-rise)+.49*duck,-side*.34*outside*(1-step(.82,1)),side*.24*duck);
  head.rotation.x=.27*duck;
  placeChest();placeHead();
  for(const l of limbs){
   const outer=l.side===side;
   const swing=outer?step(.20,.52):step(.4,.73);
   const lift=Math.sin(Math.PI*swing);
   l.leg.socket.position.x=l.side*lerp(.106,.105*size,rise);
   l.knee.set(l.side*.14+side*.22*lift,lerp(.035,.46,rise),lerp(.39,.075,rise));
   ankle.set(lerp(seatX+l.side*.128,side*1.26+l.side*.12,swing),
    lerp(.32,ankleHeight+worldOffset.y,swing)+.2*lift,lerp(.702,-.08,swing)-.30*outside);
   ankle.sub(root.position);
   bootTurn.setFromAxisAngle(up,side*.8*lift);
   placeLeg(l,bootTurn);
   const release=step(outer?0:.14,outer ? .14 : .37);
   l.hand.position.add(a.set(seatX,.51,.062)).sub(root.position);
   relaxHand(l,0,release);
   // Brace over the sill until the outside foot can take the driver's weight.
   const brace=step(.12,.33)*(1-step(.65,.82));
   a.set(l.side*.19,.35-.12*rise,.33);
   l.hand.position.lerp(a,brace);
   const reach=outer?step(.01,.15)*(1-step(.32,.53)):step(.57,.73)*(1-step(.91,1));
   if(reach>0){
    grip.set(side*lerp(-.11,.025,outside),lerp(.76,.86,outside),lerp(-.59,-1.02,outside));
    door.updateMatrix();
    grip.applyMatrix4(door.matrix).sub(root.position).applyQuaternion(bodyQ.copy(root.quaternion).invert());
    l.hand.position.lerp(grip,reach);
   }
   placeArm(l,0,0,false,release);
  }
  if(root.parent!==cabin){
   cabin.localToWorld(root.position);
   root.parent.worldToLocal(root.position);
   cabin.getWorldQuaternion(standingQ);
   root.parent.getWorldQuaternion(bodyQ).invert();
   root.quaternion.premultiply(standingQ).premultiply(bodyQ);
  }
 }
 // The crash body owns the root transform; only local joints animate here.
 function onPassenger(seat:T.Object3D,firstPerson=false,driverPitch=0){
  if(!root.parent)return;
  seat.getWorldPosition(worldOffset);
  root.parent.worldToLocal(worldOffset);
  root.position.copy(worldOffset);
  root.parent.getWorldQuaternion(bodyQ).invert();
  seat.getWorldQuaternion(standingQ);
  root.quaternion.copy(bodyQ.multiply(standingQ));
  if(seat.userData.cabin)return inCabin(firstPerson);
  hips.position.set(0,.065,0);hips.quaternion.identity();
  // Lean in to reach the driver's waist, and follow when the driver tucks down.
  const tuck=Math.min(.85,Math.max(0,driverPitch-.15)*.85);
  torso.rotation.set(.22+tuck,0,0);
  hips.position.z=tuck*.12;hips.position.y=.065-tuck*.03;
  head.rotation.set(0,0,0);headRollPivot.rotation.set(0,0,0);
  head.visible=neck.visible=!firstPerson;
  placeChest();placeHead();
  for(const limb of limbs){
   limb.leg.socket.position.x=limb.side*.12;
   limb.knee.set(limb.side*.21,-.12,.24);
   ankle.set(limb.side*.20,-.48,.15);
   placeLeg(limb);
   // Hands grip the driver's waist: lower, tighter to the sides, further forward.
   limb.hand.position.set(limb.side*.15,.12-tuck*.12,.52+tuck*.22);
   limb.hand.quaternion.identity();
   placeArm(limb,0);
  }
 }
 function accident(dt:number,grounded:boolean,restingSide=0,recovery=0){
  updateHood(0,dt,0);
  wind*=Math.exp(-9*dt);
  const blend=1-Math.exp(-(grounded?12:7)*dt);
  const tuck=Math.sin(Math.PI*recovery),rise=T.MathUtils.smoothstep(recovery,.4,1);
  headRollCompensation=0;headRollPivot.rotation.z=0;
  head.visible=neck.visible=true;
  hips.quaternion.slerp(neutralRotation,blend);
  hips.position.lerp(a.set(0,T.MathUtils.lerp(.86,standingHeight,rise),T.MathUtils.lerp(-.21,-leg.socket.position.z,rise)),blend);
  torso.rotation.set(T.MathUtils.lerp(torso.rotation.x,grounded?.19*(1-rise)+.43*tuck:.32,blend),
   torso.rotation.y*(1-blend),torso.rotation.z*(1-blend));
  head.quaternion.slerp(neutralRotation,blend);
  placeChest();placeHead();
  for(const l of limbs){
   const side=l.side,lower=grounded&&side===-restingSide;
   // Extend the lower leg along the surface and bend the upper knee
   // forward. Gather both feet under the hips before standing.
   const bend=(grounded?(lower?.08:.21):.29)*(1-rise)+.28*tuck;
   l.knee.lerp(a.set(side*.12,hips.position.y-.4+bend*.45,hips.position.z+.20+bend),blend);
   ankle.copy(l.foot.position);ankle.y+=.035;
   ankle.lerp(a.set(side*.125,hips.position.y-T.MathUtils.lerp(.92,standingHeight-ankleHeight,rise)+bend,
    hips.position.z+T.MathUtils.lerp(lower?-.1:.09,leg.socket.position.z,rise)),blend);
   placeLeg(l);
   l.hand.quaternion.slerp(neutralRotation,blend);
   l.hand.position.lerp(a.set(side*(lower?.135:.23),torso.position.y+(lower?.22:.04)-.39*rise-.19*tuck,
    torso.position.z+(lower?.51:.36)*(1-rise)+.06),blend);
   if(rise>0)relaxHand(l,0,rise);
   placeArm(l,0,0,lower,rise);
  }
 }
 update(0,0,0);
 return {clothingDirt,anatomy:{pelvis:hips,spine,chest,neck:neckJoint,head:skull},accident,onFoot,driveCar,carEntry,onPassenger,followCamera,gaze,applyGaze,
  root,head,headRollPivot,setFullFace,setFemale,setOutfit,neck,neckPivot,hips,torso,limbs,eye,update,alignSupportFoot,clearInsideLeg,
  setExtraTuckPitch(radians:number){extraTuckPitch=radians},
  get lean(){return lean},get foreAft(){return foreAft},get stopPose(){return stopPose},
  get restSide(){return 1-2*T.MathUtils.smoothstep(transfer,.23,.77)},
  get restPose(){return stopPose*(1-pivotWeight)}
 };
}
