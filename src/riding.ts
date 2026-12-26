import * as T from 'three';
import {inForestFord} from './alem-da-rodovia';
import {CrashState,type CrashKind} from './crash';
import {SimcadeHandling,leanLimit} from './simcade';
import {SteeringInstability} from './steering-instability';
import {RiderPosture,ergonomics,sportBankRelief,pivotCounterweight,tankTuckWeight} from './rider-posture';
import {WheelContact,surfaces,touringAssist,rainGrip,looseGroundLoad} from './traction';
import {pavementRelief} from './pavement';
import {overlapsHeight,wallImpact} from './obstacle';
import {Suspension,loadTuning,trailRelief,unload,underbodyStrike} from './suspension';
import {adventure,gearingScale} from './adventure-tuning';
import {idleFlutter,plugPulse,plugSymptoms} from './plug';
import {oilEffects} from './oil';
import {conditionFactor,criticalCondition,factory} from './career';
import {Powertrain} from './powertrain';
import {Drift} from './drift';
import {BODY_TUNING,bodyDragMultiplier,clamp,counterweightBlend} from './body-control';
import {Fuel} from './fuel';
import {getVehicle,frontAbsModels,type VehicleSpec} from './vehicles';
import {nearestTravelRoute,groundOnRoute,contactSurface,SIZE,cliffAt,deepWater} from './terrain';
import {AIR_WHEEL_TUNING,VERTICAL_TUNING,VerticalPhysics} from './vertical-physics';
import {groundWithSpeedHumps} from './speed-humps';
import type {Obstacle} from './world';
const CRASH_SPEED=35/3.6; // Closing speed perpendicular to the obstacle, in m/s.
export const BRAKING_TUNING={deceleration:7.5,inputResponse:20,gripReserve:.96};
const TUCKED_REAR_BRAKE_GAIN=.30;
const TUCKED_REAR_BRAKE_RELEASE_THRESHOLD=.01;
export interface WheelieDebugState {gear:number;rpm:number;wheelTorque:number;pitchTorque:number;stabilizingTorque:number;angle:number}
export interface BrakingDebugState {
 speedBefore:number;speedAfterIntegration:number;speedAfterPipeline:number;brakeInput:number;throttleInput:number;turnInput:number;steering:number;lean:number;pitch:number;
 requestedLongitudinalForce:number;appliedLongitudinalForce:number;requestedLateralForce:number;appliedLateralForce:number;
 frontLongitudinalLimit:number;rearLongitudinalLimit:number;frontLateralLimit:number;rearLateralLimit:number;
 frontForceScale:number;rearForceScale:number;lateralForceScale:number;effectiveDeceleration:number;postIntegrationSpeedDelta:number;
}
const trailResponse={asfalto:0,paralelepipedo:0,grama:0,terra:1,cascalho:.95,areia:.8,lama:.7};
export function steeringAngle(speed:number,input:number,wheelie=0,extraLock=0){
 const lock=(.56+.14*counterweightBlend(speed,wheelie))/(1+(Math.abs(speed)/6.5)**2);
 return input*Math.min(.70,lock*(1+extraLock));
}
export function automaticTuckInput(input:number,speed:number,topSpeed:number){return clamp(input+Math.min(1,Math.max(0,speed)/(topSpeed*.8)),-1,1);}
export class CruiseControl {
 active=false;
 targetKmh=0;
 private throttle=0;
 private integral=0;
 private suppressManual=false;
 activate(speedKmh:number,manualHeld=false){
  if(speedKmh<20)return false;
  this.active=true;this.targetKmh=speedKmh;this.throttle=0;this.integral=0;this.suppressManual=manualHeld;
  return true;
 }
 deactivate(){this.active=false;this.targetKmh=0;this.throttle=0;this.integral=0;this.suppressManual=false}
 observeManualThrottle(held:boolean){
  if(!this.active)return false;
  if(this.suppressManual){
   if(!held)this.suppressManual=false;
   return false;
  }
  if(held){this.deactivate();return true}
  return false;
 }
 update(speedKmh:number,dt:number){
  if(!this.active)return 0;
  const error=this.targetKmh-Math.abs(speedKmh);
  this.integral=clamp(this.integral+error*dt*.012,-.18,.18);
  const target=clamp(.42+error*.018+this.integral,0,1);
  this.throttle+=(target-this.throttle)*(1-Math.exp(-dt*2.8));
  return clamp(this.throttle,0,1);
 }
}
const rollingDeceleration=.22;
export function airResistance(speed:number,aerodynamicDrag:number,topSpeed:number){
  const ratio=clamp(speed/(topSpeed*.85),0,1);
  const windScale=.7*(.16+.54*ratio*ratio*(3-2*ratio));
  return speed*speed*aerodynamicDrag*windScale;
}
function coastingAcceleration(speed:number,grip:number,windDrag:number,loadRatio:number){
  return -rollingDeceleration*(1+loadRatio)-windDrag-speed*speed*(1-grip)*.012-(1-grip)*1.7;
}
function applyServiceBrake(speed:number,deceleration:number,dt:number){
  return speed-Math.sign(speed)*Math.min(Math.abs(speed),deceleration*dt);
}
export class Ride {
  readonly instability=new SteeringInstability();
  readonly handling=new SimcadeHandling();
  private trailBlend=0;
  private get tuckedTurn(){
    if(!this.frontWheelGrounded||!this.rearWheelGrounded||this.drift.active||this.wheelie>.03)return 0;
    return tankTuckWeight(this.bodyLean)*(1-this.posture.stand)*T.MathUtils.smoothstep(this.speed,15,32);
  }
  private get steeringDemand(){
    const extraLock=this.trailBlend*.17+.25*this.tuckedTurn;
    return steeringAngle(this.speed,this.steer,this.wheelie,extraLock);
  }
  get handlebarAngle(){
    // Drift already rotates the chassis relative to the path. Aim the front wheel
    // back along that path without feeding the correction into yaw a second time.
    const slip=this.drift.slip;
    const blend=T.MathUtils.smoothstep(Math.abs(slip),.005,.065);
    return T.MathUtils.lerp(this.steeringDemand,clamp(-1.45*slip,-.48,.48),blend);
  }
  frontContact=new WheelContact();
  rearContact=new WheelContact();
  wetness=0;
  windX=0;windZ=0;
  readonly posture=new RiderPosture();
  assistedSlide=0;
  setBrakingDiagnostics(enabled:boolean){this.brakingDiagnosticsEnabled=enabled;if(!enabled)this.brakingDiagnostics=undefined}
  get slideAssist(){return touringAssist.countersteer*(1-Math.abs(this.rearContact.lateralSlip))}
  sampleContact(x:number,z:number){
    if(this.sandAt?.(x,z)??this.softGround)return 'areia';
    return contactSurface(x,z);
  }
  sandAt?:(x:number,z:number)=>boolean;
  eventObstacles:Obstacle[]=[];softGround=false;
  equipment=factory();cargoLoad=0;
  engine=new Powertrain();engineThrottle=0;
  drift=new Drift();
  suspension=new Suspension();
  burnoutSpeed=0;
  // During a burnout only the front is held. Keep the engine mix under load.
  get audioBrakeInput(){return this.burnoutSpeed>0?0:this.brakeInput}
  get gear(){return this.engine.gear}
  set gear(value:number){this.engine.gear=value}
  fuel=new Fuel();spec:VehicleSpec=getVehicle('pop');pushing=false;brakeInput=0;fallen=false;private impact=0;crash?:CrashState;private slipTime=0;private wheelieAngularVelocity=0;
  brakingDiagnosticsEnabled=false;brakingDiagnostics?:BrakingDebugState;
  bodyLean=0;wheelie=0;wheelieLaunch=0;groundStrike=0;frontBrakeSlip=0;frontWheelSpeed=0;rearWheelSpeed=0;private wheelieLaunchCommandActive=false;private wheelieHeld=false;private brakePressure=0;private tuckedBrakePressure=0;wheelieDebug:WheelieDebugState={gear:1,rpm:0,wheelTorque:0,pitchTorque:0,stabilizingTorque:0,angle:0};
  get topSpeed(){return this.engine.speedAtRedline(this.spec,this.spec.gears)}
   resetBody(){this.groundStrike=0;this.frontBrakeSlip=0;this.trailBlend=0;this.instability.reset();this.posture.reset();this.frontContact=new WheelContact();this.rearContact=new WheelContact();this.assistedSlide=0;this.engine.resetEngineBrake();this.handling.reset(this.lean);this.suspension.reset();this.burnoutSpeed=0;this.engineThrottle=0;this.engine.cancelBlip();this.drift.reset();this.bodyLean=0;this.wheelie=0;this.wheelieAngularVelocity=0;this.wheelieLaunch=0;this.wheelieLaunchCommandActive=false;this.brakePressure=0;this.tuckedBrakePressure=0;this.engine.resetClutchKick();}
  takeImpact(){const impact=this.impact;this.impact=0;return impact}
  applyTrafficImpact(hit:import('./network').TrafficImpact){
    if(this.fallen)return;
    this.x=hit.x;this.z=hit.z;
    if(hit.fallen){
      // Seed the existing crash with the incoming rider momentum, then resolve the bike.
      const vx=Math.sin(this.heading)*this.speed+hit.nx*hit.intensity*.35;
      const vz=Math.cos(this.heading)*this.speed+hit.nz*hit.intensity*.35;
      this.speed=Math.min(90,Math.hypot(vx,vz));
      this.beginCrash('collision',Math.atan2(vx,vz));
      const body=this.crash!.bike;
      body.velocity.x=hit.vx;body.velocity.z=hit.vz;
      body.angular.y+=hit.nx*Math.cos(this.heading)-hit.nz*Math.sin(this.heading);
    }else if(hit.intensity>1){
      // Guide a moving bike toward the free tangent instead of repeatedly driving into the panel.
      if(hit.speed>1){
        const delta=Math.atan2(hit.vx,hit.vz)-this.heading;
        this.heading+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.20,.20);
      }
      this.drift.reset();this.wheelie=0;this.wheelieAngularVelocity=0;
    }
    this.speed=hit.speed;
  }
  x=-310;z=0;heading=0;speed=0;steer=0;lean=0;distance=0;
  private readonly vertical=new VerticalPhysics();
  private flightHeading=0;
  terrainBank=0;
  get visualLean(){const limit=leanLimit(this.spec);return clamp(this.lean+this.terrainBank,-limit,limit)}
  // applyBikePose subtracts the stroke from the wheel contact plane. Include
  // the small tyre displacements here without feeding them to jump physics.
  get visualY(){return this.y+(this.suspension.front.relief+this.suspension.rear.relief)*.5}
  get visualPitch(){return this.pitch+Math.atan2(this.suspension.front.relief-this.suspension.rear.relief,this.spec.wheelbase)}
  private updateBank(dt:number){
    const dx=.4*Math.cos(this.heading),dz=-.4*Math.sin(this.heading);
    const slope=this.airborne?0:Math.atan2(this.groundAt(this.x+dx,this.z+dz)-this.groundAt(this.x-dx,this.z-dz),.8);
    // The rider balances toward vertical at speed. Keep the road bank out
    // of the steering, wheelie and instability controllers.
    const bank=clamp(slope,-.5,.5)*.38/(1+Math.abs(this.speed)/10);
    this.terrainBank+=(bank-this.terrainBank)*(1-Math.exp(-dt*14));
  }
  get y(){return this.vertical.y}
  set y(value:number){this.vertical.y=value}
  get pitch(){return this.vertical.pitch}
  set pitch(value:number){this.vertical.pitch=value}
  get verticalVelocity(){return this.vertical.verticalVelocity}
  get pitchAngularVelocity(){return this.vertical.pitchAngularVelocity}
  get frontWheelGrounded(){return this.vertical.frontWheelContact}
  get rearWheelGrounded(){return this.vertical.rearWheelContact}
  get airborne(){return this.vertical.airborne}
  get landingImpact(){return this.vertical.landingImpact}
  get frontLandingImpact(){return this.vertical.frontImpact}
  get rearLandingImpact(){return this.vertical.rearImpact}
  private updateWheelSpin(dt:number,rearBrakeInput:number,locked:boolean){
    const previousSpin=this.frontWheelSpeed+this.rearWheelSpeed;
    const drag=Math.exp(-AIR_WHEEL_TUNING.drag*dt);
    const braking=this.airborne?AIR_WHEEL_TUNING.flightBrake:AIR_WHEEL_TUNING.brakeDeceleration;
    const approachZero=(speed:number,deceleration:number)=>Math.sign(speed)*Math.max(0,Math.abs(speed)-deceleration*dt);
    if(this.frontWheelGrounded)this.frontWheelSpeed=this.speed*(1-this.frontBrakeSlip);
    else this.frontWheelSpeed=approachZero(this.frontWheelSpeed,this.brakePressure*braking)*drag;
    if(this.rearWheelGrounded)this.rearWheelSpeed=locked?0:this.speed*(1+this.rearContact.slipRatio);
    else{
      const powerScale=clamp(this.spec.power/2,.45,1.5);
      const drive=this.airborne?AIR_WHEEL_TUNING.flightDrive*(1-clamp(this.brakeInput*3,0,1)):AIR_WHEEL_TUNING.driveAcceleration;
      if(this.gear>0&&!locked)this.rearWheelSpeed+=this.engineThrottle*powerScale*drive*dt;
      this.rearWheelSpeed=approachZero(this.rearWheelSpeed,(locked?1:rearBrakeInput)*braking)*drag;
      const limit=Math.max(this.spec.maxSpeed,this.topSpeed,Math.abs(this.speed))*AIR_WHEEL_TUNING.maxSpeedRatio;
      this.rearWheelSpeed=clamp(this.rearWheelSpeed,-limit,limit);
    }
    if(this.airborne){
      // Exchange angular momentum with the two wheels. Throttle raises
      // the nose, braking lowers it, neither pushes the bike through air.
      const wheelMass=(this.spec.mass??100)*.055;
      const totalMass=(this.spec.mass??100)+this.spec.riderMass+this.cargoLoad;
      const inertia=totalMass*(this.spec.wheelbase*VERTICAL_TUNING.pitchRadiusRatio)**2;
      const deltaSpin=this.frontWheelSpeed+this.rearWheelSpeed-previousSpin*drag;
      const reaction=.7*wheelMass*this.spec.wheelRadius*deltaSpin/inertia;
      this.vertical.applySpinReaction(reaction*AIR_WHEEL_TUNING.pitchResponse,
        this.spec.wheelbase,this.spec.centerOfMassRearDistance);
    }
  }
  constructor(private readonly sampleGround:(x:number,z:number,y?:number)=>number=groundWithSpeedHumps){this.recover()}
  private groundAt=(x:number,z:number)=>this.sampleGround(x,z,this.y);
  contact(){const dx=Math.sin(this.heading),dz=Math.cos(this.heading),front=this.groundAt(this.x+dx*this.spec.wheelbase/2,this.z+dz*this.spec.wheelbase/2),rear=this.groundAt(this.x-dx*this.spec.wheelbase/2,this.z-dz*this.spec.wheelbase/2);this.vertical.align(front,rear,this.spec.wheelbase);this.updateBank(Infinity);this.frontWheelSpeed=this.rearWheelSpeed=this.speed;}
  recover(){const n=nearestTravelRoute(this.x,this.z,this.y),p=n.track.points[n.index],q=n.track.points[n.index+1];this.x=p.x;this.z=p.z;this.y=groundOnRoute(p.x,p.z,n.track.id);this.heading=Math.atan2(q.x-p.x,q.z-p.z);this.speed=0;this.lean=0;this.steer=0;this.fallen=false;this.crash=undefined;this.resetBody();this.engine.reset(this.spec.idleRpm);this.contact()}
  beginCrash(kind:CrashKind,travelHeading=this.heading){
    if(this.crash&&this.fallen)return;
    const terrain=new T.Quaternion().setFromEuler(new T.Euler(-this.pitch,0,this.lean));
    const lift=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-this.wheelie);
    const heading=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),this.heading);
    const pivot=new T.Vector3(0,.32,-this.spec.wheelbase/2);
    const offset=pivot.clone().sub(pivot.clone().applyQuaternion(lift)).applyQuaternion(terrain).applyQuaternion(heading);
    const orientation=heading.clone().multiply(terrain).multiply(lift);
    const velocity=new T.Vector3(Math.sin(travelHeading)*this.speed,this.verticalVelocity,Math.cos(travelHeading)*this.speed);
    const tumble=kind==='nose-dive'?clamp(this.frontLandingImpact*.65,2.5,5):kind==='loop-out'?-this.wheelieAngularVelocity:kind==='collision'?2.4:0;
    const angular=new T.Vector3(tumble,0,kind==='slide'?Math.sign(this.lean||-this.steer||1)*2.8:kind==='collision'?1.4:this.handling.rate).applyQuaternion(heading);
    this.engine.stop();this.crash=new CrashState(kind,new T.Vector3(this.x,this.y,this.z).add(offset),orientation,velocity,angular);
    if(kind==='nose-dive')this.crash.bike.velocity.multiplyScalar(.7);
    this.drift.reset();this.fallen=true;this.engineThrottle=0;this.burnoutSpeed=0;this.instability.reset();this.engine.cancelBlip();
  }
  private firingTime=0;
  plugMiss=0;
  private updatePlug(dt:number){
    const wear=this.equipment.maintenance?.plugWear??0;
    this.plugMiss=0;
    if(!this.engine.running||wear<50)return;
    this.firingTime+=dt;
    const idle=this.spec.idleRpm;
    this.plugMiss=plugPulse(wear,this.firingTime,this.engine.rpm<idle*1.8);
    if(this.engine.rpm<=idle*1.15&&this.engineThrottle<.05)
      this.engine.rpm=idle*idleFlutter(wear,this.firingTime);
  }
  parkedIdle(dt:number){
    if(!this.engine.running||this.fallen)return;
    if(this.equipment.motor<=0||this.fuel.get(this.spec.id)<=0){this.engine.stop();return}
    this.engine.rpm=this.spec.idleRpm;this.engine.ratio=0;this.engine.clutch=0;
    this.engineThrottle=0;this.engine.limiting=this.engine.cutting=this.engine.lugging=false;
    this.updatePlug(dt);
    this.fuel.consume(this.spec.id,0,dt,0,0,0,false,this.engine.rpm);
    if(this.fuel.get(this.spec.id)<=0)this.engine.stop();
  }
  liftHere(){this.fallen=false;this.crash=undefined;this.slipTime=0;this.speed=0;this.lean=0;this.steer=0;this.resetBody();this.engine.reset(this.spec.idleRpm);this.contact()}
  step(dt:number,throttle:number,brake:number,turn:number,obstacles:Obstacle[],push=false,bodyInput=0,automatic=true,servicing=false,clutchLever=0,rearBrakeHeld=false,combinedBrakes=false,rearBrakeTuckContext=false){
    const prep=this.equipment.prep;
    this.engine.torqueScale=prep?.engine==='cam'?adventure.camTorqueGain:1;
    this.engine.finalRatioScale=gearingScale(this.spec.id,prep?.gearing??'original');
    const suspension=adventure.suspension[prep?.suspension??'original'];
    const baseMass=(this.spec.mass??100)+this.spec.riderMass;
    const loadRatio=this.cargoLoad/baseMass;
    const initialSpeed=this.speed;
    const verticalStartX=this.x,verticalStartZ=this.z;
    let speedAfterIntegration=initialSpeed;
    let debugRequestedLongitudinalForce=0,debugAppliedLongitudinalForce=0;
    let debugRequestedLateralForce=0,debugAppliedLateralForce=0;
    let debugFrontLongitudinalLimit=0,debugRearLongitudinalLimit=0,debugFrontLateralLimit=0,debugRearLateralLimit=0;
    let debugFrontForceScale=1,debugRearForceScale=1,lateralForceScale=1;
    dt=clamp(dt,0,.1);
    // Release a stationary pivot with the lever, without residual brake
    // pressure rotating the bike past the rider's chosen heading.
    if(this.burnoutSpeed>0&&brake<=0)this.brakePressure=0;
    this.brakePressure+=(clamp(brake,0,1)-this.brakePressure)*(1-Math.exp(-BRAKING_TUNING.inputResponse*dt));
    this.brakeInput=this.brakePressure;this.engineThrottle=0;
    const oil=this.equipment.maintenance&&oilEffects(this.spec.id,this.equipment.maintenance);
    this.engine.oilRoughness=oil?.rough??0;
    const wear=this.equipment.maintenance?.plugWear??0;
    const motor=conditionFactor('motor',this.equipment.motor)*(oil?.power??1)*(wear>=85?plugSymptoms(wear).power:1);
    brake=this.brakePressure*conditionFactor('freios',this.equipment.freios);

    if(this.fallen){
      if(!this.crash)this.beginCrash(this.wheelie>=BODY_TUNING.loopOutAngle?'loop-out':'slide');
      this.crash!.step(dt,obstacles.concat(this.eventObstacles));
      const p=this.crash!.bike.origin();this.x=p.x;this.y=p.y;this.z=p.z;
      this.speed=this.crash!.bike.velocity.length();this.engineThrottle=0;this.burnoutSpeed=0;this.engine.cancelBlip();return;
    }
    // Once the front is up, the rider holds the wheelie posture on his own,
    // as if the stick stayed back; pushing forward still brings it down.
    // The launch impulse on the ground stays fully manual.
    if(this.wheelie<=BODY_TUNING.airborneThreshold)this.wheelieHeld=bodyInput<-.25;
    const heldBack=this.wheelieHeld&&this.wheelie>BODY_TUNING.airborneThreshold&&bodyInput<=0?-1:clamp(bodyInput,-1,1);
    this.bodyLean+=(heldBack-this.bodyLean)*(1-Math.exp(-BODY_TUNING.response*dt));
    throttle=Math.max(0,Math.min(1,throttle));if(this.engine.running&&(this.fuel.get(this.spec.id)<=0||this.equipment.motor<=0))this.engine.stop();
    if(!this.engine.running)throttle=0;
    const before=this.distance;
    const tucked=!this.posture.standing&&bodyInput>0;
    const tuckedRearBrakeContext=tucked||rearBrakeTuckContext;
    const rearBrakeRequested=rearBrakeHeld&&!push&&!servicing&&this.wheelie<=.08;
    const tuckedRearBrake=tuckedRearBrakeContext&&rearBrakeRequested&&Math.abs(this.drift.slip)<TUCKED_REAR_BRAKE_RELEASE_THRESHOLD;
    this.tuckedBrakePressure+=(Number(tuckedRearBrake)-this.tuckedBrakePressure)*(1-Math.exp(-BRAKING_TUNING.inputResponse*dt));
    const locked=rearBrakeRequested&&!tuckedRearBrakeContext&&this.tuckedBrakePressure<TUCKED_REAR_BRAKE_RELEASE_THRESHOLD;
    const tuckedRearBrakeInput=this.tuckedBrakePressure*TUCKED_REAR_BRAKE_GAIN;
    const combinedRearBrakeInput=combinedBrakes&&!locked?this.brakePressure*TUCKED_REAR_BRAKE_GAIN:0;
    const rearBrakeInput=Math.max(tuckedRearBrakeInput,combinedRearBrakeInput);
    this.brakeInput=clamp(this.brakePressure+rearBrakeInput,0,1);
    brake=(this.brakePressure+rearBrakeInput)*conditionFactor('freios',this.equipment.freios);
    const halfAxle=this.spec.wheelbase*Math.cos(this.pitch)/2,ax=Math.sin(this.heading)*halfAxle,az=Math.cos(this.heading)*halfAxle;
    const frontSurface=this.sampleContact(this.x+ax,this.z+az);
    const rearSurface=this.sampleContact(this.x-ax,this.z-az);
    const frontLoose=looseGroundLoad(frontSurface,this.spec.id,this.speed,this.wetness,loadRatio);
    const rearLoose=looseGroundLoad(rearSurface,this.spec.id,this.speed,this.wetness,loadRatio);
    const brakeSurface=frontSurface;
    this.frontContact.wetness=this.rearContact.wetness=this.wetness;
    const wetGrip=rainGrip(brakeSurface,this.wetness);
    const brakeGain=(prep?.brakes==='improved'?adventure.brakeGain:1)/(1+adventure.cargo.braking*loadRatio);
    const effectiveBrake=brake*brakeGain;
    const specBrake=this.spec.braking??1;
    const frontHop=unload(frontSurface,this.spec.id,this.x+ax,this.z+az,this.speed,suspension.travel);
    const rearHop=unload(rearSurface,this.spec.id,this.x-ax,this.z-az,this.speed,suspension.travel);
    const frontDemand=this.brakePressure*brakeGain*specBrake*conditionFactor('freios',this.equipment.freios)*BRAKING_TUNING.deceleration;
    const frontGrip=9.81*.78*this.frontContact.longitudinalGrip*(1-frontHop);
    const lock=this.frontWheelGrounded&&!frontAbsModels.has(this.spec.id)&&frontSurface!=='asfalto'&&frontSurface!=='paralelepipedo'
      ?T.MathUtils.smoothstep(frontDemand-frontGrip,0,2)*T.MathUtils.smoothstep(this.speed,2,6):0;
    this.frontBrakeSlip+=(lock-this.frontBrakeSlip)*(1-Math.exp(-dt*(lock>0?6:15)));
    const groundedBrakeInput=(this.frontWheelGrounded?this.brakePressure*this.frontContact.brakeContact*(1-frontHop)*(1-.3*this.frontBrakeSlip):0)+
      (this.rearWheelGrounded?rearBrakeInput*this.rearContact.brakeContact*(1-rearHop):0);
    const serviceBrakeDeceleration=groundedBrakeInput*conditionFactor('freios',this.equipment.freios)*brakeGain*specBrake*BRAKING_TUNING.deceleration*surfaces[brakeSurface].brake*wetGrip*Math.min(1.05,this.frontContact.tireGripMultiplier)*conditionFactor('pneus',this.equipment.pneus);
    const paved=rearSurface==='asfalto'||rearSurface==='paralelepipedo';
    const health=conditionFactor('pneus',this.equipment.pneus);
    const grip=health;
    // A flat tyre loses cornering grip much faster than it loses forward traction.
    const damage=clamp(1-this.equipment.pneus/criticalCondition,0,1);
    const rollingGrip=grip+.95*(1-grip);
    const driveGrip=grip+.74*(1-grip);
    const rearTraction=this.rearWheelGrounded?1:0;
    const roadPitch=this.airborne?0:this.pitch;
    // Quicker turn-in and countersteering on trails. Fade the extra lock at
    // speed and across mixed surfaces without changing traction or braking.
    const v=Math.abs(this.speed);
    const terrainResponse=push||!this.frontWheelGrounded?0:.75*trailResponse[frontSurface]+.25*trailResponse[rearSurface];
    const agility=terrainResponse*T.MathUtils.smoothstep(v,.5,5)*(1-.85*T.MathUtils.smoothstep(v,15,32));
    this.trailBlend+=(agility-this.trailBlend)*(1-Math.exp(-dt*24));
    const response=(paved?suspension.road:suspension.dirt)*(1+.45*this.trailBlend)/(1+adventure.cargo.steering*loadRatio);
    this.steer=this.handling.steer(dt,this.steer,turn,this.speed,this.spec,response/(1+.4*this.frontContact.rollingResistance)*(1-loadTuning.steeringFeedback*this.suspension.loadShift));
    this.pushing=push;
    // Use the last completed suspension sample for both tyre demand and yaw this tick.
    const disturbance=!push&&this.wheelie<.20?this.instability.physicalAngle:0;
    // With the driven tyre off the ground, use the free-rev response
    // without shifting out of gear. A front-first landing still has no load.
    const lever=this.rearWheelGrounded?clamp(clutchLever,0,1):1;
    const staticRear=(baseMass+this.cargoLoad)*9.81*(1-this.spec.centerOfMassRearDistance/this.spec.wheelbase);
    const rearLoad=this.rearWheelGrounded?(this.rearContact.normalLoad>0?this.rearContact.normalLoad/staticRear:1):0;
    const previousSlip=this.drift.slip;
    let powerSlip=0,drivingRear=false;
    if(locked)this.brakeInput=1;
    const burnout=this.rearWheelGrounded&&!locked&&lever===0&&!push&&Math.abs(this.speed)<.20&&this.wheelie<.02&&throttle*motor>=.18&&brake>=.25&&this.gear>0&&!this.engine.stalled;
    if(burnout){
      const target=this.engine.speedAtRedline(this.spec,this.gear)*Math.min(1,.35+.7*throttle);
      this.burnoutSpeed+=(target-this.burnoutSpeed)*(1-Math.exp(-8*dt));
      if(Math.abs(target-this.burnoutSpeed)<.01)this.burnoutSpeed=target;
    }else this.burnoutSpeed=0;
    const drivenSpeed=this.speed*(1+this.rearContact.slipRatio);
    // Hold the selected gear and let the driven wheel reach the limiter.
    this.engine.update(dt,burnout?this.burnoutSpeed:drivenSpeed,this.spec,this.topSpeed,throttle,burnout?0:brake,push,!burnout&&automatic&&lever===0,lever);
    this.engine.updateLeverRelease(dt,this.spec,drivenSpeed,lever,throttle,
      this.rearWheelGrounded&&!push&&!burnout&&!locked&&!servicing&&brake<.05&&this.fuel.get(this.spec.id)>0);
    const impulse=this.engine.releaseImpulse;
    // Keep the lever envelope normalized for take-up and slip timing. Only
    // asphalt gets the extra torque, scaled by the engine's power rating.
    const asphaltKick=rearSurface==='asfalto'?impulse*(.35+.36*this.spec.power):0;
    const clutchTorque=impulse+asphaltKick;
    this.engine.updateClutchKick(dt,this.spec,this.speed,throttle,brake,bodyInput,this.wheelie<BODY_TUNING.airborneThreshold,push||lever>0||impulse>0);
    if(this.fuel.get(this.spec.id)<=0||push||this.engine.stalled)this.engine.cancelBlip();
    this.engineThrottle=push||!this.engine.running||this.fuel.get(this.spec.id)<=0?0:this.engine.effectiveThrottle(throttle);
    this.updatePlug(dt);
    const coastForce=this.engine.updateEngineBrake(dt,this.spec,this.speed,this.engineThrottle,!push&&!burnout&&!servicing&&this.fuel.get(this.spec.id)>0)*(this.rearWheelGrounded?1:0);
    const windHeading=this.airborne?this.flightHeading:this.heading;
    const airSpeed=this.speed-this.windX*Math.sin(windHeading)-this.windZ*Math.cos(windHeading);
    const aero=this.spec.aerodynamicDrag*bodyDragMultiplier(this.bodyLean)*(1+.75*loadRatio)/(1+loadRatio);
    const windDrag=Math.sign(airSpeed)*airResistance(airSpeed,aero,this.spec.maxSpeed);
    if(this.airborne){
      this.speed=Math.max(0,this.speed-windDrag*dt);
      this.frontContact.update(dt,frontSurface,this.equipment.tyre,health,0,0,0,this.speed,0,this.spec.id);
      this.rearContact.update(dt,rearSurface,this.equipment.tyre,health,0,0,0,this.speed,0,this.spec.id);
    }else if(burnout){
      this.speed=0;
    }else if(push){
      if(this.speed>.2)this.speed=Math.max(0,this.speed-6*dt);
      else this.speed+=(-1.15-this.speed)*(1-Math.exp(-dt*5));
    }else if(this.speed<0){
      const integratedSpeed=Math.min(0,this.speed+3*dt);
      this.speed=applyServiceBrake(integratedSpeed,serviceBrakeDeceleration,dt);
      const appliedBrake=Math.abs(integratedSpeed-this.speed);
      debugRequestedLongitudinalForce=serviceBrakeDeceleration*(baseMass+adventure.cargo.inertia*this.cargoLoad);
      debugAppliedLongitudinalForce=dt>0?appliedBrake/dt*(baseMass+adventure.cargo.inertia*this.cargoLoad):0;
    }
    else if(this.speed<.15&&(throttle===0||locked)){this.speed=0;}
    else {
      const stalled=this.engine.stalled;
      const gearThrottle=locked||this.gear===0||stalled?0:this.engineThrottle*motor*(1-.65*this.plugMiss);
      const mass=baseMass+(1+(adventure.cargo.inertia-1)/this.spec.power)*this.cargoLoad;
      const sideAcceleration=this.speed*this.speed*Math.tan(this.steeringDemand+disturbance)/this.spec.wheelbase;
      debugRequestedLateralForce=sideAcceleration*mass;
      debugAppliedLateralForce=debugRequestedLateralForce;
      const baseAcceleration=coastingAcceleration(this.speed,rollingGrip,windDrag,loadRatio);
      const profile=this.spec.accelerationProfile;
      const profileScale=profile?T.MathUtils.lerp(profile.low*(1+2*(1-T.MathUtils.smoothstep(this.speed*3.6,0,100))),profile.high,
        T.MathUtils.smoothstep(this.speed*3.6,...profile.transitionKmh)):1;
      const scale=gearThrottle>0&&brake===0?(this.spec.accelerationScale??1)*profileScale:1;
      const driveAcceleration=this.engine.wheelForce(this.spec,this.speed,gearThrottle)*(1+clutchTorque)*driveGrip*rearTraction*scale/mass;
      drivingRear=driveAcceleration>0;
      let accelerationApplied=baseAcceleration+driveAcceleration-coastForce/(baseMass+this.cargoLoad);
      const lockBrake=locked&&this.rearWheelGrounded?Math.max(0,4*conditionFactor('freios',this.equipment.freios)-8*.32*effectiveBrake)*grip*rainGrip(rearSurface,this.wetness)*(this.spec.braking??1):0;
      accelerationApplied-=lockBrake;
      {
          const totalMass=baseMass+this.cargoLoad,weight=totalMass*9.81*Math.cos(this.pitch);
          const bias=this.spec.centerOfMassRearDistance/this.spec.wheelbase;
          const loaded=this.suspension.front.normalLoad+this.suspension.rear.normalLoad>0;
          const frontLoad=this.frontWheelGrounded?(loaded?this.suspension.front.normalLoad:weight*bias):0;
          const rearLoad=this.rearWheelGrounded?(loaded?this.suspension.rear.normalLoad:weight*(1-bias)):0;
          const frontShare=frontLoad/weight;
          const frontSideForce=totalMass*frontShare*sideAcceleration;
          const rearSideForce=totalMass*(1-frontShare)*sideAcceleration;
          const rearOtherForce=accelerationApplied*totalMass;
            const gripLimits=(contact:WheelContact,load:number)=>{
              const longitudinalLimit=BRAKING_TUNING.gripReserve*load*contact.longitudinalGrip;
              const lateralLimit=BRAKING_TUNING.gripReserve*load*contact.lateralGrip;
              return {longitudinalLimit,lateralLimit};
            };
            const frontCapacity=gripLimits(this.frontContact,frontLoad*(1-frontHop));
            const rearCapacity=gripLimits(this.rearContact,rearLoad*(1-rearHop));
            const ellipseScale=(longitudinal:number,lateral:number,longLimit:number,latLimit:number)=>{
              const longUse=Math.abs(longitudinal)/Math.max(.01,longLimit);
              const sideUse=Math.abs(lateral)/Math.max(.01,latLimit);
              return 1/Math.max(1,Math.hypot(longUse,sideUse));
            };
            const frontLongitudinal=0;
            const rearLongitudinal=rearOtherForce;
            const frontScale=ellipseScale(frontLongitudinal,frontSideForce,frontCapacity.longitudinalLimit,frontCapacity.lateralLimit);
            const rearScale=ellipseScale(rearLongitudinal,rearSideForce,rearCapacity.longitudinalLimit,rearCapacity.lateralLimit);
            const frontForce=frontLongitudinal*frontScale;
            const rearForce=rearLongitudinal*rearScale;
            const frontLateral=frontSideForce*frontScale;
            const rearLateral=rearSideForce*rearScale;
            accelerationApplied=(frontForce+rearForce)/totalMass;
            debugRequestedLateralForce=frontSideForce+rearSideForce;
            debugAppliedLateralForce=frontLateral+rearLateral;
            debugFrontLongitudinalLimit=frontCapacity.longitudinalLimit;debugRearLongitudinalLimit=rearCapacity.longitudinalLimit;
            debugFrontLateralLimit=frontCapacity.lateralLimit;debugRearLateralLimit=rearCapacity.lateralLimit;
            debugFrontForceScale=frontScale;debugRearForceScale=rearScale;
            const requestedSide=frontSideForce+rearSideForce;
            if(Math.abs(requestedSide)>.01)lateralForceScale=clamp((frontLateral+rearLateral)/requestedSide,0,1);
            this.frontContact.update(dt,frontSurface,this.equipment.tyre,health,frontLoad*(1-frontHop),frontForce,paved?frontLateral:frontSideForce,this.speed,frontLoose,this.spec.id);
            // Keep dry straight launches stable. Under power, cornering and water
            // let the rear tyre spin progressively as it exceeds the grip ellipse.
            const asphalt=rearSurface==='asfalto';
            const breakaway=asphalt?this.wetness+(1-this.wetness)*.45*T.MathUtils.smoothstep(Math.abs(sideAcceleration),1,7):paved?impulse:1;
            const spinning=breakaway>0&&drivingRear&&brake<.05&&rearLoad>0&&rearLongitudinal>rearForce;
            const tyreDemand=spinning?rearForce+.65*breakaway*(rearLongitudinal-rearForce):rearForce;
            this.rearContact.update(dt,rearSurface,this.equipment.tyre,health,rearLoad*(1-rearHop),tyreDemand,rearLateral,this.speed,rearLoose,this.spec.id);
            if(spinning){
              const spin=T.MathUtils.smoothstep(this.rearContact.slipRatio,.08,.45);
              const pace=T.MathUtils.smoothstep(this.speed,1-.6*impulse,6-3*impulse)*(1-.65*T.MathUtils.smoothstep(this.speed,15,32));
              // Vary the breakaway direction along the trail. Steering into the slide can catch it.
              const rut=Math.sin(this.x*.24+this.z*.31)+.4*Math.sin(this.x*.46-this.z*.21);
              powerSlip=spin*pace*breakaway*clamp((asphalt?.09:.17)*rut+.48*this.steer,-.32,.32);
            }
            const rolling=(frontLoad*this.frontContact.rollingResistance+rearLoad*this.rearContact.rollingResistance)/weight;
            const sink=rearSurface==='lama'||rearSurface==='areia'?Math.max(0,(totalMass-210)/130):0;
            accelerationApplied-=this.groundStrike+rolling*(1+sink)*(.65+.055*this.speed)*Math.min(1,this.speed);
            // Ground resistance dissipates momentum at the loaded tyres. It
            // acts after the grip ellipse so it also slows a coasting bike.
            accelerationApplied-=(frontLoad*this.frontContact.looseDeceleration+rearLoad*this.rearContact.looseDeceleration)/weight;
            if(frontLoad+rearLoad===0)accelerationApplied=baseAcceleration;
        }
        if(paved&&locked&&this.rearWheelGrounded&&accelerationApplied<0){
          // Apply the skid gain after tyre grip is resolved. When both brakes
          // are held, boost only the share attributed to the rear lock.
          const serviceBrake=8*effectiveBrake*grip*(this.spec.braking??1);
          const lockShare=lockBrake/Math.max(.001,lockBrake+serviceBrake);
          // A sliding rear tyre shares its grip between slowing down and
          // cornering. Limit the extra braking only as lateral demand builds.
          const corner=T.MathUtils.smoothstep(Math.abs(sideAcceleration),0,4);
          const boost=-accelerationApplied*6.5*lockShare;
          const available=Math.max(0,6.5*surfaces[rearSurface].brake*rainGrip(rearSurface,this.wetness)+accelerationApplied);
          accelerationApplied-=T.MathUtils.lerp(boost,Math.min(boost,available),corner);
        }
        // Gravity acts on the entire bike, independently of the selected
        // drive curve, tyre limits, clutch kick and rear skid multiplier.
        accelerationApplied-=9.81*Math.sin(roadPitch);
        const nextSpeed=this.speed+accelerationApplied*dt;
        // Carcass flex dissipates energy as a deflated tyre rolls. Keep
        // gravity, towing momentum and the engine free to overcome it.
        const flex=damage**2*Math.min(6,.024*Math.min(1,((this.spec.mass??100)+this.cargoLoad)/115)*this.speed**2);
        const integratedSpeed=Math.max(0,nextSpeed-flex*dt);
        this.speed=applyServiceBrake(integratedSpeed,serviceBrakeDeceleration,dt);
        const appliedBrake=Math.abs(integratedSpeed-this.speed);
        debugRequestedLongitudinalForce=serviceBrakeDeceleration*mass;
        debugAppliedLongitudinalForce=dt>0?appliedBrake/dt*mass:0;
    }
    // Local water resistance, independent of tyre grip and surface tuning.
    if(!this.airborne&&inForestFord(this.x,this.z))this.speed*=Math.exp(-.19*dt);
    speedAfterIntegration=this.speed;
    if(burnout||push||this.speed<=0){
     const weight=(baseMass+this.cargoLoad)*9.81,bias=this.spec.centerOfMassRearDistance/this.spec.wheelbase;
     this.frontContact.update(dt,frontSurface,this.equipment.tyre,health,this.frontWheelGrounded?weight*bias:0,0,0,this.speed,0,this.spec.id);
     this.rearContact.update(dt,rearSurface,this.equipment.tyre,health,this.rearWheelGrounded?weight*(1-bias):0,burnout&&this.rearWheelGrounded?weight:0,0,this.speed,0,this.spec.id);
    }
    if(this.airborne)this.drift.active=false;
    else this.drift.update(dt,locked&&this.rearWheelGrounded,initialSpeed,this.steer,rearSurface,this.rearContact.lateralGrip,rearLoad,powerSlip);
    // Front-wheel steering has less authority while lifted; retain assisted balance.
    const steeringGrip=1-(1-BODY_TUNING.wheelieSteering)*clamp(this.wheelie/BODY_TUNING.balancePoint,0,1);
    const postureGain=this.posture.stand*ergonomics[this.spec.id].assist;
    const uprightSteering=paved?1-postureGain*clamp(this.speed/24,0,1):1+postureGain*Math.abs(this.frontContact.lateralSlip);
    const cornerGrip=frontSurface==='asfalto'?T.MathUtils.lerp(1,lateralForceScale,.55+.35*this.wetness):
      T.MathUtils.lerp(1,lateralForceScale,this.frontContact.looseLoad);
    const contactSteering=(1-.35*this.frontBrakeSlip)*(1-frontHop)*uprightSteering*(1-.35*Math.abs(this.frontContact.lateralSlip))*cornerGrip;
    // A locked rear lets the front wheel pull the bike around a tighter arc.
    // The gain rises as the bike slows; translation still determines all turning.
    const skidSteering=this.drift.active?1+.75/(1+(this.speed/9)**2):1;
    // Rear-wheel steering remains available during wheelies and front-only
    // landings. Only complete loss of both-wheel contact removes yaw authority.
    const hasGroundContact=this.frontWheelGrounded||this.rearWheelGrounded;
    const steeringContact=hasGroundContact?1:0;
    const yaw=skidSteering*contactSteering*this.speed*Math.tan(this.steeringDemand+disturbance)/this.spec.wheelbase*grip*steeringGrip*steeringContact;
    const previousHeading=this.heading;
    const moving=this.speed>.15&&!this.airborne;
    if(!this.airborne&&!moving)this.drift.reset();
    this.heading+=burnout?BODY_TUNING.burnoutYawRate*this.steer*throttle*dt:moving?this.drift.chassisTurn(yaw*dt,previousSlip):yaw*dt;
    // Turn around the rear contact patch, not the bike centre: the rear tyre
    // rolls along its own line and the front describes the arc around it.
    if(moving&&!burnout&&this.speed<10){
     // Fade the low-speed pivot before the rear tyre starts steering a slide.
     const pivot=1-T.MathUtils.smoothstep(this.speed,4,10);
     const dHeading=this.heading-previousHeading,half=this.spec.wheelbase/2*pivot;
     const rearX=this.x-Math.sin(previousHeading)*half,rearZ=this.z-Math.cos(previousHeading)*half;
     const vx=this.x-rearX,vz=this.z-rearZ,cos=Math.cos(dHeading),sin=Math.sin(dHeading);
     this.x=rearX+vx*cos+vz*sin;this.z=rearZ+vz*cos-vx*sin;
    }
    const slideTarget=!burnout&&!push?this.rearContact.lateralSlip*.16+powerSlip*.32:0;
    this.assistedSlide+=(slideTarget-this.assistedSlide)*(1-Math.exp(-dt*9));
    const travelHeading=this.airborne?this.flightHeading:this.heading-this.drift.slip-this.assistedSlide*(1-this.slideAssist);
    let x=this.x+Math.sin(travelHeading)*this.speed*dt,z=this.z+Math.cos(travelHeading)*this.speed*dt;
    if(burnout){
      // Keep the inside boot fixed in world space as the chassis rotates around it.
      const footX=(this.steer<0?-1:1)*BODY_TUNING.pivotLateral,footZ=BODY_TUNING.pivotForward;
      const dc=Math.cos(previousHeading)-Math.cos(this.heading),ds=Math.sin(previousHeading)-Math.sin(this.heading);
      x+=footX*dc+footZ*ds;
      z+=footZ*dc-footX*ds;
    }
    const dx=x-this.x,dz=z-this.z,travelSq=dx*dx+dz*dz;
    let hitObject=false,closingSpeed=0;const impactNormal=new T.Vector3();
    const checkObstacle=(o:Obstacle)=>{
      if(!overlapsHeight(o,this.y,this.y+1.6))return;
      const ox=o.x-this.x,oz=o.z-this.z,radius=o.r+.35;
      if(Math.abs(ox)>radius+Math.abs(dx)||Math.abs(oz)>radius+Math.abs(dz))return;
      if(o.halfX!==undefined){
       const normal=wallImpact(o,this.x,this.z,dx,dz,.35);
       if(normal>0){hitObject=true;
        if(Math.abs(this.speed)*normal>closingSpeed){
         closingSpeed=Math.abs(this.speed)*normal;
         const c=Math.cos(o.angle??0),s=Math.sin(o.angle??0),rx=this.x-o.x,rz=this.z-o.z;
         const lx=rx*c-rz*s,lz=rx*s+rz*c;
         if(Math.abs(lx)-o.halfX!>Math.abs(lz)-(o.halfZ??o.r))impactNormal.set(Math.sign(lx)*c,0,-Math.sign(lx)*s);
         else impactNormal.set(Math.sign(lz)*s,0,Math.sign(lz)*c);
        }
       }
       return;
      }
      const toward=ox*dx+oz*dz;
      if(travelSq===0||toward<=0)return;
      const t=Math.min(1,toward/travelSq);
      if((ox-t*dx)**2+(oz-t*dz)**2>=radius*radius)return;
      hitObject=true;
      // The perpendicular offset from the path determines how directly the bike hits.
      const cross=ox*dz-oz*dx;
      const normalFraction=Math.sqrt(Math.max(0,1-cross*cross/(travelSq*radius*radius)));
      if(Math.abs(this.speed)*normalFraction>closingSpeed){
       closingSpeed=Math.abs(this.speed)*normalFraction;
       const entry=Math.max(0,(toward-Math.sqrt(Math.max(0,toward*toward-travelSq*(ox*ox+oz*oz-radius*radius))))/travelSq);
       impactNormal.set(this.x+dx*entry-o.x,0,this.z+dz*entry-o.z).normalize();
      }
    };
    obstacles.forEach(checkObstacle);this.eventObstacles.forEach(checkObstacle);
    // The riverbed can drop away faster than the tyres descend. Decks are
    // already excluded by deepWater, so don't use bed height as a bypass.
    const terrainObstacle=deepWater(x,z)||(cliffAt(x,z)&&this.y<=this.groundAt(x,z)+.35);
    const hit=hitObject||terrainObstacle||Math.abs(x)>SIZE/2-30||Math.abs(z)>SIZE/2-30;
    if(hit){
      if(burnout)this.heading=previousHeading;
      this.impact=Math.max(this.impact,Math.abs(this.speed));
      if(closingSpeed>=CRASH_SPEED){
        this.beginCrash('collision',travelHeading);
        // The obstacle resolves the motorcycle impulse; the rider inherits pre-impact speed.
        const velocity=this.crash!.bike.velocity;
        velocity.addScaledVector(impactNormal,-Math.min(0,velocity.dot(impactNormal)));
        this.speed=Math.hypot(velocity.x,velocity.z);if(this.speed<1e-6)this.speed=0;
        this.crash!.bike.angular.addScaledVector(new T.Vector3(0,1,0),impactNormal.x*Math.cos(this.heading)-impactNormal.z*Math.sin(this.heading));
        return;
      }
      this.drift.reset();this.wheelie=0;this.wheelieAngularVelocity=0;this.speed=0;
    }else {this.x=x;this.z=z;this.distance+=Math.abs(this.speed)*dt}
    // A pulled clutch disconnects the wheel: revving in a wheelie must not
    // lift the bike. The release impulse still kicks when the lever drops.
    const liftThrottle=locked?0:throttle*motor*(1-damage*.75)*(1-lever);
    const wheeliePhysics=this.engine.wheeliePhysics(this.spec,this.speed,liftThrottle,this.bodyLean);
    this.wheelieDebug={gear:this.engine.gear,rpm:this.engine.rpm,wheelTorque:wheeliePhysics.wheelTorque,pitchTorque:wheeliePhysics.pitchTorque*BODY_TUNING.wheeliePitchForceScale,stabilizingTorque:wheeliePhysics.stabilizingTorque,angle:this.wheelie};
    const physicalWheelieMargin=this.engine.allowWheelie(this.spec,this.speed,liftThrottle,brake,this.bodyLean);
     // Once airborne, transmit throttle torque without requiring a new body pull.
     const airborne=this.wheelie>BODY_TUNING.airborneThreshold;
     const activeWheelie=this.rearWheelGrounded&&!locked&&!hit&&!push&&!this.engine.stalled&&throttle>0&&(airborne||physicalWheelieMargin>0)&&this.speed>=BODY_TUNING.minWheelieSpeed;
    // Extra lift only during the pull/clutch impulse, not during neutral-body balancing.
    const launchLoad=Math.max(clamp(-this.bodyLean,0,1),clamp((this.engine.clutchKickGain-1)/BODY_TUNING.clutchBoost,0,1));
    const launchCommand=activeWheelie&&launchLoad>.12;
    if(launchCommand&&!this.wheelieLaunchCommandActive)this.wheelieLaunch=Math.max(this.wheelieLaunch,launchLoad);
    else this.wheelieLaunch*=Math.exp(-1.8*dt);
    this.wheelieLaunchCommandActive=launchCommand;
    let pitchMoment=activeWheelie?wheeliePhysics.pitchTorque*BODY_TUNING.wheeliePitchForceScale*(this.spec.wheelieAssist??1)*(1+BODY_TUNING.launchPitchBoost*launchLoad):0;
    // Power lift uses the actual gear, clutch, torque curve and loaded centre of mass.
    // Keep the existing body pull and clutch kick available for deliberate wheelies.
    if(drivingRear&&!hit&&this.speed>=BODY_TUNING.minWheelieSpeed*(1-.7*impulse)&&brake<.05&&(launchLoad<.12||asphaltKick>0)){
      const gripShare=clamp(this.rearContact.longitudinalGrip/surfaces.asfalto.long,0,1);
      const support=(baseMass+this.cargoLoad)*9.81*this.spec.centerOfMassRearDistance;
      const drive=wheeliePhysics.tractionForce*this.spec.centerOfMassHeight/support;
      // Let the clutch take up from a standstill before the front unloads.
      const takeUp=Math.max(T.MathUtils.smoothstep(this.speed,4,6),impulse);
      const liftKick=asphaltKick*gripShare**3;
      const power=drive*(1+impulse*gripShare+liftKick)*(this.gear===1?1.19:1.1)*gripShare*(1-.55*Math.abs(this.lean))*takeUp;
      if(!airborne&&launchLoad<.12)pitchMoment*=takeUp;
      if(rearSurface==='asfalto'){
        const lift=power-1.8*this.wheelie;
        pitchMoment=Math.max(pitchMoment,wheeliePhysics.stabilizingTorque*clamp(lift,0,1.28+.35*impulse+.5*liftKick));
        if(asphaltKick>0&&launchLoad<.12){
          // Ease the lift before momentum carries a neutral rider past balance.
          const rise=(this.wheelie+.38*Math.max(0,this.wheelieAngularVelocity))/Math.max(1,this.spec.power/3.8);
          pitchMoment*=1-.9*T.MathUtils.smoothstep(rise,.28,.60);
        }
      }else pitchMoment*=gripShare;
    }
     const mass=baseMass+adventure.cargo.inertia*this.cargoLoad;
     const gravityMoment=wheeliePhysics.stabilizingTorque*Math.cos(this.wheelie)-mass*9.81*this.spec.centerOfMassHeight*Math.sin(this.wheelie)*BODY_TUNING.gravityLiftFactor;
    // Engine braking also pulls the front down in a wheelie, harder at
    // high revs and in low gears; a pulled clutch disconnects it.
    const brakeMoment=(brake*1.6+this.engine.engineBrakeStrength*.95)*wheeliePhysics.stabilizingTorque;
    const bodyMoment=-this.bodyLean*wheeliePhysics.stabilizingTorque*BODY_TUNING.wheelieControlGain;
     // Throttle release returns the front promptly even without using the brake.
     // Fade this assistance out under braking to preserve the existing brake response.
     const coastLoad=clamp(1-throttle*(1-lever)/.3,0,1)*(1-clamp(brake/.1,0,1));
     const coastMoment=this.wheelie>0?wheeliePhysics.stabilizingTorque*BODY_TUNING.coastReturnTorque*coastLoad:0;
     const netMoment=pitchMoment-gravityMoment-brakeMoment+bodyMoment-coastMoment;
     // Blend by missing support torque: small throttle corrections remain smooth,
     // while releasing the throttle or braking produces a prompt weighted descent.
     const descentBlend=this.wheelie>0?clamp(-netMoment/(wheeliePhysics.stabilizingTorque*.4),0,1):0;
     const rotationScale=BODY_TUNING.wheelieAngularAccelerationScale+(BODY_TUNING.descentAccelerationScale-BODY_TUNING.wheelieAngularAccelerationScale)*descentBlend;
     const baseDamping=airborne?BODY_TUNING.airborneDamping:BODY_TUNING.wheelieDamping;
     const damping=baseDamping+(BODY_TUNING.descentDamping-baseDamping)*descentBlend;
     const angularAcceleration=netMoment*rotationScale-this.wheelieAngularVelocity*damping;
    if(this.airborne)this.wheelieAngularVelocity=0;
    else{
     this.wheelieAngularVelocity+=angularAcceleration*dt;
     this.wheelie=Math.max(0,this.wheelie+this.wheelieAngularVelocity*dt);
    }
     // Ground contact absorbs downward rotation instead of storing imaginary momentum.
     if(this.wheelie===0)this.wheelieAngularVelocity=Math.max(0,this.wheelieAngularVelocity);
    this.wheelieDebug.angle=this.wheelie;
    if(this.wheelie>BODY_TUNING.loopOutAngle&&this.wheelieAngularVelocity>0){this.beginCrash('loop-out',travelHeading);return}
    this.fuel.consume(this.spec.id,this.distance-before,dt,this.engineThrottle,this.speed,this.pitch,push||!this.engine.running||servicing,this.engine.rpm,this.cargoLoad);
    if(dt>0){
     if(!this.airborne)this.flightHeading=travelHeading;
     const verticalImpact=this.vertical.step(dt,verticalStartX,verticalStartZ,this.x,this.z,this.heading,this.spec.wheelbase,this.wheelie,this.groundAt,this.spec.centerOfMassRearDistance);
     if(this.vertical.frontLandingAngle>=VERTICAL_TUNING.noseDiveAngle){
      this.beginCrash('nose-dive',travelHeading);
      return;
     }
     // Ground contact can change at the end of this very step (ramp crest,
     // rear-first or front-first landing). Restore yaw immediately instead
     // of waiting for a later input or reduced speed.
     const landingHasGroundContact=this.frontWheelGrounded||this.rearWheelGrounded;
     if(!steeringContact&&landingHasGroundContact){
      const landingSteeringContact=1;
      const landingYaw=skidSteering*contactSteering*this.speed*Math.tan(this.steeringDemand+disturbance)/this.spec.wheelbase*grip*steeringGrip*landingSteeringContact;
      this.heading+=landingYaw*dt;
     }
     if(verticalImpact>0)this.suspension.absorbLanding(this.frontLandingImpact,this.rearLandingImpact);
     this.updateBank(dt);
     const half=this.spec.wheelbase*Math.cos(this.pitch)/2;
     const dx=Math.sin(this.heading)*half,dz=Math.cos(this.heading)*half;
     const fx=this.x+dx,fz=this.z+dz,rx=this.x-dx,rz=this.z-dz;
     const rolling=clamp(Math.abs(this.speed)/1.5,0,1);
     const frontBump=rolling*trailRelief(frontSurface,fx,fz);
     const rearBump=rolling*trailRelief(rearSurface,rx,rz);
     const pavement=pavementRelief(fx,fz);
     // Keep the steering disturbance in its original centimetre range.
     const frontRelief=pavement+frontBump*.28;
     const suspensionLift=this.airborne?Math.max(this.wheelie,.20):this.wheelie;
     const climb=((this.x-verticalStartX)*Math.sin(this.heading)+(this.z-verticalStartZ)*Math.cos(this.heading))*Math.tan(this.pitch);
     this.suspension.step(dt,this.spec,this.groundAt(fx,fz)+pavement,this.groundAt(rx,rz)+pavementRelief(rx,rz),
       dt>0?(this.speed-initialSpeed)/dt:0,this.cargoLoad,suspensionLift,suspension.travel,suspension.frequency,this.pitch,this.posture.rise,
       climb,this.frontWheelGrounded,this.rearWheelGrounded,frontBump,rearBump);
     this.groundStrike=this.frontWheelGrounded?underbodyStrike(this.spec.id,frontSurface,this.suspension.front.travel,frontBump,Math.abs(this.speed)):0;
     if(this.groundStrike>.2)this.impact=Math.max(this.impact,6*this.groundStrike);
     if(push||this.fallen||servicing)this.instability.reset();
     else this.instability.step(dt,this.spec,this.speed,this.suspension,this.frontContact,this.equipment,this.cargoLoad,this.handling.assist,this.steer,this.wheelie,frontRelief,rearSurface==='paralelepipedo'?.9:rearSurface!=='asfalto'&&rearSurface!=='grama'?.72:1,frontSurface);
    }
    this.updateWheelSpin(dt,rearBrakeInput,locked);
    const {front,rear}=this.suspension;
    this.posture.step(dt,this.spec.id,this.speed,this.lean,yaw*this.speed,this.suspension.acceleration,!paved,this.rearContact.lateralSlip,front.travel,rear.travel,this.bodyLean,this.steer,this.frontWheelGrounded,this.rearWheelGrounded);
    if(burnout)this.posture.sideLean=pivotCounterweight(this.steer);
    const cornerPose=this.posture.sideLean;
    const bodyRelief=sportBankRelief(this.spec,cornerPose,this.bodyLean,this.posture.stand,this.speed,yaw*this.speed,this.cargoLoad);
    const bankResponse=1+.30*this.trailBlend;
    if(!burnout){
     this.lean=this.handling.bank(dt,this.lean,yaw*this.speed,this.speed,this.steer,this.spec,bodyRelief,bankResponse,this.tuckedTurn);
    }else{
     const bank=-BODY_TUNING.burnoutLean*this.steer;
     this.lean+=(bank-this.lean)*(1-Math.exp(-dt*BODY_TUNING.burnoutLeanResponse));
     this.handling.reset(this.lean);
    }

    const lost=!push&&!burnout&&this.speed>6&&this.brakeInput<.1&&Math.abs(this.lean)>.22&&Math.abs(this.frontContact.lateralSlip)>.65;
    this.slipTime=lost?this.slipTime+dt:Math.max(0,this.slipTime-dt*2);
    if(this.slipTime>.55)this.beginCrash('slide',travelHeading);
    if(this.brakingDiagnosticsEnabled)this.brakingDiagnostics={
     speedBefore:initialSpeed,speedAfterIntegration,speedAfterPipeline:this.speed,brakeInput:this.brakeInput,throttleInput:throttle,turnInput:turn,steering:this.steer,lean:this.lean,pitch:this.pitch,
     requestedLongitudinalForce:debugRequestedLongitudinalForce,appliedLongitudinalForce:debugAppliedLongitudinalForce,requestedLateralForce:debugRequestedLateralForce,appliedLateralForce:debugAppliedLateralForce,
     frontLongitudinalLimit:debugFrontLongitudinalLimit,rearLongitudinalLimit:debugRearLongitudinalLimit,frontLateralLimit:debugFrontLateralLimit,rearLateralLimit:debugRearLateralLimit,
     frontForceScale:debugFrontForceScale,rearForceScale:debugRearForceScale,lateralForceScale,effectiveDeceleration:(initialSpeed-this.speed)/Math.max(dt,.001),postIntegrationSpeedDelta:this.speed-speedAfterIntegration
    };

  }
}
