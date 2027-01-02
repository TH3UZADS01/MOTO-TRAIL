import {BODY_TUNING,clamp} from './body-control';
import type {VehicleId,VehicleSpec} from './vehicles';

// Hip rise in metres, tucked corner lean in radians, loose-ground steering assist as a fraction.
export const ergonomics = {
  gsx750:{rise:.14,lean:.7,assist:.8},twister:{rise:.17,lean:.16,assist:.045},xt660r:{rise:.20,lean:.14,assist:.08},saveiro:{rise:.20,lean:.14,assist:.08},tiger660:{rise:.20,lean:.14,assist:.08},tiger800:{rise:.20,lean:.14,assist:.08},africaTwin:{rise:.20,lean:.14,assist:.08},r1200gs:{rise:.20,lean:.13,assist:.075},
  pop:   {rise: .145, lean: .10,  assist: .035},
  cub:   {rise: .135, lean: .09,  assist: .030},
  cg150: {rise: .170, lean: .16,  assist: .045},
  biz:{rise:.14,lean:.10,assist:.035},
  r15:{rise:.15,lean:.48,assist:.32},
  xj6:{rise:.165,lean:.22,assist:.05},
  harley:{rise:.135,lean:.08,assist:.035},
  yz450f:{rise:.20,lean:.14,assist:.08},crf450r:{rise:.20,lean:.14,assist:.08},ktm450:{rise: .200, lean: .14, assist: .080},
  sahara:{rise: .200, lean: .14,  assist: .080},
  urban: {rise: .135, lean: .10,  assist: .030},
  caloi: {rise: .130, lean: .085, assist: .025}
} satisfies Record<VehicleId, {rise: number; lean: number; assist: number}>;

// 50% do contrapeso máximo lento; chega a 35% em alta velocidade.
export const CORNER_POSTURE={slowLean:.39,seatedRatio:.5,highSpeedReduction:.30,sportMax:.28};
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t)};
function slowCounterweight(steer:number,bank:number,direction:number){
 return direction*Math.max(Math.abs(steer)*CORNER_POSTURE.slowLean,Math.max(0,-bank*direction)+.08*Math.abs(steer));
}
// In a foot pivot the bike turns at zero road speed. Use the target bank
// so the rider and chassis can roll in opposite directions at the same rate.
export function pivotCounterweight(steer:number){
 return slowCounterweight(steer,-BODY_TUNING.burnoutLean*steer,Math.sign(steer));
}
export function tankTuckWeight(tuck:number){
 return smooth((tuck-.65)/.30);
}
export function cornerWeight(speed:number,bank:number,tuck:number){
 return tankTuckWeight(tuck)*smooth((Math.abs(speed)-10)/12)*smooth((Math.abs(bank)-.22)/.46);
}
export function seatedCornerLean(speed:number,steer:number,bank:number,tuck=0,stand=0,sportLean=.16,loose=false){
 const v=Math.abs(speed),moving=smooth((v-.35)/1.05),road=smooth((v-25/3.6)/(25/3.6));
 const direction=Math.abs(steer)>.001?Math.sign(steer):-Math.sign(bank);
 const load=clamp(Math.abs(steer)*.65+Math.abs(bank)/.48*.35,0,1);
 const slow=slowCounterweight(steer,bank,direction);
 const normal=direction*CORNER_POSTURE.slowLean*CORNER_POSTURE.seatedRatio*load*(1-CORNER_POSTURE.highSpeedReduction*smooth((v-20)/25));
 const sport=-direction*Math.min(CORNER_POSTURE.sportMax,sportLean)*load;
 const seated=slow+(normal-slow)*road;
 const tucked=tankTuckWeight(tuck)*(1-clamp(stand,0,1));
 const base=seated+(sport-seated)*tucked;
 // Follow the actual bank through a change of direction, not the next steering input.
 const weight=loose?0:cornerWeight(speed,bank,tuck)*(1-stand);
 const inward=Math.sign(bank)*CORNER_POSTURE.sportMax;
 return (base+(inward-base)*weight)*(1-.5*stand)*moving;
}
// Deslocamento lateral do tronco e quadril em metros, ponderado pela massa do piloto.
// Diminui o ângulo necessário da moto, sem alterar raio, direção ou atrito dos pneus.
export function sportBankRelief(spec:VehicleSpec,sideLean:number,tuck:number,stand:number,speed:number,lateral:number,cargo=0){
 const inward=Math.max(0,-sideLean*Math.sign(lateral));
 const offset=inward*.57*.65*spec.riderMass/((spec.mass??100)+spec.riderMass+cargo);
 return Math.sign(lateral)*Math.atan(offset/spec.centerOfMassHeight)*clamp(tuck,0,1)*(1-stand)*smooth((Math.abs(speed)-5)/10);
}

