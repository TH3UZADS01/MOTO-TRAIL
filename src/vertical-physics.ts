import {clamp} from './body-control';
import {ground} from './terrain';
import {floors} from './floors';
import type {BikeContact} from './bike-contact';

// A raised pavement edge moves the contact point up, but its vertical
// face is not an uphill grade. Preserve velocity on continuous inclines.
function surfaceRise(x:number,z:number,level:number,last:number,dx:number,dz:number,sample:typeof ground){
 const rise=level-last;
 if(rise>.003&&floors.at(x,z,-Infinity)===level){
  const mid=sample(x-dx*.5,z-dz*.5);
  if(Math.abs(mid-(level+last)*.5)>rise*.3)return 0;
 }
 return rise;
}

export const VERTICAL_TUNING={
 gravity:9.81,substep:1/120,contactSlop:.012,
 pitchRadiusRatio:.46,minimumImpact:.55,noseDiveAngle:Math.PI/6,
 airPitchDamping:.08,maxPitch:.78,maxPitchRate:2.1
};
export const AIR_WHEEL_TUNING={
 driveAcceleration:5.2,brakeDeceleration:14,drag:.08,maxSpeedRatio:1.35,
 // Free-spinning wheels change speed much faster once both supports release.
 flightDrive:48,flightBrake:80,pitchResponse:2.25
};


