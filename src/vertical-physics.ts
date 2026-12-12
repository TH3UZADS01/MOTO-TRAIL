import {clamp} from './body-control';
import {ground} from './terrain';

export const VERTICAL_TUNING={
 gravity:9.81,substep:1/120,contactSlop:.012,contactReleaseSpeed:.16,
 arcade:{airPitchDamping:.42,maxPitch:.68,maxPitchRate:1.55},
 simcade:{airPitchDamping:.08,maxPitch:.78,maxPitchRate:2.1}
};
export const AIR_WHEEL_TUNING={driveAcceleration:5.2,brakeDeceleration:14,drag:.08,maxSpeedRatio:1.35};

export type VerticalMode='arcade'|'simcade';

export class VerticalPhysics {
 y=0;verticalVelocity=0;pitch=0;pitchAngularVelocity=0;
 frontWheelContact=true;rearWheelContact=true;airborne=false;
 landingImpact=0;landingFront=false;landingRear=false;
 private forwardSpeed=0;
 align(frontGround:number,rearGround:number,wheelbase:number){
  this.forwardSpeed=0;
  this.y=(frontGround+rearGround)*.5;
  this.pitch=Math.atan2(frontGround-rearGround,wheelbase);
  this.verticalVelocity=this.pitchAngularVelocity=0;
  this.frontWheelContact=this.rearWheelContact=true;this.airborne=false;
  this.landingImpact=0;this.landingFront=this.landingRear=false;
 }
 step(dt:number,x0:number,z0:number,x1:number,z1:number,heading:number,wheelbase:number,wheelie:number,mode:VerticalMode,sampleGround:(x:number,z:number)=>number=ground):number{
  this.landingImpact=0;this.landingFront=this.landingRear=false;
  if(dt<=0)return 0;
  const tune=VERTICAL_TUNING[mode],steps=Math.ceil(dt/VERTICAL_TUNING.substep),h=dt/steps,half=wheelbase*.5;
  const sx=Math.sin(heading),sz=Math.cos(heading);
  const forwardSpeed=((x1-x0)*sx+(z1-z0)*sz)/dt;
  if(!this.airborne)this.verticalVelocity+=(forwardSpeed-this.forwardSpeed)*Math.tan(this.pitch);
  this.forwardSpeed=forwardSpeed;
  const maxRise=Math.hypot(x1-x0,z1-z0)/dt*Math.tan(tune.maxPitch);
  // Compare the two ends of this actual travel step. Changing the bearing
  // or correcting a network position between frames is not a vertical force.
  const reach0=half*Math.cos(this.pitch);
  let lastFront=sampleGround(x0+sx*reach0,z0+sz*reach0),lastRear=sampleGround(x0-sx*reach0,z0-sz*reach0);
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
   const reach=half*Math.cos(this.pitch),rise=half*Math.sin(this.pitch);
   const front=sampleGround(x+sx*reach,z+sz*reach),rear=sampleGround(x-sx*reach,z-sz*reach);
   // A discontinuity in the sample (spawn, step or sharp turn) is not a
   // launch ramp. Bound its upward impulse by the distance actually travelled.
   const vf=clamp((front-lastFront)/h,-maxRise,maxRise);
   const vr=clamp((rear-lastRear)/h,-maxRise,maxRise);
   lastFront=front;lastRear=rear;
   const angular=this.pitchAngularVelocity*reach*(this.airborne?Math.exp(-tune.airPitchDamping*h):1);
   const v=this.verticalVelocity-VERTICAL_TUNING.gravity*h;
   let frontV=v+angular,rearV=v-angular;
   let fy=this.y+rise+frontV*h,ry=this.y-rise+rearV*h;
   // Resolve impulses at the two supports independently. The unloaded end
   // falls ballistically. Projecting the entire chassis onto the higher
   // support used to suspend the other wheel for seconds after a crest.
   const slop=VERTICAL_TUNING.contactSlop,release=VERTICAL_TUNING.contactReleaseSpeed;
   const hitF=fy<=front||(!this.airborne&&fy-front<=slop&&frontV-vf<=release);
   const hitR=ry<=rear||(!this.airborne&&ry-rear<=slop&&rearV-vr<=release);
   // A step too abrupt for the available angular travel unloads the
   // opposite tyre for this impulse, even when it still touches the floor.
   const impulse=(front-fy)-(rear-ry),articulation=slop+wheelbase*tune.maxPitchRate*h;
   if(hitF){
    const impact=Math.max(0,vf-frontV);
    if(this.airborne&&impact>.55){this.landingImpact=Math.max(this.landingImpact,impact);this.landingFront=true}
    fy=front;frontV=vf;
   }
   if(hitR){
    const impact=Math.max(0,vr-rearV);
    if(this.airborne&&impact>.55){this.landingImpact=Math.max(this.landingImpact,impact);this.landingRear=true}
    ry=rear;rearV=vr;
   }
   // Enforce the rigid wheelbase; suspension and wheelie are separate from
   // the contact plane. Landing energy goes to the damper, never a second hop.
   const maxDelta=wheelbase*Math.sin(tune.maxPitch);
   if(fy-ry>maxDelta)ry=fy-maxDelta;
   if(ry-fy>maxDelta)fy=ry-maxDelta;
   this.pitch=Math.asin(clamp((fy-ry)/wheelbase,-1,1));
   this.y=(fy+ry)*.5;
   this.verticalVelocity=(frontV+rearV)*.5;
   this.pitchAngularVelocity=clamp((frontV-rearV)/(wheelbase*Math.cos(this.pitch)),-tune.maxPitchRate,tune.maxPitchRate);
   this.rearWheelContact=hitR&&ry-rear<=slop&&(!hitF||impulse<=articulation);
   this.frontWheelContact=hitF&&fy-front<=slop&&(!hitR||impulse>=-articulation)&&!(wheelie>.08&&this.rearWheelContact);
   this.airborne=!this.frontWheelContact&&!this.rearWheelContact;
   if(!Number.isFinite(this.y)||!Number.isFinite(this.pitch))throw new Error('Vertical motorcycle physics produced a non-finite state');
  }
  return this.landingImpact;
 }
}
