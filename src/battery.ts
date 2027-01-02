import type {Maintenance} from './maintenance';
import type {VehicleId} from './vehicles';

export type Battery=Pick<Maintenance,'batteryCharge'|'batteryHealth'>;
export function batteryRate(running:boolean,metresPerTick:number,lights:boolean,high:boolean){
 // Match the server's odometer check even when a parked vehicle retains speed.
 const moving=metresPerTick>.1/60;
 return running?(moving?2.5:.5):lights?(high?-3.5:-2):0;
}
export function applyBattery(b:Battery,change:number,km=0){
 const before=b.batteryCharge;
 const deep=before>=10&&before+change<10;
 b.batteryHealth=Math.max(25,b.batteryHealth-km/500-(deep?2:0));
 b.batteryCharge=Math.min(b.batteryHealth,Math.max(0,before+change));
}
export function batteryText({batteryCharge:c,batteryHealth:h}:Battery){
 const level=c<5?'Descarregada':c<15?'Muito baixa':c<35?'Baixa':c<60?'Parcial':'Boa';
 const health=h<40?'No fim da vida':h<60?'Fraca':'Boa';
 return 'Carga · '+level+' / Saúde · '+health+(h<60?' · Substituição recomendada':'');
}
export function usedBattery(key:string,draw?:()=>number):Battery{
 let seed=0x62617474;
 for(const c of key)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 const random=draw??(()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296});
 const group=random();
 const health=group<.6?80+20*random():group<.85?60+30*random():35+25*random();
 const charge=group<.6?70+(health-70)*random():group<.85?20+30*random():health;
 return {batteryCharge:charge,batteryHealth:health};
}
export const hasPedal=(id:VehicleId)=>id==='pop'||id==='urban'||id==='caloi'||id==='cg150';
