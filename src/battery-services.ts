import {editMaintenance,purchase,repairMultipliers,type Career} from './career';
import {today} from './finance';
import {historyLimit,maintenanceFor} from './maintenance';
import type {VehicleId} from './vehicles';

export type BatteryService='maintenance_buy'|'battery_charge'|'battery_replace';
export const batteryPrice=(id:VehicleId,workshop:boolean)=>
 Math.round((workshop?220:180)*Math.min(3,repairMultipliers[id].motor)*100)/100;

export function batteryQuote(state:Career,id:VehicleId,kind:BatteryService,workshop=false){
 const count=state.partsStock?.[id]?.battery??0;
 const initial=JSON.stringify(maintenanceFor(id,state.garage[id]));
 const price=kind==='battery_charge'?0:batteryPrice(id,kind==='battery_replace'&&workshop);
 const cost=kind==='battery_replace'&&!workshop?0:price;
 let applied=false;
 function apply(s:Career){
  const before=maintenanceFor(id,s.garage[id]);
  if(applied||!s.owned.includes(id)||JSON.stringify(before)!==initial||(s.partsStock?.[id]?.battery??0)!==count)
   throw Error('Orçamento expirado. Consulte a moto novamente.');
  if(kind==='battery_charge'&&before.batteryCharge>=before.batteryHealth)throw Error('Carga completa.');
  if(kind==='battery_replace'){
   if(before.batteryCharge===100)throw Error('Bateria nova.');
   if(!workshop&&!count)throw Error('Compre uma bateria para esta moto na oficina.');
  }
  purchase(s,cost,()=>{
   if(kind==='maintenance_buy'){
    const parts=(s.partsStock??={})[id]??={};
    parts.battery=count+1;
    return;
   }
   const m=editMaintenance(s,id);
   if(kind==='battery_replace'){
    if(!workshop)s.partsStock![id]!.battery=count-1;
    m.batteryHealth=100;
   }
   m.batteryCharge=m.batteryHealth;
   m.history.push({kind:kind==='battery_replace'?'batteryReplace':'batteryCharge',day:today(s),km:s.garage[id]?.km??0});
   if(m.history.length>historyLimit)m.history.shift();
  });
  applied=true;
 }
 return {operation:{kind,part:'battery',id,workshop},price:cost,apply};
}
