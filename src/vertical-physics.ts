import {clamp} from './body-control';
import {ground} from './terrain';

export const VERTICAL_TUNING={
 gravity:9.81,substep:1/120,contactSlop:.012,contactReleaseSpeed:.16,
 arcade:{pitchStiffness:150,oneWheelPitchStiffness:28,pitchDamping:23,airPitchDamping:.42,restitution:.015,maxPitch:.68,maxPitchRate:1.55},
 simcade:{pitchStiffness:95,oneWheelPitchStiffness:12,pitchDamping:17,airPitchDamping:.08,restitution:.035,maxPitch:.78,maxPitchRate:2.1}
};
export const AIR_WHEEL_TUNING={driveAcceleration:5.2,brakeDeceleration:14,drag:.08,maxSpeedRatio:1.35};

export type VerticalMode='arcade'|'simcade';

export class VerticalPhysics {
 y=0;verticalVelocity=0;pitch=0;pitchAngularVelocity=0;
 frontWheelContact=true;rearWheelContact=true;airborne=false;
 landingImpact=0;landingFront=false;landingRear=false;
 private forwardSpeed=0;
 private frontTarget=0;private rearTarget=0;
 align(frontGround:number,rearGround:number,wheelbase:number){
  this.forwardSpeed=0;
  this.y=(frontGround+rearGround)*.5;
  this.pitch=Math.atan2(frontGround-rearGround,wheelbase);
  this.verticalVelocity=this.pitchAngularVelocity=0;
  this.frontWheelContact=this.rearWheelContact=true;this.airborne=false;
  this.landingImpact=0;this.landingFront=this.landingRear=false;
  const half=wheelbase*.5;
  this.frontTarget=frontGround-Math.tan(this.pitch)*half;
  this.rearTarget=rearGround+Math.tan(this.pitch)*half;
 }
 step(dt:number,x0:number,z0:number,x1:number,z1:number,heading:number,wheelbase:number,wheelie:number,mode:VerticalMode,sampleGround:(x:number,z:number)=>number=ground):number{
  this.landingImpact=0;this.landingFront=this.landingRear=false;
  if(dt<=0)return 0;
  const tune=VERTICAL_TUNING[mode],steps=Math.max(1,Math.ceil(dt/VERTICAL_TUNING.substep)),h=dt/steps,half=wheelbase*.5;
  const dx=Math.sin(heading)*half,dz=Math.cos(heading)*half;
  const forwardSpeed=((x1-x0)*Math.sin(heading)+(z1-z0)*Math.cos(heading))/dt;
  if(!this.airborne)this.verticalVelocity+=(forwardSpeed-this.forwardSpeed)*Math.tan(this.pitch);
  this.forwardSpeed=forwardSpeed;
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
   const frontGround=sampleGround(x+dx,z+dz),rearGround=sampleGround(x-dx,z-dz);
   const slope=Math.atan2(frontGround-rearGround,wheelbase);
   const supports=Number(this.frontWheelContact)+Number(this.rearWheelContact);
   const stiffness=supports===2?tune.pitchStiffness:supports===1?tune.oneWheelPitchStiffness:0;
   if(stiffness){
    this.pitchAngularVelocity+=(slope-this.pitch)*stiffness*h;
    this.pitchAngularVelocity*=Math.exp(-tune.pitchDamping*h);
   }else this.pitchAngularVelocity*=Math.exp(-tune.airPitchDamping*h);
   this.pitchAngularVelocity=clamp(this.pitchAngularVelocity,-tune.maxPitchRate,tune.maxPitchRate);
   this.pitch=clamp(this.pitch+this.pitchAngularVelocity*h,-tune.maxPitch,tune.maxPitch);
   // Wheelie is a chassis rotation around the rear axle. It must not raise or
   // lower the vertical physics target, because that would turn angular
   // motion into artificial centre-of-mass velocity.
   const frontTarget=frontGround-Math.tan(this.pitch)*half;
   const rearTarget=rearGround+Math.tan(this.pitch)*half;
   const frontVelocity=(frontTarget-this.frontTarget)/h,rearVelocity=(rearTarget-this.rearTarget)/h;
   this.frontTarget=frontTarget;this.rearTarget=rearTarget;
   this.verticalVelocity-=VERTICAL_TUNING.gravity*h;
   this.y+=this.verticalVelocity*h;
   const hitFront=this.y<frontTarget,hitRear=this.y<rearTarget;
   if(hitFront||hitRear){
     const target=Math.max(hitFront?frontTarget:-Infinity,hitRear?rearTarget:-Infinity);
     const targetVelocity=frontTarget>=rearTarget?frontVelocity:rearVelocity;
     const impact=Math.max(0,targetVelocity-this.verticalVelocity);
     this.y=target;
     this.verticalVelocity=targetVelocity+(this.airborne?impact*tune.restitution:0);
     if(this.airborne&&impact>.55){
      this.landingImpact=Math.max(this.landingImpact,impact);
      this.landingFront ||= hitFront&&frontTarget>=target-.02;
      this.landingRear ||= hitRear&&rearTarget>=target-.02;
     }
   }
   const frontGap=this.y-frontTarget,rearGap=this.y-rearTarget;
   const naturalFrontContact=(hitFront||!this.airborne||this.verticalVelocity>=frontVelocity-VERTICAL_TUNING.contactReleaseSpeed)&&frontGap<=VERTICAL_TUNING.contactSlop&&this.verticalVelocity-frontVelocity<=VERTICAL_TUNING.contactReleaseSpeed;
   // During a wheelie the front tyre is visually raised, but the rear axle
   // remains the ground pivot. Wheelie clearance affects front-wheel contact
   // only; it never changes the chassis height or vertical target.
   const rearGroundPivot=this.rearWheelContact&&this.y-rearTarget<=VERTICAL_TUNING.contactSlop;
   const wheelieFrontClearance=wheelie>0.08&&rearGroundPivot;
   this.frontWheelContact=naturalFrontContact&&!wheelieFrontClearance;
   this.rearWheelContact=(hitRear||!this.airborne||this.verticalVelocity>=rearVelocity-VERTICAL_TUNING.contactReleaseSpeed)&&rearGap<=VERTICAL_TUNING.contactSlop&&this.verticalVelocity-rearVelocity<=VERTICAL_TUNING.contactReleaseSpeed;
   this.airborne=!this.frontWheelContact&&!this.rearWheelContact;
   if(!Number.isFinite(this.y)||!Number.isFinite(this.pitch))throw new Error('Vertical motorcycle physics produced a non-finite state');
  }
  return this.landingImpact;
 }
}
