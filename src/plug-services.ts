import {editMaintenance,purchase,repairMultipliers,type Career} from './career';
import {today} from './finance';
import {historyLimit,maintenanceFor} from './maintenance';
import type {VehicleId} from './vehicles';

export type PlugOperation='maintenance_buy'|'plug_clean'|'plug_replace';
export function plugPrice(id:VehicleId,workshop:boolean){
 return Math.round((workshop?60:25)*Math.min(3,repairMultipliers[id].motor)*100)/100;
}
export function plugQuote(state:Career,id:VehicleId,kind:PlugOperation,workshop=false){
 const count=state.partsStock?.[id]?.plug??0;
 const initial=JSON.stringify(maintenanceFor(id,state.garage[id]));
 const consumes=kind==='plug_replace'&&!workshop;
 const price=kind==='maintenance_buy'?plugPrice(id,false):kind==='plug_replace'&&workshop?plugPrice(id,true):0;
 let applied=false;
 function apply(s:Career){
  const before=maintenanceFor(id,s.garage[id]);
  if(applied||!s.owned.includes(id)||JSON.stringify(before)!==initial||(s.partsStock?.[id]?.plug??0)!==count)
   throw Error('Orçamento expirado. Consulte a moto novamente.');
  if(consumes&&!count)throw Error('Compre uma vela para esta moto na oficina.');
  if(kind==='plug_clean'&&(workshop||!before.plugWear))throw Error('Limpeza indisponível.');
  if(kind==='plug_replace'&&!before.plugWear&&!before.plugCleanings)throw Error('Vela nova.');
  purchase(s,price,()=>{
   if(kind==='maintenance_buy'){
    const parts=(s.partsStock??={})[id]??={};
    parts.plug=count+1;
    return;
   }
   if(consumes)s.partsStock![id]!.plug=count-1;
   const m=editMaintenance(s,id);
   if(kind==='plug_clean'){
    m.plugWear*=[.4,.6,.8][m.plugCleanings]??.9;
    m.plugCleanings++;
   }else{
    m.plugWear=0;m.plugCleanings=0;
   }
   m.history.push({kind:kind==='plug_clean'?'plugClean':'plugReplace',day:today(s),km:s.garage[id]?.km??0});
   if(m.history.length>historyLimit)m.history.shift();
  });
  applied=true;
 }
 return {operation:{kind,part:'plug',id,workshop},price,apply};
}
