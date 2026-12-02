import * as T from 'three';
import {height} from './terrain';
import type {Ride} from './riding';
// FOV in degrees; distances in metres. Set shakeIntensity=0 to disable shaking.
export const CAMERA_TUNING={minLookPitch:-1.05,maxLookPitch:.65,baseFov:70,maxFov:95,fovResponse:4,brakeFov:5,brakePitch:.10,brakeAdvance:.075,brakeResponse:8,eyeOffsetZ:0,lookDown:.23,wheelieLookDown:.04,wheelieEyeLift:.24,wheelieEyeAdvance:.32,wheelieLookResponse:6,roll:.25,shakeIntensity:.045,shakeDuration:.28,impactReference:22,impactMinimum:1.5,recoil:.12};
export class FollowCamera {
 camera=new T.PerspectiveCamera(52,typeof innerWidth==='number'?innerWidth/innerHeight:16/9,.04,900);look=new T.Vector3();target=new T.Vector3();initialized=false;orbit=0;pitch=0;firstPerson=false;
 private chaseHeading=0;private chaseHeight=0;
 private recenterElapsed=0;private recenterOrbit=0;private recenterPitch=0;
 recenter(dt:number,lookActive:boolean,enabled=true){
  // Full turns are equivalent orientations; return along the shortest arc.
  this.orbit=Math.atan2(Math.sin(this.orbit),Math.cos(this.orbit));
  if(lookActive||!enabled){this.recenterElapsed=0;return}
  if(this.firstPerson){
   this.recenterElapsed=0;
   this.orbit*=Math.exp(-dt*2);this.pitch*=Math.exp(-dt*2);return;
  }
  if(this.recenterElapsed===0){this.recenterOrbit=this.orbit;this.recenterPitch=this.pitch}
  this.recenterElapsed=Math.min(3,this.recenterElapsed+Math.max(0,dt));
  const t=this.recenterElapsed/3,remaining=1-t*t*(3-2*t);
  this.orbit=this.recenterOrbit*remaining;this.pitch=this.recenterPitch*remaining;
 }
 private wheelieLook=0;private braking=0;private shake=0;private shakeLeft=0;private time=0;
 private firstFov=CAMERA_TUNING.baseFov;private thirdFov=52;
 // Saved vertical FOV; speed adds the existing 25-degree range, capped for comfort.
 setFov(first:number,third:number){this.firstFov=Number.isFinite(first)?T.MathUtils.clamp(first,55,90):70;this.thirdFov=Number.isFinite(third)?T.MathUtils.clamp(third,40,75):52;if(!this.firstPerson){this.camera.fov=this.thirdFov;this.camera.updateProjectionMatrix()}}
 followWalker(x:number,y:number,z:number,heading:number,dt:number,head:T.Object3D){
  const a=heading+this.orbit;
  if(this.firstPerson){
   head.localToWorld(this.target.set(0,0,.10));
   this.camera.position.copy(this.target);
   this.look.set(Math.sin(a)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(a)*Math.cos(this.pitch)).add(this.target);
   this.camera.lookAt(this.look);
   if(this.camera.fov!==this.firstFov){this.camera.fov=this.firstFov;this.camera.updateProjectionMatrix()}
   this.initialized=true;return;
  }
  this.target.set(x-Math.sin(a)*4.2,y+2.25+this.pitch*2,z-Math.cos(a)*4.2);
  this.target.y=Math.max(this.target.y,height(this.target.x,this.target.z)+.65);
  if(!this.initialized)this.camera.position.copy(this.target);
  this.initialized=true;this.camera.position.lerp(this.target,1-Math.exp(-5*dt));this.look.set(x,y+1,z);this.camera.lookAt(this.look);
 }
 toggle(){this.firstPerson=!this.firstPerson;this.initialized=false;this.orbit=0;this.pitch=0;this.recenterElapsed=0;this.camera.fov=this.firstPerson?this.firstFov:this.thirdFov;this.camera.updateProjectionMatrix()}
 update(r:Ride,dt:number,eyeHeight=1.48,body?:T.Object3D,eye?:T.Vector3){dt=Math.max(0,Math.min(dt,.1));this.time+=dt;const c=CAMERA_TUNING,a=r.heading+this.orbit,impact=r.takeImpact();if(impact>c.impactMinimum){this.shake=Math.min(1,impact/c.impactReference);this.shakeLeft=c.shakeDuration}
  const brakingInput=r.handlingMode==='simcade'?T.MathUtils.clamp(-r.suspension.loadShift,0,1):r.brakeInput;
  const braking=brakingInput*T.MathUtils.clamp(Math.abs(r.speed)/8,0,1);this.braking=T.MathUtils.lerp(this.braking,braking,1-Math.exp(-dt*c.brakeResponse));this.shakeLeft=Math.max(0,this.shakeLeft-dt);const envelope=this.shakeLeft/Math.max(.001,c.shakeDuration),shock=this.shake*envelope*envelope;
  if(this.firstPerson){const targetFov=T.MathUtils.lerp(this.firstFov,Math.min(105,this.firstFov+c.maxFov-c.baseFov),T.MathUtils.clamp(Math.abs(r.speed)/r.topSpeed,0,1))-c.brakeFov*this.braking;this.camera.fov=T.MathUtils.lerp(this.camera.fov,targetFov,1-Math.exp(-dt*c.fovResponse));this.camera.updateProjectionMatrix();
   if(body&&eye){body.updateWorldMatrix(true,false);this.target.copy(eye);this.target.z+=c.eyeOffsetZ;body.localToWorld(this.target)}else this.target.set(r.x,r.y+eyeHeight,r.z);
   const lift=r.fallen?0:T.MathUtils.smoothstep(r.wheelie,.04,.85);
   this.target.y+=lift*c.wheelieEyeLift;
   const advance=this.braking*c.brakeAdvance-shock*c.recoil+lift*c.wheelieEyeAdvance;this.target.x+=Math.sin(r.heading)*advance;this.target.z+=Math.cos(r.heading)*advance;this.target.y-=this.braking*.025;
   this.camera.position.copy(this.target);this.camera.position.x+=Math.cos(this.time*93)*shock*c.shakeIntensity;this.camera.position.y+=Math.sin(this.time*117)*shock*c.shakeIntensity;
   this.wheelieLook=T.MathUtils.lerp(this.wheelieLook,r.fallen?0:T.MathUtils.smoothstep(r.wheelie,.08,.65),1-Math.exp(-dt*c.wheelieLookResponse));
   // Keep gaze relative to road slope rather than the lifted motorcycle chassis.
   const pitch=r.pitch+this.pitch-T.MathUtils.lerp(c.lookDown,c.wheelieLookDown,this.wheelieLook)-this.braking*c.brakePitch+shock*.04;this.look.set(this.target.x+Math.sin(a)*Math.cos(pitch)*10,this.target.y+Math.sin(pitch)*10,this.target.z+Math.cos(a)*Math.cos(pitch)*10);this.camera.lookAt(this.look);this.camera.rotateZ(-r.lean*c.roll);this.initialized=true;return;
  }
  if(!this.initialized){this.chaseHeading=r.heading;this.chaseHeight=r.y}
  const headingDelta=Math.atan2(Math.sin(r.heading-this.chaseHeading),Math.cos(r.heading-this.chaseHeading));
  this.chaseHeading+=headingDelta*(1-Math.exp(-dt*4));
  this.chaseHeight+=(r.y-this.chaseHeight)*(1-Math.exp(-dt*5));
  const orbitHeading=this.chaseHeading+this.orbit;
  // Follow translation directly so speed cannot stretch the orbit radius.
  this.target.set(r.x-Math.sin(orbitHeading)*6,this.chaseHeight+3.1+this.pitch*3,r.z-Math.cos(orbitHeading)*6);
  this.target.y=Math.max(this.target.y,height(this.target.x,this.target.z)+1);
  this.camera.position.copy(this.target);
  this.look.set(r.x,this.chaseHeight+1.1,r.z);
  this.camera.up.set(0,1,0);this.camera.lookAt(this.look);
  this.initialized=true;
 }
}
