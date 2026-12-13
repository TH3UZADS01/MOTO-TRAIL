import * as T from 'three';
import {ground,contactSurface} from './terrain';
import {blocked,overlapsHeight,type Obstacle} from './obstacle';
export type CrashKind='loop-out'|'collision'|'slide'|'nose-dive';
export const CRASH_TUNING={
 gravity:9.81,step:1/120,maxTravel:.12,sleepSpeed:.18,
 friction:{asfalto:.48,paralelepipedo:.46,terra:.38,cascalho:.32,areia:.55,lama:.24,grama:.30},
 // Game-scale sliding resistance, speed-dependent drag and roll response (1/s).
 bike:{friction:3.2,drag:1.9,response:10},
 rider:{friction:4,drag:3.4,response:11}
};
const v=new T.Vector3(),normal=new T.Vector3(),q=new T.Quaternion();
const forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),basis=new T.Matrix4();
const old=new T.Vector3(),errorQ=new T.Quaternion();
const surfaceFriction=(x:number,z:number)=>CRASH_TUNING.friction[contactSurface(x,z)];
export class CrashBody {
 position=new T.Vector3();velocity=new T.Vector3();orientation=new T.Quaternion();angular=new T.Vector3();
 grounded=false;sleeping=false;quiet=0;
 private readonly restPose=new T.Quaternion();
 private readonly restNormal=new T.Vector3();
 private readonly support:T.Vector3[]=[];
 private side=0;
 get restingSide(){return this.side}
 constructor(public half=new T.Vector3(.38,.65,1),public center=new T.Vector3(0,.65,0),private readonly body:'bike'|'rider'='bike'){}
 // Extremes of the actual wheels, bars and chassis, in centre-of-mass space.
 setSupport(points:T.Vector3[]){this.support.length=0;for(const p of points)this.support.push(p.clone().sub(this.center))}
 clearance(floor=ground){
  let gap=Infinity;
  if(this.support.length){
   for(const point of this.support){
    v.copy(point).applyQuaternion(this.orientation).add(this.position);
    gap=Math.min(gap,v.y-floor(v.x,v.z,this.position.y));
   }
   return gap;
  }
  if(this.body==='rider'){
   // Rounded shoulders and hips let the rider roll without vaulting
   // from one corner of a rectangular collider to the next.
   const radius=Math.min(.23,this.half.x,this.half.z);
   up.set(0,1,0).applyQuaternion(this.orientation);
   for(let i=-1;i<=1;i++){
    v.copy(this.position).addScaledVector(up,i*(this.half.y-radius));
    gap=Math.min(gap,v.y-radius-floor(v.x,v.z,this.position.y));
   }
   return gap;
  }
  for(const x of [-1,0,1])for(const z of [-1,0,1])for(const y of [-1,1]){
   v.set(x*this.half.x,y*this.half.y,z*this.half.z).applyQuaternion(this.orientation).add(this.position);
   gap=Math.min(gap,v.y-floor(v.x,v.z,this.position.y));
  }return gap;
 }
 origin(target=new T.Vector3()){return target.copy(this.center).applyQuaternion(this.orientation).negate().add(this.position)}
 private chooseSide(){
  right.set(1,0,0).applyQuaternion(this.orientation);
  forward.set(0,0,1).applyQuaternion(this.orientation);
  const bank=right.dot(normal),roll=this.angular.dot(forward);
  this.side=Math.sign(Math.abs(bank)>.025?bank:roll)||1;
  this.restNormal.copy(normal);
  if(this.body==='bike'){
   forward.projectOnPlane(normal);
   if(forward.lengthSq()<.0025)forward.crossVectors(right,normal);
   forward.normalize();right.copy(normal).multiplyScalar(this.side);
   up.crossVectors(forward,right);
  }else{
   // The rider's long axis is local Y. Lay the shoulders and legs
   // along the ground instead of freezing the pose at first contact.
   up.set(0,1,0).applyQuaternion(this.orientation).projectOnPlane(normal);
   if(up.lengthSq()<.01)up.copy(forward).projectOnPlane(normal);
   up.normalize();right.copy(normal).multiplyScalar(this.side);
   forward.crossVectors(right,up);
  }
  this.restPose.setFromRotationMatrix(basis.makeBasis(right,up,forward)).normalize();
 }
 private settleOnGround(h:number){
  if(!this.side)this.chooseSide();
  else{
   // Transport the chosen side across changes of grade without flipping yaw.
   this.restPose.premultiply(q.setFromUnitVectors(this.restNormal,normal)).normalize();
   this.restNormal.copy(normal);
  }
  // Damped angular response. Retain impact spin and start tipping during
  // the slide, including when the initial balance is exactly vertical.
  errorQ.copy(this.orientation).invert().premultiply(this.restPose);
  const angle=2*Math.acos(Math.min(1,Math.abs(errorQ.w)));
  const response=CRASH_TUNING[this.body].response;
  v.set(errorQ.x,errorQ.y,errorQ.z).normalize();
  this.angular.addScaledVector(v,(errorQ.w<0?-1:1)*angle*response*response*h)
   .multiplyScalar(Math.exp(-1.85*response*h)).clampLength(0,8);
  return angle;
 }
 step(dt:number,obstacles:readonly Obstacle[],floor=ground,friction=surfaceFriction){
  if(dt<=0)return;
  if(this.sleeping){
   const touching=obstacles.some(o=>o.moving && this.position.y-this.half.y<o.moving.roof &&
     this.position.y+this.half.y>o.moving.floor && blocked(o,this.position.x,this.position.z,Math.min(this.half.x,this.half.z)));
   if(!touching)return;
   this.sleeping=false;this.quiet=0;
  }
  const count=Math.max(1,Math.ceil(dt/CRASH_TUNING.step),Math.ceil(this.velocity.length()*dt/CRASH_TUNING.maxTravel));
  const h=dt/count,r=Math.min(this.half.x,this.half.z);
  for(let i=0;i<count;i++){
   this.velocity.y-=CRASH_TUNING.gravity*h;
   old.copy(this.position);this.position.addScaledVector(this.velocity,h);
   for(const o of obstacles){
    if(!overlapsHeight(o,this.position.y-this.half.y,this.position.y+this.half.y))continue;
    if(o.moving && (this.position.y-this.half.y>=o.moving.roof || this.position.y+this.half.y<=o.moving.floor))continue;
    if(!blocked(o,this.position.x,this.position.z,r))continue;
    if(o.halfX!==undefined){
     const c=Math.cos(o.angle??0),s=Math.sin(o.angle??0),dx=old.x-o.x,dz=old.z-o.z;
     const lx=dx*c-dz*s,lz=dx*s+dz*c;
     if(Math.abs(lx)-(o.halfX??o.r)>Math.abs(lz)-(o.halfZ??o.r))normal.set((Math.sign(lx)||1)*c,0,-(Math.sign(lx)||1)*s);
     else normal.set((Math.sign(lz)||1)*s,0,(Math.sign(lz)||1)*c);
    }else normal.set(old.x-o.x,0,old.z-o.z).normalize();
    if(o.moving){
     const extent=Math.abs(normal.x*Math.cos(o.angle!)-normal.z*Math.sin(o.angle!))>.5?o.halfX!:o.halfZ!;
     const gap=(this.position.x-o.x)*normal.x+(this.position.z-o.z)*normal.z;
     this.position.addScaledVector(normal,Math.max(0,extent+r-gap));
     const inward=(this.velocity.x-o.moving.vx)*normal.x+(this.velocity.z-o.moving.vz)*normal.z;
     if(inward<0)this.velocity.addScaledVector(normal,-inward);
     continue;
    }
    const closing=this.velocity.dot(normal);
    if(closing<0){this.position.x=old.x;this.position.z=old.z;this.velocity.addScaledVector(normal,-1.08*closing);this.angular.multiplyScalar(.65)}
   }
   const spin=this.angular.length();if(spin>0)this.orientation.premultiply(q.setFromAxisAngle(v.copy(this.angular).normalize(),spin*h)).normalize();
   // A rotating support can recede by several centimetres in a substep.
   // Follow that change while supported, but allow genuine drops and launches.
   const gap=this.clearance(floor);
   const rollAllowance=this.grounded?Math.min(.08,spin*h*this.half.length()):0;
   this.grounded=gap<=.003+rollAllowance;
   if(this.grounded){
    this.position.y-=gap;
    const e=.15,x=this.position.x,z=this.position.z;
    const y=this.position.y;
    normal.set((floor(x-e,z,y)-floor(x+e,z,y))/(2*e),1,(floor(x,z-e,y)-floor(x,z+e,y))/(2*e)).normalize();
    const impact=this.velocity.dot(normal);
    if(impact<0)this.velocity.addScaledVector(normal,-impact);
    const tune=CRASH_TUNING[this.body],mu=friction(x,z);
    const tangent=v.copy(this.velocity).projectOnPlane(normal),speed=tangent.length();
    const drag=mu*(tune.friction*CRASH_TUNING.gravity+tune.drag*speed);
    const scrub=!this.side?Math.min(.28,Math.max(0,-impact)*.035):0;
    if(speed>0)this.velocity.addScaledVector(tangent,-Math.min(1,scrub+drag*h/speed));
    const angle=this.settleOnGround(h);
    if(angle<.005&&this.velocity.length()<CRASH_TUNING.sleepSpeed&&this.angular.length()<.12)this.quiet+=h;else this.quiet=0;
    if(this.quiet>.3){
     this.orientation.copy(this.restPose);this.position.y-=this.clearance(floor);
     this.sleeping=true;this.velocity.set(0,0,0);this.angular.set(0,0,0);break;
    }
   }else{this.angular.multiplyScalar(Math.exp(-.08*h));this.quiet=0}
  }
 }
}
export class CrashState {
 bike=new CrashBody();rider?:CrashBody;elapsed=0;
 readonly incoming=new T.Vector3();readonly angular=new T.Vector3();
 constructor(public kind:CrashKind,position:T.Vector3,orientation:T.Quaternion,velocity:T.Vector3,angular:T.Vector3){
  this.incoming.copy(velocity);this.angular.copy(angular);
  this.bike.orientation.copy(orientation);this.bike.position.copy(this.bike.center).applyQuaternion(orientation).add(position);
  this.bike.velocity.copy(velocity);this.bike.angular.copy(angular);
 }
 detach(position:T.Vector3,orientation:T.Quaternion,center:T.Vector3,half:T.Vector3){
  const b=this.rider=new CrashBody(half,center,'rider');b.orientation.copy(orientation);b.position.copy(center).applyQuaternion(orientation).add(position);
  // A low-side starts by rolling about the tyre contact patch. Use its
  // longer lever so the rider clears the seat even going over a crest.
  const pivot=this.kind==='slide'?this.bike.origin():this.bike.position;
  b.velocity.copy(this.incoming).add(v.copy(this.angular).cross(b.position.clone().sub(pivot)));
  b.angular.copy(this.angular).multiplyScalar(.65);if(this.kind==='collision')b.angular.add(new T.Vector3(2,0,.8).applyQuaternion(orientation));
  return b;
 }
 private separate(rider:CrashBody){
  const bike=this.bike;
  if(!bike.grounded||!rider.grounded||(bike.sleeping&&rider.sleeping))return;
  v.subVectors(rider.position,bike.position);
  if(Math.abs(v.y)>1||v.lengthSq()>9)return;
  // Project the rider's shoulder-to-boot capsule onto the two axes of
  // the fallen bike. Release along the nearest edge, not through a wheel.
  forward.set(0,0,1).applyQuaternion(bike.orientation);
  forward.y=0;
  if(forward.lengthSq()<.01)return;
  forward.normalize();right.set(forward.z,0,-forward.x);
  up.set(0,1,0).applyQuaternion(rider.orientation);
  const length=Math.max(0,rider.half.y-.23);
  const along=v.dot(forward),across=v.dot(right);
  const endGap=bike.half.z+.38+length*Math.abs(up.dot(forward))-Math.abs(along);
  const sideGap=bike.half.y+.27+length*Math.abs(up.dot(right))-Math.abs(across);
  const overlap=Math.min(endGap,sideGap);
  if(overlap<=0)return;
  const axis=endGap<sideGap?forward:right;
  axis.multiplyScalar(Math.sign(axis.dot(v))||-bike.restingSide);
  const opening=v.subVectors(rider.velocity,bike.velocity).dot(axis);
  // Cancel closing speed and ease out of any overlap through the normal
  // motion solver, so walls and terrain still constrain both bodies.
  const impulse=Math.max(0,Math.min(3,overlap*12)-opening);
  const share=bike.sleeping?1:rider.sleeping?0:.75;
  rider.velocity.addScaledVector(axis,share*impulse);
  bike.velocity.addScaledVector(axis,-(1-share)*impulse);
 }
 step(dt:number,obstacles:readonly Obstacle[]){
  if(dt<=0)return;
  this.elapsed+=dt;
  if(this.rider)this.separate(this.rider);
  this.bike.step(dt,obstacles);this.rider?.step(dt,obstacles);
 }
}
