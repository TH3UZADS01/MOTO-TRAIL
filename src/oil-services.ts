import {editMaintenance,purchase,repairMultipliers,type Career} from './career';
import {today} from './finance';
import {maintenanceFor,oilTypes,type Maintenance,type OilType,type Parts} from './maintenance';
import {recordOil} from './oil';
import type {VehicleId} from './vehicles';

type Grade=Maintenance['oilType'];
type Operation=
 |{kind:'maintenance_buy';type:Grade;kit:boolean}
 |{kind:'oil_change';type:OilType;workshop:boolean}
 |{kind:'oil_topup';type:Grade;workshop:boolean}
 |{kind:'leak_repair'};
const prices={mineral:45,semissintetico:60,sintetico:85};
const cents=(n:number)=>Math.round(n*100)/100;
export function oilPrices(id:VehicleId,type:Grade){
 const factor=Math.min(3,repairMultipliers[id].motor);
 const base=type==='2t'?0:prices[type];
 return {kit:cents(factor*base),workshop:cents(factor*(base+45)),
  bottle:type==='2t'?15:cents(factor*base*.6),gasket:cents(factor*(105*1.5))};
}
export function stockKey(type:Grade,kit:boolean):keyof Parts{
 if(!kit)return type;
 if(type==='2t')throw Error('O reservatório 2T só pode ser completado.');
 return `kit-${type}`;
}

// One quote per rendered button. Revalidate the bike and stock under the
// existing career lock, including after a timed service or a second click.
export function oilQuote(state:Career,id:VehicleId,op:Operation){
 const initial=maintenanceFor(id,state.garage[id]);
 const type=op.kind==='leak_repair'?initial.oilType:op.type;
 const kit=op.kind==='oil_change'||op.kind==='maintenance_buy'&&op.kit;
 if(id==='caloi'?type!=='2t'||kit||op.kind==='leak_repair':type==='2t'||!oilTypes.includes(type))throw Error('Óleo incompatível.');
 const key=stockKey(type,kit),p=oilPrices(id,type);
 const price=op.kind==='maintenance_buy'?kit?p.kit:p.bottle:op.kind==='leak_repair'?p.gasket:
  !op.workshop?0:kit?p.workshop:p.bottle;
 const count=state.partsStock?.[id]?.[key]??0;
 let applied=false;
 function apply(s:Career){
  // Maintenance drifts while the menu/animation runs (oil km, battery);
  // only ownership and stock invalidate the quote.
  if(applied||!s.owned.includes(id)||
    (s.partsStock?.[id]?.[key]??0)!==count)throw Error('Orçamento expirado. Consulte a moto novamente.');
  if(op.kind==='leak_repair'&&!initial.leak)throw Error('Sem vazamento.');
  if(op.kind==='oil_topup'&&(type!==initial.oilType||initial.oilLevel>=100))throw Error('Confira o nível e o tipo do óleo.');
  const consumes='workshop' in op&&!op.workshop;
  if(consumes&&!count)throw Error('Compre o item na oficina.');
  purchase(s,price,()=>{
   if(op.kind==='maintenance_buy'){
    const stock=(s.partsStock??={})[id]??={};
    stock[key]=count+1;
    return;
   }
   if(consumes)s.partsStock![id]![key]=count-1;
   const m=editMaintenance(s,id);
   if(op.kind==='leak_repair')m.leak=false;
   else{
    m.oilLevel=100;
    if(op.kind==='oil_change'){m.oilType=op.type;m.oilKm=0}
   }
   recordOil(m,op.kind==='oil_change'?'oilChange':op.kind==='oil_topup'?'oilTopUp':'leakRepair',today(s),s.garage[id]?.km??0);
  });
  applied=true;
 }
 return {operation:op,price,apply};
}
