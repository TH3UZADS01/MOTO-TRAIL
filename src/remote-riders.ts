import {markSchoolBike} from './school-bike';
import {getVehicle} from './vehicles';
import {ENGINE_TUNING} from './powertrain';
import {TireParticles} from './tire-particles';
import {disableBikeLights,hideVehicle} from './parked-bikes';
import {applyBikePose} from './bike-pose';
import {steeringAngle} from './riding';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {enableShadows} from './graphics';
import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import type {RemotePlayer,RiderState} from './network';
import {contactSurface,ground} from './terrain';
const poseKeys=['stand','rise','sideLean','brace','absorption'] as const;
type Frame={time:number;state:RiderState};
type Peer={schoolBike?:boolean;pose:import("./rider-posture").RiderPose;blipTime:number;blipSequence:number;smoke:TireParticles;bike:ReturnType<typeof createBike>;label:T.Sprite;frames:Frame[];name:string;connected:boolean;vehicleId:string;assistVersion?:number};
export class RemoteRiders {
 peers=new Map<string,Peer>();
 private occupiedSeats=new Set<string>();
 private pending=new Map<string,RemotePlayer>();
 // Keep shader light counts constant across joins, departures and garage swaps.
 // Every lens stays emissive. The closest active sources illuminate the road.
 private beam=new T.SpotLight(0xffedcc,0);
 private glow=new T.PointLight(0xff1717,0,2.4,2);
 constructor(private scene:T.Scene){scene.add(this.beam,this.beam.target,this.glow)}
 private label(text:string){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const c=canvas.getContext('2d')!;c.fillStyle='#173c37dd';c.fillRect(0,0,512,96);c.font='bold 36px sans-serif';c.textAlign='center';c.fillStyle='#fff2cf';c.fillText(text,256,61,480);const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false}));sprite.scale.set(2.5,.47,1);sprite.renderOrder=2;return sprite}
 update(players:RemotePlayer[],now=performance.now()){
  this.pending.clear();
  const live=new Set(players.map(p=>p.id));for(const [id,p] of this.peers)if(!live.has(id))this.remove(id,p);
  for(const p of players){let peer=this.peers.get(p.id);
   if(peer&&(peer.vehicleId!==p.state.vehicleId||peer.schoolBike!==p.state.schoolBike)){this.remove(p.id,peer);peer=undefined}
   if(peer)this.applyFrame(peer,p,now);
   // Skip the temporary spawn, but keep parked bikes during reconnection.
   else if(!p.connected||p.state.sequence>=0)this.pending.set(p.id,p);
  }
 }
 private loadNext(now:number){
  const p=this.pending.values().next().value;
  if(!p)return;
  this.pending.delete(p.id);
  const bike=createBike(p.state.vehicleId,p.state.registration),label=this.label(p.name);
  disableBikeLights(bike);
  if(p.state.schoolBike)markSchoolBike(bike);
  enableShadows(bike.root);
  this.scene.add(bike.root,label);
  const peer:Peer={schoolBike:p.state.schoolBike,pose:{stand:0,rise:0,sideLean:0,brace:0,absorption:0},
   blipTime:0,blipSequence:p.state.revMatchSequence??0,smoke:new TireParticles(this.scene),bike,label,
   frames:[],name:p.name,connected:p.connected,vehicleId:p.state.vehicleId};
  this.peers.set(p.id,peer);
  this.applyFrame(peer,p,now);
 }
 private applyFrame(peer:Peer,p:RemotePlayer,now:number){
   if(peer.name!==p.name||peer.connected!==p.connected){this.scene.remove(peer.label);peer.label.material.map?.dispose();peer.label.material.dispose();peer.label=this.label(p.name+(p.connected?'':' · reconectando'));this.scene.add(peer.label);peer.name=p.name;peer.connected=p.connected;}
   peer.assistVersion=p.assistVersion;
   const sequence=p.state.revMatchSequence??0;if(sequence>peer.blipSequence&&p.connected)peer.blipTime=ENGINE_TUNING.revMatchDuration;peer.blipSequence=sequence;
   if(p.state.registration)peer.bike.licensePlate.setPlate(p.state.registration);
   peer.bike.cargo.visible=p.state.cargo===true;
   peer.bike.applyStyle(p.state);
   peer.bike.riderRig.clothingDirt.value=p.state.clothingDirt??0;
   peer.bike.dirt.value=p.state.dirt??0;
   applyBikeColor(peer.bike,p.state.color||DEFAULT_COLORS[p.state.vehicleId]);
   peer.bike.riderRig.setFullFace(p.state.fullFace===true,p.state.trailHelmet===true,p.state.jetHelmet===true,p.state.stormHelmet===true);
   peer.bike.riderRig.setFemale(p.state.femaleRider===true);
   peer.bike.riderRig.setOutfit(p.state.parts,p.state.riderColors,p.state.skinTone);
   peer.frames.push({time:now,state:p.state});if(peer.frames.length>20)peer.frames.shift();
 }
 private remove(id:string,p:Peer){p.bike.body.attach(p.bike.rider);this.scene.remove(p.bike.root,p.label);disposeBike(p.bike);p.smoke.dispose();p.label.material.map?.dispose();p.label.material.dispose();this.peers.delete(id)}
 clear(){
  this.pending.clear();
  this.beam.intensity=this.glow.intensity=0;
  for(const [id,p] of this.peers)this.remove(id,p)
 }
 render(now:number,dt:number,night=0,listener?:T.Vector3,localId?:string,localBike?:ReturnType<typeof createBike>,localPassengerOf?:string,wet=0){const target=now-120;
  this.loadNext(now);
  this.beam.intensity=this.glow.intensity=0;
  let beamDistance=Infinity,glowDistance=Infinity;
  this.occupiedSeats.clear();
  if(localPassengerOf)this.occupiedSeats.add(localPassengerOf);
  for(const peer of this.peers.values()){
   const driver=peer.frames.at(-1)?.state.passengerOf;
   if(driver)this.occupiedSeats.add(driver);
  }
  for(const [id,p] of this.peers){const frames=p.frames;if(!frames.length)continue;while(frames.length>2&&frames[1].time<target)frames.shift();const a=frames[0],b=frames[1]||a,t=T.MathUtils.clamp((target-a.time)/Math.max(1,b.time-a.time),0,1),s=a.state,e=b.state;
   p.blipTime=Math.max(0,p.blipTime-dt);const blip=p.connected&&!e.fallen?ENGINE_TUNING.blipThrottle*Math.sin(Math.PI*(1-p.blipTime/ENGINE_TUNING.revMatchDuration)):0;
   p.bike.dirt.wet.value=p.bike.riderRig.clothingDirt.wet.value=wet;
   const teleport=Math.hypot(s.x-e.x,s.z-e.z)>12,u=teleport?1:t;
   if(!e.crash&&p.bike.rider.parent!==p.bike.body)p.bike.body.attach(p.bike.rider);
   p.bike.root.position.set(T.MathUtils.lerp(s.x,e.x,u),T.MathUtils.lerp(s.y,e.y,u),T.MathUtils.lerp(s.z,e.z,u));
   p.bike.root.rotation.y=s.heading+Math.atan2(Math.sin(e.heading-s.heading),Math.cos(e.heading-s.heading))*u;
   const light=T.MathUtils.lerp(s.mechanical?.lightStrength??1,e.mechanical?.lightStrength??1,u);
   p.bike.headlight.update((e.headlightOn===undefined?night:1)*light,e.headlightOn??((e.rpm??1)>0),e.highBeam===true);p.bike.brakeLight.update(p.connected?T.MathUtils.lerp(Number(s.braking??false),Number(e.braking??false),u):0,dt);
   const speed=p.connected?T.MathUtils.lerp(s.speed,e.speed,u):0,steer=T.MathUtils.lerp(s.steer,e.steer,u),lift=T.MathUtils.lerp(s.wheelie??0,e.wheelie??0,u);
   const fallback=steeringAngle(speed,steer,lift);
   p.bike.setSteering(T.MathUtils.lerp(s.barAngle??fallback,e.barAngle??fallback,u));
   const bank=T.MathUtils.lerp(s.lean,e.lean,u);
   const burnout=p.connected&&!e.fallen?(e.burnoutSpeed??0):0;
   if(e.pose){for(const k of poseKeys)p.pose[k]=T.MathUtils.lerp(s.pose?.[k]??0,e.pose[k],u)}
   const pedals=u<.5?s:e;
   if(!e.crash||e.walker)p.bike.riderRig.update(speed,steer,dt,false,T.MathUtils.lerp(s.bodyLean??0,e.bodyLean??0,u),blip,!!e.fallen,lift,bank,burnout>0,e.pose?p.pose:undefined,0,e.airborne??false,T.MathUtils.lerp(s.verticalVelocity??0,e.verticalVelocity??0,u),T.MathUtils.lerp(s.landingImpact??0,e.landingImpact??0,u),0,
    p.connected&&!pedals.walker&&!pedals.passengerOf?pedals.gear:undefined,Number(!!pedals.braking),
    p.connected&&!pedals.walker&&!pedals.passengerOf?pedals:undefined);
   const dismount=T.MathUtils.lerp(s.walker?.blend??0,e.walker?.blend??0,u);
   const hold=T.MathUtils.lerp(s.walker?.hold??0,e.walker?.hold??0,u);
   applyBikePose(p.bike,T.MathUtils.lerp(s.pitch,e.pitch,u),bank,lift,p.bike.riderRig.restPose,
    T.MathUtils.lerp(s.frontCompression??0,e.frontCompression??0,u),T.MathUtils.lerp(s.rearCompression??0,e.rearCompression??0,u),
    getVehicle(e.vehicleId).wheelbase,!!e.fallen,e.walker?e.walker.side*hold:0,dismount);
   if(e.walker){const w=e.walker,f=s.walker??w;
    p.bike.riderRig.onFoot(T.MathUtils.lerp(f.x,w.x,u),T.MathUtils.lerp(f.y,w.y,u),T.MathUtils.lerp(f.z,w.z,u),w.heading,dismount,w.side,w.phase,w.stride,hold,ground);
   }
   if(e.crash){
    const previous=s.crash??e.crash;
    p.bike.root.position.set(0,0,0);p.bike.root.quaternion.identity();
    if(p.bike.rider.parent!==this.scene)this.scene.attach(p.bike.rider);
    for(const [object,from,to] of [[p.bike.body,previous.bike,e.crash.bike],[p.bike.rider,previous.rider,e.crash.rider]] as const){
     object.position.fromArray(from.p).lerp(new T.Vector3().fromArray(to.p),u);
     object.quaternion.fromArray(from.q).slerp(new T.Quaternion().fromArray(to.q),u);
    }
    if(!e.walker){
     const roll=2*(p.bike.rider.quaternion.x*p.bike.rider.quaternion.y+p.bike.rider.quaternion.z*p.bike.rider.quaternion.w);
     p.bike.riderRig.accident(dt,true,Math.sign(roll));
    }
   }
   const petActive=!!e.petUnlocked&&!e.fallen&&!frames.at(-1)?.state.passengerOf&&!this.occupiedSeats.has(id);
   p.bike.touring.occupy(petActive||this.occupiedSeats.has(id));
   p.bike.pet.setUnlocked(petActive);
   if(petActive)p.bike.pet.update(T.MathUtils.lerp(s.bodyLean??0,e.bodyLean??0,u), Number(e.braking??false), dt);
   if(!e.fallen)p.bike.roll((p.connected?(e.frontWheelSpeed??e.speed):0)*dt,false,(p.connected?(burnout||(e.rearWheelSpeed??e.speed)):0)*dt);
   hideVehicle(p.bike,!!e.stored);
   const distance=listener?listener.distanceTo(e.crash?p.bike.body.position:p.bike.root.position):0;
   const head=p.bike.headlight.light,tail=p.bike.brakeLight.glow;
   if(!e.stored&&head.intensity>0&&distance<beamDistance){
    beamDistance=distance;
    head.getWorldPosition(this.beam.position);
    head.target.getWorldPosition(this.beam.target.position);
    this.beam.color.copy(head.color);
    this.beam.intensity=head.intensity;
    this.beam.distance=head.distance;
    this.beam.angle=head.angle;
    this.beam.penumbra=head.penumbra;
    this.beam.decay=head.decay;
   }
   if(!e.stored&&tail.intensity>.001&&distance<glowDistance){
    glowDistance=distance;
    tail.getWorldPosition(this.glow.position);
    this.glow.intensity=tail.intensity;
   }
   const riding=p.connected&&!e.fallen&&!e.walker;
   const soil=riding&&distance<85?contactSurface(e.x,e.z):'asfalto';
   p.smoke.update(soil,riding?(burnout||e.speed):0,p.bike.wheels[0],e.heading,dt,riding&&(!!e.drifting||burnout>0),0,0,distance,true,wet);
   if(e.walker)p.label.position.set(e.walker.x,e.walker.y,e.walker.z);else p.label.position.copy(p.bike.root.position);p.label.position.y+=2.1;
  }
  for(const p of this.peers.values()){
   const driver=p.frames.at(-1)?.state.passengerOf;
   const rig=p.bike.riderRig;
   if(driver){
    const host=driver===localId?localBike:this.peers.get(driver)?.bike;
    if(!host)continue;
    rig.onPassenger(host.passengerSeat,false,host.riderRig.torso.rotation.x);
    rig.head.getWorldPosition(p.label.position);p.label.position.y+=.35;
   }
   // Apply after onFoot/onPassenger, which both reset the head pose.
   const [a,b=a]=p.frames;
   if(!p.connected||!a||b.state.crash||b.state.fallen)continue;
   const from=a.state.gaze,to=b.state.gaze;
   if(!from&&!to)continue;
   const blend=T.MathUtils.clamp((target-a.time)/Math.max(1,b.time-a.time),0,1);
   rig.applyGaze(T.MathUtils.lerp(from?.yaw??0,to?.yaw??0,blend),
    T.MathUtils.lerp(from?.pitch??0,to?.pitch??0,blend));
  }
 }
}
