import type {Ride} from './riding';
import {terrainTyre,type ContactSurface} from './traction';

export type WearDelta={fork:number;motor:number;pneus:number;freios:number;km:number;highKm?:number;idleSeconds?:number;shortCycles?:number;battery?:import("./battery").Battery};
export function accumulateWear(w:WearDelta,r:Ride,metres:number,soil:ContactSurface,throttle:number,dt:number){

 const paved=soil==='asfalto'||soil==='paralelepipedo',km=metres/1000;
 const highRpm=Math.max(0,(r.engine.rpm/r.spec.redlineRpm-.78)/.22);
 const compression=Math.max(0,r.suspension.front.compression,r.suspension.rear.compression);
 const shock=Math.max(0,compression/.055-.4);
 const brake=Math.min(1,r.brakeInput);
 const tread=terrainTyre(r.spec.id,r.equipment.tyre);
 const mismatch=tread==='pista'&&!paved||tread==='trilha'&&paved;
 const abrasion=soil==='cascalho'?1.6:soil==='areia'||soil==='lama'?1.35:1;
 if(!r.fallen&&r.engine.running&&throttle>0)w.motor+=.003*dt*highRpm**2*throttle;
 if(metres<=0){
  if(r.engine.running&&!r.fallen&&r.engine.rpm<=r.spec.idleRpm*1.25)
   w.idleSeconds=(w.idleSeconds??0)+dt;
  return;
 }
 w.km+=km;
 if(highRpm>0&&r.engine.running)w.highKm=(w.highKm??0)+km;
 if(!r.pushing&&r.engine.running)w.motor+=metres/2500*.30*(1+5*highRpm**2+2*Number(r.engine.lugging)*throttle+throttle*r.cargoLoad/20);
 w.fork+=abrasion*metres/3500*.30*(1+2*r.groundStrike+shock**2*(paved?2:4));
 w.freios+=metres/1100*.35*brake**2*(1+Math.min(2,r.speed/18));
 w.pneus+=abrasion*metres/1500*.30*(mismatch?1.5:1)*(1+Number(!paved)*.3+4*Number(r.drift.active)+brake**2+Math.min(2,Math.abs(r.rearContact.slipRatio)));
}
