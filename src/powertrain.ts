import {plugStart,bumpSpeed,electricStart,crankCost,STARTER} from './starter';
import {hasPedal,type Battery} from './battery';
import type { VehicleSpec } from "./vehicles";
import { BODY_TUNING, clamp } from "./body-control";
// Gameplay RPM calibration, not manufacturer dyno data.*
export const ENGINE_TUNING = {
  idleRpm: 1400,
  shiftDelay: 0.22,
  shiftBlend: 0.06,
  shiftSettle: 0.64,
  shiftSwing: 0.12, // Maximum fraction of the usable RPM range.
  cutHz: 8, // Fallback para specs antigas sem cutFrequencyHz.
  cutDuty: 0.32,
  cutGain: 0.16,
  rpmResponse: 20, // Free or slipping engine reaches 90% of a throttle step in 115 ms.
  rpmFallResponse: 2.5, // Motor livre perde 90% do excesso de giro em cerca de 0,92 s.
  clutchSlipRpm: 700,
  clutchTakeUpSeconds: 0.17,
  clutchReleaseSpeed: 3, // m/s
  clutchPullSpeed: 4, // m/s, start squeezing before the bike stops
  clutchPullSeconds: 0.25,
  shiftClutchHold: 0.075,
  revMatchDuration: 0.3,
  blipThrottle: 0.65,
  revMatchIntensity: 0.32,
  revMatchOvershootRpm: 650,
  revMatchMinimumRpm: 180,
  revMatchVolume: 0.45,
};
// Keep the limiter latched through the small RPM dip caused by each ignition cut.*
export const LIMITER_TUNING = { entryRpm: 25, releaseRpm: 100 };
const smoothstep = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
export class Powertrain {
  constructor(private readonly intakeSubmerged=()=>false){}
  private blipEnabled = true;
  get autoBlip() {
    return this.blipEnabled;
  }
  set autoBlip(enabled: boolean) {
    this.blipEnabled = enabled;
    if (!enabled) this.cancelBlip();
  }
  cancelBlip() {
    this.revMatchTime = 0;
    this.revMatchPeak = 0;
  }
  get blipThrottle() {
    return this.autoBlip
      ? ENGINE_TUNING.blipThrottle * this.revMatchEnvelope
      : 0;
  }
  effectiveThrottle(input: number) {
    return this.running ? Math.max(clamp(input, 0, 1), this.blipThrottle) : 0;
  }
  gear = 1;
  onGearShift?:()=>void;
  rpm = ENGINE_TUNING.idleRpm;
  private shiftFromGear = 0;
  private shiftPulse?: { age: number; gap: number; swing: number; spec: VehicleSpec };
  get shiftActive() {
    return !!this.shiftPulse;
  }
  // The motor note and tach share one transient. Torque, wear and the limiter
  // keep using the RPM coupled to the wheel.
  get indicatedRpm() {
    if (!this.shiftPulse) return this.rpm;
    const { age, gap, swing, spec } = this.shiftPulse;
    const { shiftBlend, shiftSettle } = ENGINE_TUNING;
    const blend = 1 - smoothstep(age / shiftBlend);
    const t = clamp((age - shiftBlend) / shiftSettle, 0, 1);
    // Keep the second swing audible under acceleration, then fade to rest.
    const rebound = swing * Math.sin(3 * Math.PI * t) * Math.cos(Math.PI * t / 2);
    return clamp(this.rpm + gap * blend - rebound, spec.idleRpm, spec.redlineRpm);
  }
  private clearShiftPulse() {
    this.shiftFromGear = 0;
    this.shiftPulse = undefined;
  }
  private updateShiftPulse(dt: number, speed: number, spec: VehicleSpec, throttle: number, lever: number, push: boolean) {
    if (!this.running || !this.gear || push || speed < 0.5 || this.limiting) {
      this.clearShiftPulse();
      return;
    }
    // A manual change with the clutch pulled only kicks in on engagement.
    if (lever >= 1) {
      this.shiftPulse = undefined;
      return;
    }
    if (this.shiftFromGear) {
      const gap = this.estimatedRpm(spec, speed, this.shiftFromGear) - this.estimatedRpm(spec, speed);
      this.clearShiftPulse();
      if (Math.abs(gap) < 100) return;
      const maxSwing = (spec.redlineRpm - spec.idleRpm) * ENGINE_TUNING.shiftSwing;
      // Downshifts already have a throttle blip, so give them a lighter bounce.
      const swing = clamp(gap * (gap > 0 ? 0.255 + 0.12 * throttle : 0.18), -maxSwing, maxSwing);
      this.shiftPulse = { age: 0, gap, swing, spec };
    }
    if (!this.shiftPulse) return;
    this.shiftPulse.age += dt;
    if (this.shiftPulse.age + 1e-9 >= ENGINE_TUNING.shiftBlend + ENGINE_TUNING.shiftSettle)
      this.shiftPulse = undefined;
  }
  ratio = 0;
  limiting = false;
  cutting = false;
  clutch = 0;
  engineBrakeTorque=0; // Resistive torque at the rear wheel, Nm (magnitude).
  engineBrakeStrength=0; // Fraction of calibrated peak crank torque actually transmitted.
  private coastCurve=0;
  resetEngineBrake(){this.coastCurve=0;this.engineBrakeTorque=0;this.engineBrakeStrength=0}
  updateEngineBrake(dt:number,spec:VehicleSpec,speed:number,throttle:number,enabled:boolean){
    if(!enabled||this.gear===0||!this.running||this.clutch<=0||speed<=0){
      this.resetEngineBrake();return 0;
    }
    const wheelRpm=this.wheelRpmFromSpeed(speed,spec);
    const rev=clamp((Math.min(this.rpm,wheelRpm)-spec.idleRpm)/(spec.redlineRpm-spec.idleRpm),0,1);
    const curve=Math.pow(rev,spec.engineBrake.exponent*.7);
    this.coastCurve+=(curve-this.coastCurve)*(1-Math.exp(-dt*spec.engineBrake.response));
    this.engineBrakeStrength=this.coastCurve*this.clutch*(1-smoothstep(throttle/.18));
    this.engineBrakeTorque=spec.engineBrake.peakNm*1.7*this.engineBrakeStrength*this.getTotalRatio(spec);
    return this.engineBrakeTorque/spec.wheelRadius;
  }
  lugging = false;
  revMatchTime = 0;
  revMatchPeak = 0;
  revMatchSequence = 0;
  ignition:'off'|'starting'|'running'|'stalled'='running';
  get running(){return this.ignition==='running'}
  get stalled(){return this.ignition==='stalled'}
  set stalled(value:boolean){
    if(value)this.stop('stalled');
    else if(this.stalled)this.ignition='running';
  }
  private starterHeld=false;
  private crankLeft=0;
  private crankFails=false;
  private duration=0;
  private draw=0;
  starterRate=1;
  pedal=false;
  dimPanel=false;
  get kickStroke(){return this.ignition==='starting'&&this.pedal?Math.sin(Math.PI*(1-this.crankLeft/this.duration)):0}
  takeDraw(){const charge=this.draw;this.draw=0;return charge}
  pushShiftTick(dt:number){this.shiftCooldown=Math.max(0,this.shiftCooldown-dt)}
  prepareBumpStart(spec:VehicleSpec,automatic:boolean){
    if((this.ignition!=='off'&&this.ignition!=='stalled')||!Number.isFinite(bumpSpeed(spec.id)))return false;
    if(automatic)this.gear=2;
    return this.gear===2;
  }
  bumpStart(spec:VehicleSpec,speed:number,health:number,fuel:number,plugWear:number,random=Math.random){
    if(this.running||this.gear!==2||speed*3.6<bumpSpeed(spec.id)||health<=0||fuel<=0||this.intakeSubmerged())return false;
    const start=plugStart(health,plugWear,this.failedStarts.get(spec.id)??0);
    this.crankFails=random()<start.chance;
    this.finishStart(spec,plugWear,fuel);
    return this.running;
  }
  private failedStarts=new Map<VehicleSpec['id'],number>();
  stop(state:'off'|'stalled'='off'){
    this.clearShiftPulse();
    this.pedal=false;this.dimPanel=false;this.starterRate=1;
    this.ignition=state;this.crankLeft=0;this.rpm=this.ratio=this.clutch=0;
    this.limiting=this.cutting=this.lugging=false;
    this.cancelBlip();this.resetEngineBrake();this.resetLeverRelease();
  }
  cancelStarter(held=this.starterHeld){
    this.starterHeld=held;
    if(this.ignition==='starting')this.stop();
  }
  starter(dt:number,held:boolean,spec:VehicleSpec,health:number,fuel:number,safeGear:boolean,random=Math.random,plugWear=0,battery?:Battery,kick=false){
    const pressed=held&&!this.starterHeld;this.starterHeld=held;
    if(!held){this.cancelStarter();return}
    if(this.intakeSubmerged()){
      this.stop();
      if(pressed)return 'Entrada de ar submersa · retire a moto da água';
      return;
    }
    if(pressed&&this.running){this.stop();return 'Motor desligado'}
    if(pressed){
      if(health<=0)return 'Motor quebrado · repare na oficina';
      if(!safeGear)return 'Use neutro ou segure a embreagem';
      this.stop();
      this.pedal=!!battery&&hasPedal(spec.id)&&(kick||battery.batteryCharge<15);
      const electric=battery&&!this.pedal?electricStart(battery.batteryCharge,battery.batteryHealth):undefined;
      if(electric?.relay)return 'Bateria descarregada';
      const start=plugStart(health,plugWear,this.failedStarts.get(spec.id)??0);
      this.ignition='starting';
      this.dimPanel=!!electric?.dim;
      this.starterRate=1/(electric?.delay??1);
      this.duration=this.crankLeft=start.seconds/this.starterRate;
      this.crankFails=random()<Math.min(STARTER.maxFailure,start.chance+(electric?.risk??0));
    }
    if(this.ignition!=='starting')return;
    if(!safeGear||health<=0){this.stop();return 'Partida interrompida'}
    if(battery&&!this.pedal)this.draw+=crankCost(this.duration)*Math.min(dt,this.crankLeft)/this.duration;
    this.crankLeft-=dt;
    if(this.crankLeft>1e-8)return pressed?'Dando partida…':undefined;
    return this.finishStart(spec,plugWear,fuel);
  }
  private finishStart(spec:VehicleSpec,plugWear:number,fuel:number){
    this.stop();
    if(fuel<=0)return 'Sem combustível';
    if(this.crankFails){
      if(plugWear>=70)this.failedStarts.set(spec.id,Math.min(2,(this.failedStarts.get(spec.id)??0)+1));
      return 'Motor não pegou · solte e tente novamente';
    }
    this.failedStarts.delete(spec.id);
    this.ignition='running';this.rpm=spec.idleRpm;return 'Motor ligado';
  }
  private takeUp = 0;
  private manualLaunch = false;
  get assistedLever() {
    if (this.gear === 0) return 0;
    const shift = smoothstep(this.shiftCooldown / (this.shiftDelay - ENGINE_TUNING.shiftClutchHold));
    return Math.max(shift, this.launchLever);
  }
  private launchLever = 1;
  private updateLaunchLever(dt:number, speed:number, throttle:number, lever:number) {
    const {clutchReleaseSpeed, clutchTakeUpSeconds, clutchPullSpeed, clutchPullSeconds} = ENGINE_TUNING;
    const pace = Math.abs(speed);
    if (throttle <= 0 || !this.gear || !this.running) {
      this.manualLaunch = false;
      this.takeUp = 0;
      // Roll-off at walking pace should not snap the lever from the bite point to closed.
      const pull = 1 - smoothstep(pace / clutchPullSpeed);
      this.launchLever = Math.min(pull, this.launchLever + dt / clutchPullSeconds);
      return;
    }
    if (pace >= clutchReleaseSpeed) {
      this.manualLaunch = false;
      this.takeUp = 0;
    } else if (lever >= 0.8) {
      // A deliberate release must retain the rider's own timing.
      this.manualLaunch = true;
    } else if (!this.shiftCooldown) {
      this.takeUp = Math.min(1, this.takeUp + dt / clutchTakeUpSeconds);
    }
    // Move to the bite point under throttle, then let road speed finish engagement.
    this.launchLever = this.manualLaunch ? 0 :
      (1 - smoothstep(pace / clutchReleaseSpeed)) * (1 - 0.86 * this.takeUp);
  }
  oilRoughness=0;
  private get shiftDelay(){return ENGINE_TUNING.shiftDelay+this.oilRoughness*ENGINE_TUNING.shiftBlend}
  private engagedShiftDelay(spec:VehicleSpec,from:number){
    return spec.id==='tiger660'&&from>0&&this.gear>0?this.shiftDelay*.45:this.shiftDelay;
  }
  private shiftCooldown = 0;
  private phase = 0;
  private releaseGear = 0;
  private leverHeld = 0;
  private releaseCharge = 0;
  private releaseDelay = 0;
  private releaseTime = 0;
  releaseImpulse = 0;
  resetLeverRelease() {
    this.releaseGear = this.leverHeld = this.releaseCharge = this.releaseDelay = this.releaseTime = this.releaseImpulse = 0;
  }
  // Store the excess engine speed while the rider holds the lever. A slow
  // engagement dissipates that energy before the clutch bites.
  updateLeverRelease(dt:number,spec:VehicleSpec,speed:number,lever:number,throttle:number,enabled:boolean) {
    if(!enabled||!this.running||this.stalled||this.gear<1||throttle<.35||
       (this.releaseGear && this.releaseGear!==this.gear)){
      this.resetLeverRelease();
      return;
    }
    if(lever>=.8){
      const coupled=Math.max(spec.idleRpm,this.wheelRpmFromSpeed(speed,spec));
      const gap=(this.rpm-coupled)/(spec.redlineRpm-spec.idleRpm);
      this.releaseGear=this.gear;
      this.leverHeld=Math.min(.15,this.leverHeld+dt);
      this.releaseCharge=smoothstep((gap-.18)/.65)*smoothstep(this.leverHeld/.15);
      this.releaseDelay=this.releaseTime=this.releaseImpulse=0;
      return;
    }
    if(!this.releaseGear)return;
    const duration=.62;
    if(this.releaseTime===0){
      if(lever>.28){
        this.releaseDelay+=dt;
        if(this.releaseDelay>=.2)this.resetLeverRelease();
        return;
      }
      this.leverHeld=0;
      this.releaseCharge*=1-smoothstep(this.releaseDelay/.2);
      if(!this.releaseCharge){this.resetLeverRelease();return}
      this.releaseTime=duration;
    }
    if(lever>.28){this.resetLeverRelease();return}
    this.releaseTime=Math.max(0,this.releaseTime-dt);
    if(!this.releaseTime){this.resetLeverRelease();return}
    this.releaseImpulse=this.releaseCharge*Math.sin(Math.PI*this.releaseTime/duration);
  }
  get driveFactor() {
    return this.running && !this.cutting ? 1 : 0;
  }
  private updateLimiter(
    dt: number,
    wheelRpm: number,
    spec: VehicleSpec,
    throttle: number,
    brake: number,
    push: boolean,
  ) {
    // In top gear only allow for roundoff in the speed → RPM conversion.
    const entryRpm=this.gear===spec.gears?1e-8:LIMITER_TUNING.entryRpm;
    const threshold =
      this.gearLimitRpm(spec) -
      (this.limiting ? LIMITER_TUNING.releaseRpm : entryRpm);
    this.limiting =
      !push &&
      !this.stalled &&
      throttle > 0.25 &&
      brake < 0.05 &&
      wheelRpm >= threshold;
    if (this.limiting) this.phase = (this.phase + dt * (spec.cutFrequencyHz ?? ENGINE_TUNING.cutHz)) % 1;
    else this.phase = 0;
    this.cutting = this.limiting && this.phase < ENGINE_TUNING.cutDuty;
  }
  get torqueRpm() {
    return Math.max(0, this.rpm - this.revMatchPeak * this.revMatchEnvelope);
  }
  get revMatchEnvelope() {
    if (this.revMatchTime <= 0 || ENGINE_TUNING.revMatchDuration <= 0) return 0;
    return Math.sin(
      Math.PI *
        clamp(1 - this.revMatchTime / ENGINE_TUNING.revMatchDuration, 0, 1),
    );
  }
  private startRevMatch(
    targetRpm: number,
    spec: VehicleSpec,
    gearSteps: number,
  ) {
    if (!this.autoBlip || targetRpm <= spec.idleRpm) {
      this.cancelBlip();
      return;
    }
    const target = clamp(targetRpm, spec.idleRpm, spec.redlineRpm),
      headroom = Math.max(0, spec.redlineRpm - target);
    const requested = Math.max(
      ENGINE_TUNING.revMatchMinimumRpm,
      Math.max(0, target - this.rpm) * ENGINE_TUNING.revMatchIntensity +
        Math.max(0, gearSteps - 1) * ENGINE_TUNING.revMatchOvershootRpm * 0.25,
    );
    this.revMatchPeak = Math.min(headroom, requested);
    this.revMatchTime = ENGINE_TUNING.revMatchDuration;
    this.revMatchSequence++;
  }
  getGearRatio(spec: VehicleSpec, gear = this.gear) {
    if (gear === 0) return 0;
    if (gear === -1 && spec.id==='saveiro') return 3.18;
    return (
      spec.gearRatios[
        Math.max(0, Math.min(gear - 1, spec.gearRatios.length - 1))
      ] ?? 1
    );
  }
  torqueScale = 1;
  finalRatioScale = 1;
  getTotalRatio(spec: VehicleSpec, gear = this.gear) {
    return (
      this.getGearRatio(spec, gear) * spec.finalDrive * this.finalRatioScale
    );
  }
  wheelRpmFromSpeed(speed: number, spec: VehicleSpec, gear = this.gear) {
    if (speed <= 0) return 0;
    return (
      (speed * 60 * this.getTotalRatio(spec, gear)) /
      (2 * Math.PI * spec.wheelRadius)
    );
  }
  speedAtRpm(rpm: number, spec: VehicleSpec, gear = this.gear) {
    if (gear === 0) return 0;
    return (
      (Math.max(0, rpm) * (2 * Math.PI * spec.wheelRadius)) /
      (60 * this.getTotalRatio(spec, gear))
    );
  }
  private gearLimitRpm(spec: VehicleSpec, gear = this.gear) {
    return gear === spec.gears ? spec.topGearLimitRpm ?? spec.redlineRpm : spec.redlineRpm;
  }
  speedAtRedline(spec: VehicleSpec, gear = this.gear) {
    return this.speedAtRpm(this.gearLimitRpm(spec, gear), spec, gear);
  }
  torqueAtRpm(rpm: number, spec: VehicleSpec) {
    const curve = spec.torqueCurve,
      limited = clamp(rpm, curve[0].rpm, curve[curve.length - 1].rpm);
    for (let i = 1; i < curve.length; i++)
      if (limited <= curve[i].rpm) {
        const a = curve[i - 1],
          b = curve[i],
          t = (limited - a.rpm) / (b.rpm - a.rpm);
        return a.torqueNm + (b.torqueNm - a.torqueNm) * t;
      }
    return curve[curve.length - 1].torqueNm;
  }
  // The stock low-speed thresholds describe engine RPM, not fixed road speeds.
  private minimumKmh(spec: VehicleSpec, gear: number) {
    return (spec.gearMinSpeedKmh[gear - 1] ?? 0) / this.finalRatioScale;
  }
  gearLugFactor(speed: number, spec: VehicleSpec, gear = this.gear) {
    if (gear <= 1) return 1;
    const minimum = this.minimumKmh(spec, gear);
    if (minimum <= 0) return 1;
    const ratio = clamp((speed * 3.6) / Math.max(minimum, 0.01), 0, 1);
    const floor = [0.42, 0.28, 0.2, 0.14, 0.1][gear - 2] ?? 0.08;
    return floor + (1 - floor) * smoothstep(ratio);
  }
  wheelTorque(
    spec: VehicleSpec,
    speed: number,
    throttle = 1,
    gear = this.gear,
  ) {
    const overrun=Math.max(0,this.wheelRpmFromSpeed(speed,spec,gear)-this.gearLimitRpm(spec,gear));
    // Fade the low-speed torque boost before cruising or reaching the limiter.
    const lowSpeed=1-smoothstep(Math.abs(speed)/13);
    const lowRpm=1-smoothstep(this.wheelRpmFromSpeed(Math.abs(speed),spec,gear)/spec.peakPowerRpm);
    const delivered =
      clamp(throttle, 0, 1) *
      this.clutch *
      this.gearLugFactor(speed, spec, gear) *
      this.driveFactor*clamp(1-overrun/80,0,1);
    return (
      this.torqueAtRpm(this.torqueRpm, spec) *
      this.torqueScale * (1+.68*lowSpeed*lowRpm) *
      this.getTotalRatio(spec, gear) *
      delivered
    );
  }
  wheelForce(spec: VehicleSpec, speed: number, throttle = 1, gear = this.gear) {
    return this.wheelTorque(spec, speed, throttle, gear) / spec.wheelRadius;
  }
  estimatedRpm(spec: VehicleSpec, speed: number, gear = this.gear) {
    return clamp(
      this.wheelRpmFromSpeed(speed, spec, gear),
      spec.idleRpm,
      spec.redlineRpm,
    );
  }
  wheeliePhysics(
    spec: VehicleSpec,
    speed: number,
    throttle: number,
    bodyLean: number,
  ) {
    const wheelTorque = this.wheelTorque(spec, speed, throttle),
      tractionForce = wheelTorque / spec.wheelRadius;
    const rearArm =
      spec.centerOfMassRearDistance * (1 - 0.55 * clamp(-bodyLean, 0, 1));
    const comHeight =
      spec.centerOfMassHeight * (1 + 0.1 * clamp(-bodyLean, 0, 1));
    const mass = (spec.mass ?? 100) + spec.riderMass;
    return {
      wheelTorque,
      tractionForce,
      pitchTorque: tractionForce * comHeight,
      stabilizingTorque: mass * 9.81 * rearArm,
    };
  }
  allowWheelie(
    spec: VehicleSpec,
    speed: number,
    throttle: number,
    brake: number,
    bodyLean: number,
  ) {
    if (
      this.gear < 1 || this.gear > spec.gears || brake >= 0.05 ||
      speed < BODY_TUNING.minWheelieSpeed ||
      throttle < 0.45 ||
      this.limiting ||
      this.clutch < 0.12
    )
      return 0;
    const { pitchTorque, stabilizingTorque } = this.wheeliePhysics(
      spec,
      speed,
      throttle,
      bodyLean,
    );
    return pitchTorque *
      BODY_TUNING.wheeliePitchForceScale *
      (spec.wheelieAssist ?? 1) >=
      stabilizingTorque * BODY_TUNING.wheelieForceMargin
      ? 1
      : 0;
  }
  reset(idleRpm = ENGINE_TUNING.idleRpm) {
    this.clearShiftPulse();
    this.resetLeverRelease();
    this.gear = 1;
    this.cancelStarter();
    this.rpm = this.running?idleRpm:0;
    this.ratio = 0;
    this.limiting = false;
    this.cutting = false;
    this.clutch = 0;
    this.lugging = false;
    this.takeUp = 0;
    this.manualLaunch = false;
    this.launchLever = 1;
    this.shiftCooldown = 0;
    this.phase = 0;
    this.revMatchTime = 0;
    this.revMatchPeak = 0;
  }
  requestShift(
    direction: -1 | 1,
    speed: number,
    spec: VehicleSpec,
    _topSpeed: number,
  ) {
    if (spec.gears === 1 || this.shiftCooldown > 0) return false;
    if(spec.id==='saveiro'&&(this.gear===-1||this.gear===0&&direction===-1)){
      if(Math.abs(speed)>.001||this.gear===-1&&direction===-1)return false;
      this.clearShiftPulse();
      this.cancelBlip();
      this.resetLeverRelease();
      this.gear=direction===-1?-1:0;
      this.clutch=0;
      this.shiftCooldown=this.shiftDelay;
      this.onGearShift?.();
      return true;
    }
    const next = clamp(this.gear + direction, 0, spec.gears);
    if(!this.running){
      if(next===this.gear||next===0&&Math.abs(speed)>.001)return false;
      this.gear=next;this.shiftCooldown=this.shiftDelay;
      this.onGearShift?.();
      return true;
    }
    if (next === 0 && this.gear === 1) {
      if (Math.abs(speed) > 0.001) return false;
      this.clearShiftPulse();
      this.gear = 0;
      this.shiftCooldown = this.shiftDelay;
      this.clutch = 0;
      this.cancelBlip();
      this.resetLeverRelease();
      this.limiting = this.cutting = this.lugging = this.stalled = false;
      this.onGearShift?.();
      return true;
    }
    if (next === this.gear) return false;
    const oldGear = this.gear,
      previousRpm = this.rpm,
      nextRpm = this.wheelRpmFromSpeed(speed, spec, next),
      target = clamp(nextRpm, spec.idleRpm, spec.redlineRpm);
    if (direction === -1 && nextRpm > spec.redlineRpm) return false;
    // A revved neutral-to-first shift engages a spinning clutch. Preserve the
    // stored RPM instead of dropping to idle and starting a second take-up.
    if(oldGear===0&&next===1&&Math.abs(speed)<.5){
      const gap=(previousRpm-spec.idleRpm)/(spec.redlineRpm-spec.idleRpm);
      if(gap>.45){
        this.clearShiftPulse();
        this.resetLeverRelease();
        this.releaseGear=this.gear=1;
        this.releaseCharge=smoothstep((gap-.45)/.45);
        this.leverHeld=.15;
        this.manualLaunch=true;
        this.clutch=0;
        this.shiftCooldown=this.shiftDelay*.32;
        this.cancelBlip();
        this.limiting=this.cutting=false;
        this.onGearShift?.();
        return true;
      }
    }
    this.shiftFromGear ||= oldGear;
    this.gear = next;
    this.clutch = 0;
    // Bidirectional quickshifter shortens the torque interruption between gears.
    this.shiftCooldown = this.engagedShiftDelay(spec,oldGear);
    this.limiting = false;
    this.cutting = false;
    if (direction === -1) {
      this.rpm = previousRpm;
      this.startRevMatch(target, spec, oldGear - next);
    } else {
      this.revMatchTime = 0;
      this.revMatchPeak = 0;
    }
    this.rpm = target;
    this.onGearShift?.();
    return true;
  }
  update(
    dt: number,
    speed: number,
    spec: VehicleSpec,
    topSpeed: number,
    throttle: number,
    brake: number,
    push: boolean,
    automatic = true,
    lever = 0,
  ) {
    if(!this.running){
      this.shiftCooldown=Math.max(0,this.shiftCooldown-dt);
      this.updateLaunchLever(dt,speed,0,lever);
      return;
    }
    const previousRpm=this.rpm, previousGear=this.gear;
    if(lever<1)this.updateEngaged(dt,speed,spec,topSpeed,throttle,brake,push,automatic);
    else{
      this.shiftCooldown=Math.max(0,this.shiftCooldown-dt);
      this.clutch=0;this.lugging=false;this.stalled=false;this.cancelBlip();
    }
    if(lever>0){
      this.clutch*=1-lever;
      const target=spec.idleRpm+clamp(throttle,0,1)*(spec.redlineRpm-spec.idleRpm);
      const freeRpm=previousRpm+(target-previousRpm)*(1-Math.exp(-(target<previousRpm?ENGINE_TUNING.rpmFallResponse:ENGINE_TUNING.rpmResponse)*dt));
      this.rpm+=(freeRpm-this.rpm)*lever;
      this.ratio=clamp((this.rpm-spec.idleRpm)/(spec.redlineRpm-spec.idleRpm),0,1);
      this.updateLimiter(dt,this.rpm,spec,throttle,brake,push);
    }
    if (this.gear !== previousGear) {
      if (spec.gears > 1) this.onGearShift?.();
      this.shiftFromGear ||= previousGear;
      this.shiftCooldown = this.engagedShiftDelay(spec,previousGear);
    }
    this.updateLaunchLever(dt,speed,throttle,lever);
    this.clutch = Math.min(this.clutch, 1 - this.assistedLever);
    this.updateShiftPulse(dt, speed, spec, throttle, lever, push);
  }
  private updateEngaged(
    dt: number,
    speed: number,
    spec: VehicleSpec,
    topSpeed: number,
    throttle: number,
    brake: number,
    push: boolean,
    automatic = true,
  ) {
    if (push || speed < 0.5 || this.stalled) this.cancelBlip();
    if (this.gear === 0) {
      if (automatic || spec.gears === 1) this.gear = 1;
      else {
        dt = clamp(dt, 0, 0.1);
        this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
        const target =
          spec.idleRpm +
          clamp(throttle, 0, 1) * (spec.redlineRpm - spec.idleRpm);
        this.rpm +=
          (target - this.rpm) * (1 - Math.exp(-(target<this.rpm?ENGINE_TUNING.rpmFallResponse:ENGINE_TUNING.rpmResponse) * dt));
        this.ratio = clamp(
          (this.rpm - spec.idleRpm) / (spec.redlineRpm - spec.idleRpm),
          0,
          1,
        );
        this.clutch = 0;
        this.updateLimiter(dt, this.rpm, spec, throttle, 0, push);
        return;
      }
    }
    const t = ENGINE_TUNING;
    dt = clamp(dt, 0, 0.1);
    if(spec.id==='saveiro'&&this.gear===-1)automatic=false;
    else this.gear = clamp(this.gear, 1, spec.gears);
    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    const speedKmh = Math.max(0, speed) * 3.6,
      gearMax = Math.min(topSpeed * 3.6, this.speedAtRedline(spec) * 3.6);
    let wheelRpm = this.wheelRpmFromSpeed(speed, spec);
    let downshiftSteps = 0;
    if (automatic && this.shiftCooldown === 0) {
      // Long sprockets can put the Cub's third-gear limiter beyond its
      // available power. Shift at the stock road speed in that case.
      const shiftRpm = (spec.redlineRpm - 180) *
        (spec.id === "cub" && this.gear === 3 ? Math.min(1, this.finalRatioScale) : 1);
      if (
        this.gear < spec.gears &&
        (wheelRpm >= shiftRpm || speedKmh >= gearMax)
      ) {
        this.gear++;
        wheelRpm = this.wheelRpmFromSpeed(speed, spec);
      } else if (
        this.gear > 1 &&
        (wheelRpm < spec.idleRpm + 850 ||
          speedKmh < this.minimumKmh(spec, this.gear) * 0.78)
      ) {
        const oldGear = this.gear;
        this.gear--;
        downshiftSteps = oldGear - this.gear;
        wheelRpm = this.wheelRpmFromSpeed(speed, spec);
      }
    }
    const idle = spec.idleRpm,
      redline = spec.redlineRpm,
      gearMin = this.minimumKmh(spec, this.gear);
    if (downshiftSteps)
      this.startRevMatch(clamp(wheelRpm, idle, redline), spec, downshiftSteps);
    // The blip opens the throttle briefly, including clutch engagement and delivered torque.*
    this.revMatchTime = Math.max(0, this.revMatchTime - dt);
    throttle = this.effectiveThrottle(throttle);
    const gearLowSpeed = gearMin > 0 && speedKmh < gearMin * 0.45;
    const nearStall =
      gearLowSpeed && this.gear >= 3 && speedKmh < Math.max(2, gearMin * 0.1);
    const freeRpm =
      idle +
      (redline - idle) * (push ? 0 : 0.025 + clamp(throttle, 0, 1) * 0.58);
    // Slip is confined to launch. Once coupled, the selected ratio sets engine RPM.*
    // The single-speed moped uses a wider centrifugal engagement range for takeoff.*
    const singleSpeed = spec.gears === 1;
    const startRpm = singleSpeed ? spec.clutchEngagementRpm : idle;
    const lockRpm = singleSpeed
      ? startRpm * 3.2
      : spec.clutchEngagementRpm + t.clutchSlipRpm;
    const clutchBlend = smoothstep(
      (wheelRpm - startRpm) / Math.max(lockRpm - startRpm, 1),
    );
    const fullyCoupled = wheelRpm >= lockRpm;
    const target = clamp(
      freeRpm + (wheelRpm - freeRpm) * clutchBlend,
      idle,
      redline,
    );
    const launchClutch =
      smoothstep((freeRpm - spec.clutchEngagementRpm) / t.clutchSlipRpm) * 0.9;
    const clutchSlipFactor = clutchBlend + (1 - clutchBlend) * launchClutch;
    const minimumSlip = gearLowSpeed && this.gear > 1 ? 0.12 : 0;
    this.clutch = push ? 0 : clamp(clutchSlipFactor, minimumSlip, 1);
    this.lugging =
      !push &&
      this.gear > 1 &&
      (speedKmh < gearMin || gearLowSpeed || this.clutch < 0.18);
    this.updateLimiter(dt, wheelRpm, spec, throttle, brake, push);
    const rpmFloor = nearStall && this.gear >= 5 ? spec.stallRpm * 0.72 : idle;
    const shouldStall =
      !push &&
      this.gear >= 5 &&
      speedKmh < 2 &&
      throttle > 0.8 &&
      this.rpm < spec.stallRpm;
    if (shouldStall || this.stalled) {
      this.stalled = true;
      this.clutch = 0;
      this.lugging = true;
      this.rpm = Math.max(0, this.rpm - dt * 2200);
      this.ratio = clamp((this.rpm - idle) / (redline - idle), 0, 1);

      return;
    }
    const rpmTarget = nearStall
      ? Math.min(spec.stallRpm * (this.gear >= 5 ? 0.82 : 1), target)
      : target;
    if (fullyCoupled) this.rpm = clamp(rpmTarget, idle, redline);
    else
      this.rpm += (rpmTarget - this.rpm) * (1 - Math.exp(-dt * (rpmTarget<this.rpm?t.rpmFallResponse:t.rpmResponse)));
    this.rpm = clamp(this.rpm, rpmFloor, redline);
    if (this.revMatchTime > 0)
      this.rpm = clamp(
        Math.max(rpmTarget, this.estimatedRpm(spec, speed)) +
          this.revMatchPeak * this.revMatchEnvelope,
        idle,
        redline,
      );
    else this.revMatchPeak = 0;
    this.ratio = clamp((this.rpm - idle) / (redline - idle), 0, 1);
  }
}
