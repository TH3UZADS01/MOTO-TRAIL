import {historyLimit,maintenanceFor,type Maintenance,type OilType,type Service} from './maintenance';
import type {VehicleId} from './vehicles';

export const intervals:Record<Exclude<VehicleId,'caloi'>,number>={
 pop:250,biz:250,cub:250,urban:200,cg150:300,r15:350,twister:400,sahara:400,
 yz450f:200,crf450r:200,ktm450:200,xj6:500,harley:500,gsx750:450,xt660r:400,saveiro:500,tiger660:500,tiger800:500,africaTwin:600,r1200gs:600,
};
export const oilNames={mineral:'Mineral',semissintetico:'Semissintético',sintetico:'Sintético','2t':'Óleo 2T'};
export const serviceNames:Record<Service['kind'],string>={
 oilChange:'Troca de óleo e filtro',oilTopUp:'Nível completado',leakRepair:'Troca de junta',
 plugClean:'Limpeza da vela',plugReplace:'Troca de vela',batteryCharge:'Recarga',batteryReplace:'Troca de bateria',
};
const duration:Record<OilType,number>={mineral:.7,semissintetico:1,sintetico:1.4};
export function oilInterval(id:VehicleId,type:Maintenance['oilType']){
 return id==='caloi'||type==='2t'?Infinity:Math.round(intervals[id]*duration[type]);
}
export function describeOil(id:VehicleId,m=maintenanceFor(id)){
 const age=m.oilKm/oilInterval(id,m.oilType);
 const level=m.oilLevel<15?'Crítico':m.oilLevel<35?'Baixo':m.oilLevel===100?'Cheio':'Normal';
 const color=id==='caloi'?'Reservatório 2T':age>=1?'Preto e grosso':age>=.8?'Escuro':'Dourado';
 const advice=m.oilLevel<35?'Complete o nível.':age>=1?'Troca vencida.':age>=.8?'Troca próxima.':'Em dia.';
 return {color,level,advice,summary:[oilNames[m.oilType],level,advice,
  age>=1&&m.oilLevel<35?'Troca vencida.':'',m.leak?'Vazamento detectado. Troque a junta na oficina.':''].filter(Boolean).join(' · ')};
}
export function recordOil(m:Maintenance,kind:'oilChange'|'oilTopUp'|'leakRepair',day:number,km:number){
 m.history.push(kind==='leakRepair'?{kind,day,km}:{kind,day,km,oilType:m.oilType});
 if(m.history.length>historyLimit)m.history.splice(0,m.history.length-historyLimit);
}

export function oilEffects(id:VehicleId,m:Maintenance){
 const age=m.oilKm/oilInterval(id,m.oilType);
 const rough=Math.max(0,Math.min(1,(age-1.3)/.7));
 const extraWear=.25*Math.max(0,Math.min(1,(age-1.6)/.4));
 const low=id!=='caloi'&&m.oilLevel<35,limp=low&&m.oilLevel<15;
 return {rough,extraWear,low,limp,power:limp?.75:1-.08*rough,empty2T:id==='caloi'&&m.oilLevel===0};
}
export function consumeOil(id:VehicleId,m:Maintenance,km:number,highKm:number,motor:number,random=Math.random){
 if(km<=0)return;
 if(id==='caloi'){
  m.oilLevel=Math.max(0,m.oilLevel-km*.5);
  return;
 }
 m.oilKm+=km;
 const risk=.003*Math.max(0,1-motor/35);
 if(!m.leak&&risk>0&&random()<1-(1-risk)**km)m.leak=true;
 const loss=30*(km+Math.min(km,highKm))/oilInterval(id,m.oilType)*(motor<50?1.5:1);
 m.oilLevel=Math.max(0,m.oilLevel-loss-(m.leak?.15*km:0));
}
export function oilMotorWear(motor:number,wear:number,extra:number){
 const baseline=Math.max(0,motor-wear);
 return Math.max(Math.min(baseline,.01),baseline-wear*extra);
}

// Derive the inspection from the immutable listing ID. No new market fields
// or extra draws from the shared vehicle/price generator.
export function usedOil(id:VehicleId,key:string,draw?:()=>number){
 let seed=2166136261;
 for(const c of key)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 const random=draw??(()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296});
 const m=maintenanceFor(id);
 if(id==='caloi'){m.oilLevel=20+random()*80;return m}
 const type=random(),group=random();
 m.oilType=type<.5?'mineral':type<.85?'semissintetico':'sintetico';
 m.oilKm=oilInterval(id,m.oilType)*(group>=.5&&group<.75?1+random()*.6:random());
 m.leak=group>=.9;
 m.oilLevel=m.leak?30+30*random():group>=.75?20+25*random():100-30*random();
 return m;
}