export type RiderPose = {
  stand: number;
  rise: number;
  sideLean: number;
  brace: number;
  absorption: number;
};

export class RiderPosture implements RiderPose {
  standing = false;
  stand = 0;
  rise = 0;
  sideLean = 0;
  brace = 0;
  absorption = 0;
  lateralAcceleration = 0;
  private previousFront = 0;
  private previousRear = 0;

  toggleStanding(speed:number) {
    this.standing = !this.standing && Math.abs(speed)>.35;
    return this.standing;
  }

  reset() {
    this.standing = false;
    this.stand = 0;
    this.rise = 0;
    this.sideLean = 0;
    this.brace = 0;
    this.absorption = 0;
    this.lateralAcceleration = 0;
    this.previousFront = this.previousRear = 0;
  }

  stepAbsorption(dt:number,speed:number,front:number,rear:number,frontContact=true,rearContact=true) {
    // A rear compression can coincide with the fork extending. Measure
    // each stroke before combining them, favouring the load under the seat.
    const frontRate = frontContact ? (front-this.previousFront)/Math.max(.001,dt) : 0;
    const rearRate = rearContact ? (rear-this.previousRear)/Math.max(.001,dt) : 0;
    this.previousFront = front;
    this.previousRear = rear;
    const impulse = Math.max(0,.7*frontRate,rearRate,-.22*frontRate,-.3*rearRate);
    const moving = smooth((Math.abs(speed)-.4)/1.6);
    const target = moving*clamp(impulse,0,1)*(.026+.044*this.stand);
    const response = target>this.absorption ? 27 : 12;
    this.absorption += (target-this.absorption)*(1-Math.exp(-response*dt));
  }

  step(dt: number, id: VehicleId, speed: number, bank: number, lateral: number,
       longitudinal: number, loose: boolean, slip: number, front: number, rear: number, tuck=0, steer=Math.sign(lateral),frontContact=true,rearContact=true) {
    const profile = ergonomics[id];
    const blend = 1 - Math.exp(-6 * dt);
    // Sit down as the support boot comes off the peg. A stop cancels
    // the request, so pulling away again always starts seated.
    if(Math.abs(speed)<=.12)this.standing=false;
    this.stand += (Number(this.standing) - this.stand) * (1 - Math.exp(-4.5 * dt));
    this.stand=Math.min(this.stand,smooth((Math.abs(speed)-.12)/1.25));
    this.lateralAcceleration = lateral;

    this.stepAbsorption(dt,speed,front,rear,frontContact,rearContact);
    this.rise = (profile.rise-this.absorption)*this.stand;

    const seated=seatedCornerLean(speed,steer,bank,tuck,0,profile.lean,loose);
    const standing=clamp(-bank*(loose?.83:.3)+slip*.04,-.3,.3)*clamp((Math.abs(speed)-.35)/3,0,1);
    const targetLean=seated*(1-this.stand)+standing*this.stand;
    this.sideLean += (targetLean - this.sideLean) * blend;
    this.brace += (clamp(longitudinal / 7, -1, 1) - this.brace) * blend;
  }
}
