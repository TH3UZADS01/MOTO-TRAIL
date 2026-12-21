import {hasPedal} from './battery';
import {bumpSpeed} from './starter';
import {cash,type Career} from './career';
import {insured} from './finance';
import {blocked,type Obstacle} from './obstacle';
import type {Point} from './parking.mjs';
import {ground,nearestRoute,stations} from './terrain';
import type {VehicleId} from './vehicles';

export type Destination='pump'|'shop';
export function quoteTow(origin:Point,covered:boolean){
 const distance=(s:Point)=>Math.hypot(s.x-origin.x,s.z-origin.z);
 const station=stations.reduce((a,b)=>distance(a)<=distance(b)?a:b);
 const km=distance(station)/1000;
 const price=Math.ceil((80+6*km)*(covered?.5:1));
 return {station,km,price,covered};
}

export type RescueState={speed:number;ignition:string;failedBump:boolean;fuel:number};
export function towOffer(state:Career,id:VehicleId,origin:Point,rescue?:RescueState){
 const quote=quoteTow(origin,insured(state,id));
 const gear=state.garage[id];
 const emergency=!!rescue&&!!gear&&!towBlock(state,id)&&state.money<quote.price&&
  Math.abs(rescue.speed)<.12&&(rescue.ignition==='off'||rescue.ignition==='stalled')&&
  (gear.maintenance?.batteryCharge??100)<5&&!hasPedal(id)&&
  (!Number.isFinite(bumpSpeed(id))||rescue.failedBump||gear.motor<=0||rescue.fuel<=0);
 return {...quote,emergency,price:emergency?0:quote.price};
}

// The same local axes as the station forecourts built in world.ts.
export function towArrival(station:Point,destination:Destination,hits:readonly Obstacle[]){
 const road=nearestRoute(station.x,station.z);
 const angle=Math.atan2(station.x-road.x,station.z-road.z);
 const c=Math.cos(angle),s=Math.sin(angle);
 const bays=destination==='pump'
  ? [[1.65,0],[-1.65,0],[6.35,0],[-6.35,0]]
  : [[13,2],[13,-1],[13,5],[11,2]];
 for(const [dx,dz] of bays){
  const x=station.x+c*dx+s*dz,z=station.z-s*dx+c*dz;
  if(!hits.some(o=>blocked(o,x,z,1.35)))return {x,z,y:ground(x,z),heading:angle+Math.PI};
 }
 throw Error('Área ocupada. Tente o outro destino ou aguarde a liberação.');
}

export function towBlock(state:Career,id:VehicleId){
 if(!state.owned.includes(id))return 'Selecione uma moto sua.';
 if(state.job||state.expedition&&!state.expedition.paused)return 'Encerre o trabalho ou pause a expedição antes de chamar o guincho.';
}

export function openTow(dialog:HTMLDialogElement,state:Career,id:VehicleId,origin:Point,
 unavailable:string|undefined,confirm:(where:Destination,quote:ReturnType<typeof towOffer>)=>void,rescue?:RescueState){
 const quote=towOffer(state,id,origin,rescue);
 const {price,station,km,covered}=quote;
 dialog.replaceChildren();
 function line(tag:string,text:string){
  const node=document.createElement(tag);node.textContent=text;dialog.append(node);
 }
 function button(text:string,action:()=>void){
  const b=document.createElement('button');b.textContent=text;b.onclick=action;dialog.append(b);return b;
 }
 line('h2','Guincho');
 const reason=unavailable??towBlock(state,id);
 if(reason)line('p',reason);
 else{
  line('h3',station.name+' · '+km.toLocaleString('pt-BR',{maximumFractionDigits:2})+' km em linha reta');
  if(quote.emergency)line('p','Resgate emergencial gratuito até a oficina mais próxima. Recarga gratuita em 60 segundos.');
  else line('p','Transporte de você e da moto · '+cash(price)+(covered?' · desconto de 50% do seguro incluído':''));
  line('p','Carteira · '+cash(state.money));
  if(state.money<price)line('p','Saldo insuficiente para o guincho.');
  else{
   line('p','Abastecimento e conserto são pagos à parte.');
   const status=document.createElement('output');
   const choices=document.createElement('div');
   for(const where of ['pump','shop'] as const){
    if(quote.emergency&&where!=='shop')continue;
    const label=where==='pump'?'Bomba de combustível':'Oficina';
    button(label,()=>{
     status.textContent='';
     const accept=button('Confirmar · '+label+' · '+cash(price),()=>{
      try{confirm(where,quote)}
      catch(error){status.textContent=(error as Error).message}
     });
     choices.replaceChildren(accept);accept.focus();
    });
   }
   dialog.append(choices,status);
  }
 }
 button('Voltar',()=>dialog.close());
 dialog.showModal();
}