export class VerticalPhysics {
 y=0;verticalVelocity=0;pitch=0;pitchAngularVelocity=0;
 frontWheelContact=true;rearWheelContact=true;airborne=false;
 frontImpact=0;rearImpact=0;
 frontLandingAngle=0;
 get landingImpact(){return Math.max(this.frontImpact,this.rearImpact)}
 get landingFront(){return this.frontImpact>0}
 get landingRear(){return this.rearImpact>0}
 private forwardSpeed=0;
 align(frontGround:number,rearGround:number,wheelbase:number){
  this.forwardSpeed=0;
  this.y=(frontGround+rearGround)*.5;
  this.pitch=Math.atan2(frontGround-rearGround,wheelbase);
  this.verticalVelocity=this.pitchAngularVelocity=0;
  this.frontWheelContact=this.rearWheelContact=true;this.airborne=false;
  this.frontImpact=this.rearImpact=this.frontLandingAngle=0;
 }
 applySpinReaction(deltaRate:number,wheelbase:number,rearDistance:number){
  if(!this.airborne)return;
  const limit=VERTICAL_TUNING.maxPitchRate;
  const rate=clamp(this.pitchAngularVelocity+deltaRate,-limit,limit);
  // Keep centre-of-mass velocity unchanged when rotating about it.
  this.verticalVelocity-=(rearDistance-wheelbase*.5)*Math.cos(this.pitch)*(rate-this.pitchAngularVelocity);
  this.pitchAngularVelocity=rate;
 }
 step(dt:number,x0:number,z0:number,x1:number,z1:number,heading:number,wheelbase:number,wheelie:number,sampleGround:(x:number,z:number)=>number=ground,rearDistance=wheelbase*.5,contacts?:BikeContact):number{
  this.frontImpact=this.rearImpact=this.frontLandingAngle=0;
  if(dt<=0)return 0;
  const steps=Math.ceil(dt/VERTICAL_TUNING.substep),h=dt/steps,half=wheelbase*.5;
  const sx=Math.sin(heading),sz=Math.cos(heading);
  // The public y coordinate sits midway between the axles. Integrate the
  // centre of mass instead, with a pitch inertia per unit mass (m²).
  const frontDistance=wheelbase-rearDistance,offset=rearDistance-half;
  const inertia=(wheelbase*VERTICAL_TUNING.pitchRadiusRatio)**2;
  const maxDelta=wheelbase*Math.sin(VERTICAL_TUNING.maxPitch);
  const forwardSpeed=((x1-x0)*sx+(z1-z0)*sz)/dt;
  if(this.frontWheelContact&&this.rearWheelContact)this.verticalVelocity+=(forwardSpeed-this.forwardSpeed)*Math.tan(this.pitch);
  this.forwardSpeed=forwardSpeed;
  const maxRise=Math.hypot(x1-x0,z1-z0)/dt*Math.tan(VERTICAL_TUNING.maxPitch);
  // Compare the two ends of this actual travel step. Changing the bearing
  // or correcting a network position between frames is not a vertical force.
  const reach0=half*Math.cos(this.pitch);
  let lastFront=sampleGround(x0+sx*reach0,z0+sz*reach0),lastRear=sampleGround(x0-sx*reach0,z0-sz*reach0);
  if(contacts){
   lastFront=contacts.surface(x0+sx*reach0,z0+sz*reach0,lastFront,true);
   lastRear=contacts.surface(x0-sx*reach0,z0-sz*reach0,lastRear,false);
  }
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
   const wasFront=this.frontWheelContact,wasRear=this.rearWheelContact;
   const gravity=VERTICAL_TUNING.gravity;
   let omega=this.pitchAngularVelocity*(this.airborne?Math.exp(-VERTICAL_TUNING.airPitchDamping*h):1);
   const freePitch=clamp(this.pitch+omega*h,-VERTICAL_TUNING.maxPitch,VERTICAL_TUNING.maxPitch);
   if(Math.abs(freePitch)>=VERTICAL_TUNING.maxPitch&&omega*freePitch>0)omega=0;
   const sin=Math.sin(freePitch),cos=Math.cos(freePitch),reach=half*cos;
   const armF=frontDistance*cos,armR=rearDistance*cos;
   const initialV=this.verticalVelocity+offset*Math.cos(this.pitch)*this.pitchAngularVelocity;
   const freeY=this.y+offset*Math.sin(this.pitch)+(initialV-.5*gravity*h)*h;
   let v=initialV-gravity*h;
   let fy=freeY+frontDistance*sin,ry=freeY-rearDistance*sin;
   const baseF=sampleGround(x+sx*reach,z+sz*reach),baseR=sampleGround(x-sx*reach,z-sz*reach);
   const front=contacts?contacts.surface(x+sx*reach,z+sz*reach,baseF,true):baseF;
   const rear=contacts?contacts.surface(x-sx*reach,z-sz*reach,baseR,false):baseR;
   // A discontinuity in the sample (spawn, step or sharp turn) is not a
   // launch ramp. Bound its upward impulse by the distance actually travelled.
   const dx=(x1-x0)/steps,dz=(z1-z0)/steps;
   // Short obstacles lift the tyre, but the suspension absorbs most of the
   // upward impulse. Do not cap ordinary hills or jump ramps.
   const rampLimit=Math.min(1.9,maxRise);
   const vf=clamp(surfaceRise(x+sx*reach,z+sz*reach,front,lastFront,dx,dz,sampleGround)/h,-maxRise,front>baseF?rampLimit:maxRise);
   const vr=clamp(surfaceRise(x-sx*reach,z-sz*reach,rear,lastRear,dx,dz,sampleGround)/h,-maxRise,rear>baseR?rampLimit:maxRise);
   lastFront=front;lastRear=rear;
   // Positive closing speed means the tyre is moving into its own surface.
   // Only a previously supported tyre gets the tolerance for road seams.
   const closingF=vf-v-armF*omega,closingR=vr-v+armR*omega;
   const {contactSlop:slop,minimumImpact}=VERTICAL_TUNING;
   // Keep the tread on small seams whose predicted free arc fits inside
   // the tyre tolerance. A genuine lip releases the support immediately.
   const gapF=fy-front,gapR=ry-rear;
   const raised=wheelie>.08;
   let hitF=!raised&&(gapF<=0||(wasFront&&gapF+Math.min(0,closingF)**2/(2*gravity)<=slop));
   let hitR=gapR<=0||(wasRear&&gapR+Math.min(0,closingR)**2/(2*gravity)<=slop);
   const correction=(front-fy)-(rear-ry);
   const articulation=slop+wheelbase*VERTICAL_TUNING.maxPitchRate*h;
   if(hitF&&hitR){
    if(correction>articulation)hitR=false;
    else if(correction< -articulation)hitF=false;
   }
   if(hitF&&!wasFront&&closingF>minimumImpact){
    this.frontImpact=Math.max(this.frontImpact,closingF);
    if(!wasRear&&!hitR){
     // Measure before the contact impulse levels the frame. An aligned
     // landing on a steep downhill should be as safe as a level one.
     const grade=Math.atan2(front-rear,2*reach);
     this.frontLandingAngle=Math.max(this.frontLandingAngle,grade-freePitch-wheelie);
    }
   }
   if(hitR&&!wasRear&&closingR>minimumImpact)this.rearImpact=Math.max(this.rearImpact,closingR);
   if(hitF)fy=front;
   if(hitR)ry=rear;
   if(raised&&hitR){
    // The separate wheelie controller already rotates around the rear axle.
    // The unloaded fork cannot launch the bike as it passes over a lip.
    fy=ry+wheelbase*Math.sin(this.pitch);
    v=vr;omega=0;
   }else if(hitF&&hitR){
    // Both supports prescribe their own vertical speed on a continuous road.
    v=(rearDistance*vf+frontDistance*vr)/wheelbase;
    omega=(vf-vr)/(wheelbase*cos);
   }else if(hitF||hitR){
    // Inelastic normal impulse at ONE contact. It changes both centre speed
    // and pitch, leaving the opposite wheel free to swing toward the ground.
    const arm=hitF?armF:-armR;
    const closing=hitF?closingF:closingR;
    const impulse=Math.max(0,closing)/(1+arm*arm/inertia);
    omega=clamp(omega+impulse*arm/inertia,-VERTICAL_TUNING.maxPitchRate,VERTICAL_TUNING.maxPitchRate);
    v=(hitF?vf:vr)-arm*omega;
   }
   if(fy-ry>maxDelta)ry=fy-maxDelta;
   if(ry-fy>maxDelta)fy=ry-maxDelta;
   this.pitch=Math.asin(clamp((fy-ry)/wheelbase,-1,1));
   this.y=(fy+ry)*.5;
   this.pitchAngularVelocity=clamp(omega,-VERTICAL_TUNING.maxPitchRate,VERTICAL_TUNING.maxPitchRate);
   this.verticalVelocity=v-offset*Math.cos(this.pitch)*this.pitchAngularVelocity;
   this.rearWheelContact=hitR&&ry-rear<=slop;
   this.frontWheelContact=hitF&&fy-front<=slop;
   this.airborne=!this.frontWheelContact&&!this.rearWheelContact;
   if(!Number.isFinite(this.y)||!Number.isFinite(this.pitch))throw new Error('Vertical motorcycle physics produced a non-finite state');
  }
  return this.landingImpact;
 }
}
