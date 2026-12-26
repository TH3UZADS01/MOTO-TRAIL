import * as T from 'three';
import {height} from './terrain';
import type {Ride} from './riding';
import {cameraValue,type CameraPreferences} from './camera-preferences';
import {blocked,overlapsHeight,wallImpact,type Obstacle} from './obstacle';
// FOV in degrees; distances in metres. Set shakeIntensity=0 to disable shaking.
export const CAMERA_TUNING={minLookPitch:-1.05,maxLookPitch:.65,baseFov:70,maxFov:95,fovResponse:4,brakeFov:5,brakePitch:.10,brakeAdvance:.075,brakeResponse:8,eyeOffsetZ:0,lookDown:.23,wheelieLookDown:.04,wheelieEyeLift:.24,wheelieEyeAdvance:.32,wheelieLookResponse:6,roll:.25,shakeIntensity:.045,shakeDuration:.28,impactReference:22,impactMinimum:1.5,recoil:.12};
export class FollowCamera {
 camera=new T.PerspectiveCamera(52,typeof innerWidth==='number'?innerWidth/innerHeight:16/9,.04,900);look=new T.Vector3();target=new T.Vector3();initialized=false;orbit=0;pitch=0;firstPerson=false;
 private chaseHeading=0;private chaseHeight=0;
 private roadPitch=0;private gazePitch=0;private eyeY=0;private eyeForward=0;
 private lastX=0;private lastZ=0;
 private stabilizeEyes(r:Ride,dt:number){
  const dx=Math.sin(r.heading),dz=Math.cos(r.heading);
  // Filter the neck relative to the bike so speed and steering never lag.
  const forward=(this.target.x-r.x)*dx+(this.target.z-r.z)*dz;
  const travel=(r.x-this.lastX)*dx+(r.z-this.lastZ)*dz;
  this.lastX=r.x;this.lastZ=r.z;
  if(!this.initialized||r.fallen||Math.abs(travel)>12||Math.abs(this.target.y-this.eyeY)>1){
   this.roadPitch=this.gazePitch=r.pitch;
   this.eyeY=this.target.y;this.eyeForward=forward;
   return;
  }
  // Two stages reject short wheelbase bumps while following sustained grades.
  const response=-Math.expm1(-6.8*dt);
  this.roadPitch+=(r.pitch-this.roadPitch)*response;
  this.gazePitch+=(this.roadPitch-this.gazePitch)*response;
  const follow=-Math.expm1(-10*dt);
  this.eyeY+=Math.sin(this.gazePitch)*travel;
  this.eyeY=T.MathUtils.clamp(T.MathUtils.lerp(this.eyeY,this.target.y,follow),this.target.y-.07,this.target.y+.07);
  this.eyeForward=T.MathUtils.clamp(T.MathUtils.lerp(this.eyeForward,forward,follow),forward-.09,forward+.09);
  this.target.y=this.eyeY;
  this.target.x+=dx*(this.eyeForward-forward);
  this.target.z+=dz*(this.eyeForward-forward);
 }
 private recenterElapsed=0;private recenterOrbit=0;private recenterPitch=0;
 lookVertical(deltaY:number){
  // Positive input looks down: raise the chase camera or lower the first-person gaze.
  this.pitch=T.MathUtils.clamp(this.pitch+(this.firstPerson?-deltaY:deltaY),
   this.firstPerson?CAMERA_TUNING.minLookPitch:-.65,CAMERA_TUNING.maxLookPitch);
 }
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
 private distanceOffset=0;
 private heightOffset=0;
 private tiltOffset=0;
 private firstDistance=0;
 private firstHeight=0;
 private firstTilt=0;
 constructor(private readonly obstacles:readonly Obstacle[]=[]){}
 setPreferences(settings:CameraPreferences){
  this.setFov(settings.firstPersonFov,settings.thirdPersonFov);
  this.distanceOffset=cameraValue('cameraDistance',settings.cameraDistance);
  this.heightOffset=cameraValue('cameraHeight',settings.cameraHeight);
  this.tiltOffset=T.MathUtils.degToRad(cameraValue('cameraTilt',settings.cameraTilt));
  this.firstDistance=cameraValue('firstPersonDistance',settings.firstPersonDistance);
  this.firstHeight=cameraValue('firstPersonHeight',settings.firstPersonHeight);
  this.firstTilt=T.MathUtils.degToRad(cameraValue('firstPersonTilt',settings.firstPersonTilt));
 }
 private adjustedPitch(pitch:number){
  const tilt=this.firstPerson?this.firstTilt:this.tiltOffset;
  if(!tilt)return pitch;
  return T.MathUtils.clamp(pitch+tilt,
   Math.min(pitch,CAMERA_TUNING.minLookPitch),Math.max(pitch,CAMERA_TUNING.maxLookPitch));
 }
 private chaseOffset(heading:number,groundClearance:number){
  if(!this.distanceOffset&&!this.heightOffset)return;
  const dx=Math.sin(heading)*this.distanceOffset,dz=Math.cos(heading)*this.distanceOffset;
  const {x,y,z}=this.target;
  const nextY=Math.max(y+this.heightOffset,height(x+dx,z+dz)+groundClearance);
  const lengthSquared=dx*dx+dz*dz, padding=.2;
  for(const obstacle of this.obstacles){
   if(Math.abs(obstacle.x-x)>obstacle.r+1+padding||Math.abs(obstacle.z-z)>obstacle.r+1+padding)continue;
   if(!overlapsHeight(obstacle,Math.min(y,nextY)-padding,Math.max(y,nextY)+padding))continue;
   if(obstacle.moving&&(Math.min(y,nextY)>obstacle.moving.roof+padding||
     Math.max(y,nextY)<obstacle.moving.floor-padding))continue;
   const fraction=lengthSquared ? T.MathUtils.clamp(((obstacle.x-x)*dx+(obstacle.z-z)*dz)/lengthSquared,0,1):0;
   const box=obstacle.halfX!==undefined&&obstacle.halfZ!==undefined;
   const intersects=box
    ? blocked(obstacle,x,z,padding)||blocked(obstacle,x+dx,z+dz,padding)||wallImpact(obstacle,x,z,dx,dz,padding)>0
    : blocked(obstacle,x+dx*fraction,z+dz*fraction,padding);
   if(intersects)return;
  }
  this.target.set(x+dx,nextY,z+dz);
 }
 private lookAtChaseTarget(){
  this.camera.lookAt(this.look);
  if(!this.tiltOffset)return;
  const pitch=Math.atan2(this.look.y-this.camera.position.y,
   Math.hypot(this.look.x-this.camera.position.x,this.look.z-this.camera.position.z));
  this.camera.rotateX(this.adjustedPitch(pitch)-pitch);
 }
 // Saved vertical FOV; speed adds the existing 25-degree range, capped for comfort.
 setFov(first:number,third:number){this.firstFov=cameraValue('firstPersonFov',first);this.thirdFov=cameraValue('thirdPersonFov',third);if(!this.firstPerson&&this.camera.fov!==this.thirdFov){this.camera.fov=this.thirdFov;this.camera.updateProjectionMatrix()}}
 followWalker(x:number,y:number,z:number,heading:number,dt:number,head:T.Object3D,blend=1){
  const a=heading+this.orbit;
  if(this.firstPerson){
   // Keep the walking camera in front of the helmet at its closest setting.
   head.localToWorld(this.target.set(0,Math.max(-.03,this.firstHeight),.10+Math.max(-.02,this.firstDistance)));
   this.camera.position.copy(this.target);
   const pitch=this.adjustedPitch(this.pitch);
   this.look.set(Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch)).add(this.target);
   this.camera.lookAt(this.look);
   if(this.camera.fov!==this.firstFov){this.camera.fov=this.firstFov;this.camera.updateProjectionMatrix()}
   this.initialized=true;return;
  }
  // Match the riding orbit at the saddle, including its ground clearance.
  const distance=T.MathUtils.lerp(6,4.2,blend),clearance=T.MathUtils.lerp(1,.65,blend);
  this.chaseHeight=y;this.chaseHeading=heading;
  this.target.set(x-Math.sin(a)*distance,y+T.MathUtils.lerp(3.1,2.25,blend)+this.pitch*(3-blend),z-Math.cos(a)*distance);
  this.target.y=Math.max(this.target.y,height(this.target.x,this.target.z)+clearance);
  this.chaseOffset(a,clearance);
  if(!this.initialized)this.camera.position.copy(this.target);
  this.initialized=true;this.camera.position.lerp(this.target,1-blend*Math.exp(-5*dt));
  this.look.set(x,y+T.MathUtils.lerp(1.1,1,blend),z);this.lookAtChaseTarget();
 }
 toggle(){this.firstPerson=!this.firstPerson;this.initialized=false;this.orbit=0;this.pitch=0;this.recenterElapsed=0;this.camera.fov=this.firstPerson?this.firstFov:this.thirdFov;this.camera.updateProjectionMatrix()}
 update(r:Ride,dt:number,eyeHeight=1.48,body?:T.Object3D,eye?:T.Vector3){dt=Math.max(0,Math.min(dt,.1));this.time+=dt;const c=CAMERA_TUNING,a=r.heading+this.orbit,impact=r.takeImpact();if(impact>c.impactMinimum){this.shake=Math.min(1,impact/c.impactReference);this.shakeLeft=c.shakeDuration}
  const brakingInput=T.MathUtils.clamp(Math.max(r.brakeInput,-r.suspension.loadShift),0,1);
  const braking=brakingInput*T.MathUtils.clamp(Math.abs(r.speed)/8,0,1);this.braking=T.MathUtils.lerp(this.braking,braking,1-Math.exp(-dt*c.brakeResponse));this.shakeLeft=Math.max(0,this.shakeLeft-dt);const envelope=this.shakeLeft/Math.max(.001,c.shakeDuration),shock=this.shake*envelope*envelope;
  const vibration=r.instability.shimmy*c.shakeIntensity*2;
  if(this.firstPerson){const targetFov=T.MathUtils.lerp(this.firstFov,Math.min(105,this.firstFov+c.maxFov-c.baseFov),T.MathUtils.clamp(Math.abs(r.speed)/r.topSpeed,0,1))-c.brakeFov*this.braking;this.camera.fov=T.MathUtils.lerp(this.camera.fov,targetFov,1-Math.exp(-dt*c.fovResponse));this.camera.updateProjectionMatrix();
   if(body&&eye){body.updateWorldMatrix(true,false);this.target.copy(eye);this.target.z+=c.eyeOffsetZ;body.localToWorld(this.target)}else this.target.set(r.x,r.y+eyeHeight,r.z);
   this.stabilizeEyes(r,dt);
   const lift=r.fallen?0:T.MathUtils.smoothstep(r.wheelie,.04,.85);
   this.target.y+=vibration+lift*c.wheelieEyeLift+this.firstHeight;
   const advance=this.braking*c.brakeAdvance-shock*c.recoil+lift*c.wheelieEyeAdvance+this.firstDistance;this.target.x+=Math.sin(r.heading)*advance;this.target.z+=Math.cos(r.heading)*advance;this.target.y-=this.braking*.025;
   this.camera.position.copy(this.target);this.camera.position.x+=Math.cos(this.time*93)*shock*c.shakeIntensity;this.camera.position.y+=Math.sin(this.time*117)*shock*c.shakeIntensity;
   this.wheelieLook=T.MathUtils.lerp(this.wheelieLook,r.fallen?0:T.MathUtils.smoothstep(r.wheelie,.08,.65),1-Math.exp(-dt*c.wheelieLookResponse));
   // Keep gaze relative to road slope rather than the lifted motorcycle chassis.
   const pitch=this.adjustedPitch(this.gazePitch+this.pitch-T.MathUtils.lerp(c.lookDown,c.wheelieLookDown,this.wheelieLook)-this.braking*c.brakePitch+shock*.04);this.look.set(this.target.x+Math.sin(a)*Math.cos(pitch)*10,this.target.y+Math.sin(pitch)*10,this.target.z+Math.cos(a)*Math.cos(pitch)*10);this.camera.lookAt(this.look);this.camera.rotateZ(-r.lean*c.roll);this.initialized=true;return;
  }
  if(!this.initialized){this.chaseHeading=r.heading;this.chaseHeight=r.y}
  const headingDelta=Math.atan2(Math.sin(r.heading-this.chaseHeading),Math.cos(r.heading-this.chaseHeading));
  this.chaseHeading+=headingDelta*(1-Math.exp(-dt*4));
  this.chaseHeight+=(r.y-this.chaseHeight)*(1-Math.exp(-dt*5));
  const orbitHeading=this.chaseHeading+this.orbit;
  // Follow translation directly so speed cannot stretch the orbit radius.
  this.target.set(r.x-Math.sin(orbitHeading)*6,this.chaseHeight+vibration*.65+3.1+this.pitch*3,r.z-Math.cos(orbitHeading)*6);
  this.target.y=Math.max(this.target.y,height(this.target.x,this.target.z)+1);
  this.chaseOffset(orbitHeading,1);
  this.camera.position.copy(this.target);
  this.look.set(r.x,this.chaseHeight+1.1,r.z);
  this.camera.up.set(0,1,0);this.lookAtChaseTarget();
  this.initialized=true;
 }
}
