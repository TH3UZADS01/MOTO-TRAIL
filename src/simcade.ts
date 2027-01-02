import type {VehicleSpec} from './vehicles';

export const simcadeTuning={
 steeringResponse:9,          // Steering entry rate, per second, at low speed.
 steeringReturn:11,           // Centering rate after releasing the stick or keys.
 highSpeedReduction:.20,      // Fraction of low-speed response lost at cruising speed.
 speedScale:15,               // m/s at the midpoint of the speed-dependent reduction.
 leanResponse:5.5,            // Natural frequency of the critically damped roll spring, per second.
 lowSpeedLean:.48,
 maxLean:.80,                 // Radians, also the limit accepted by the online room.
 balanceSpeed:3,              // m/s at half strength of the low-speed balance assist.
 selfStabilization:.35,       // Extra spring response near center and at walking pace.
 massResponseFactor:.45,      // Sensitivity to total mass relative to a light commuter.
};

// Per-bike lean envelope in radians, realistic but comfortable: sport bikes
// bank deepest, the low cruiser scrapes first. The global maxLean stays the
// ceiling the online room accepts; no bike exceeds it.
const leanLimits:Record<string,number>={
 gsx750:.80,r15:.75,xj6:.72,yz450f:.74,crf450r:.74,ktm450:.74,sahara:.68,twister:.66,
 xt660r:.61,saveiro:.63,tiger660:.63,tiger800:.63,africaTwin:.64,r1200gs:.62,cg150:.58,pop:.52,biz:.52,cub:.52,
 urban:.50,caloi:.48,harley:.42,
};
export function leanLimit(spec:VehicleSpec){return Math.min(simcadeTuning.maxLean,leanLimits[spec.id]??simcadeTuning.maxLean)}

export class SimcadeHandling {
 rate=0;
 target=0;
 assist=0;
 private inertia=1;
 reset(angle:number){this.rate=0;this.target=angle;this.assist=0}

 steer(dt:number,current:number,input:number,speed:number,spec:VehicleSpec,surfaceResponse:number){
  const c=simcadeTuning;
  this.inertia=1+c.massResponseFactor*((spec.mass??100)+spec.riderMass-175)/175;
  const fast=speed*speed/(speed*speed+c.speedScale*c.speedScale);
  const response=(input===0?c.steeringReturn:c.steeringResponse)*(1-c.highSpeedReduction*fast);
  // Preserve analog amplitude; digital steps ease through the same physical steering state.
  // Power steering responds independently of motorcycle roll inertia.
  const resistance=spec.id==='saveiro'?1:this.inertia*(spec.stability??1);
  return current+(input-current)*(1-Math.exp(-dt*response*surfaceResponse/resistance));
 }

 bank(dt:number,angle:number,lateralAcceleration:number,speed:number,steer:number,spec:VehicleSpec,bodyRelief=0,response=1,tuckedTurn=0){
  const c=simcadeTuning;
  const low=c.balanceSpeed*c.balanceSpeed/(speed*speed+c.balanceSpeed*c.balanceSpeed);
  this.assist=low+(1-low)*(1-Math.abs(steer));
  const equilibrium=-Math.atan(lateralAcceleration/9.81)*(1-low*.45);
  const adjusted=equilibrium+Math.sign(bodyRelief)*Math.min(Math.abs(bodyRelief),Math.abs(equilibrium)*.2);
  // Open the roll envelope as speed builds. Lateral acceleration still sets
  // the direction and load, so a straight or a gentle bend stays upright.
  const fast=Math.max(0,Math.min(1,(Math.abs(speed)-11)/21));
  const blend=fast*fast*(3-2*fast);
  const bikeLimit=leanLimit(spec),lowLimit=Math.min(c.lowSpeedLean+.14,bikeLimit*.88);
  const limit=lowLimit+(bikeLimit-lowLimit)*blend;
  // Countersteering at walking pace: the rider tips the bike into the turn
  // even below 10 km/h, where lateral acceleration alone barely leans it.
  // Peaks around 5-12 km/h, fades out by ~25 km/h and while standing still.
  const pace=Math.abs(speed),rolling=Math.min(1,pace/1.2),fade=Math.max(0,1-pace/7);
  const counterLean=-steer*Math.min(.46,bikeLimit*.68)*rolling*fade*fade*(3-2*fade);
  this.target=limit*Math.tanh((adjusted+counterLean)*(1+.24*blend+.38*tuckedTurn)/limit);
  const frequency=c.leanResponse*response*(1+c.selfStabilization*this.assist)/(this.inertia*Math.sqrt(spec.centerOfMassHeight/.6));
  // Exact critically damped spring step for a fixed target over this tick.
  const error=angle-this.target,impulse=this.rate+frequency*error,decay=Math.exp(-frequency*dt);
  this.rate=(this.rate-frequency*impulse*dt)*decay;
  return this.target+(error+impulse*dt)*decay;
 }
}
