import {impounded} from './finance';
import {items,supplies} from './needs';
import type {ProgressSave} from './save-schema';
import type {VehicleId} from './vehicles';
import type {Job} from './career';
import {capacities,GAS_PRICE} from './fuel';
import {originalPrep} from './adventure-tuning';
import {oilPrices} from './oil-services';

export type CloudAction={kind:string;bike?:VehicleId;field?:string;liters?:number;listing?:string;assist?:string;
 delivery?:Pick<Job,'id'|'vehicle'|'referenceKm'|'load'|'profession'>&{remaining?:Pick<Job,'id'|'load'|'referenceKm'>[]}};
export type PendingOperation={id:string;origin:number;action:CloudAction;document:ProgressSave};

// Match moto_commit's numeric tolerance when comparing browser and SQL balances.
export const sameBalance=(a:number,b:number)=>Math.abs(a-b)<=1e-8;

// PostgreSQL jsonb and the browser do not necessarily enumerate object keys in the same order.
export function stable(value:unknown):string{
 return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}

const serviceActions={
 oilChange:'oil_change',oilTopUp:'oil_topup',leakRepair:'leak_repair',plugClean:'plug_clean',
 plugReplace:'plug_replace',batteryCharge:'battery_charge',batteryReplace:'battery_replace',
} as const;

export function maintenanceSnapshot({data:{career:c}}:ProgressSave){
 return stable([c.partsStock,c.owned.filter(id=>c.garage[id]?.maintenance).sort().map(id=>[id,c.garage[id]?.maintenance])]);
}
export function operationBetween(before:ProgressSave,after:ProgressSave):CloudAction{
 const assist=after.data.batteryAssists?.at(-1);
 if(assist&&!before.data.batteryAssists?.includes(assist))return {kind:'checkpoint',assist};
 const a=before.data.career,b=after.data.career;
 if(a.owned.some(id=>!impounded(a,id)&&impounded(b,id)))return {kind:'repossession'};
 if(stable(a.carrier)!==stable(b.carrier)&&a.owned.length===b.owned.length)return {kind:'carrier'};
 if(stable(a.motocross)!==stable(b.motocross)){
  if(!a.motocross?.entry&&b.motocross?.entry)return {kind:'motocross_enter'};
  if(a.motocross?.entry&&!b.motocross?.entry)return {kind:'motocross_finish'};
  return {kind:'motocross_lap'};
 }
 for(const bike of b.owned){
  if(!a.owned.includes(bike))continue;
  const prior=a.garage[bike]?.maintenance?.history??[],history=b.garage[bike]?.maintenance?.history??[];
  const entry=history.at(-1);
  if(entry&&stable(history)!==stable(prior))return {kind:serviceActions[entry.kind],bike};
  const parts=b.partsStock?.[bike];
  if(parts)for(const field of Object.keys(parts) as (keyof typeof parts)[]){
   if((parts[field]??0)>(a.partsStock?.[bike]?.[field]??0))return {kind:'maintenance_buy',bike,field};
  }
  // Evicting the first of 16 identical entries leaves the log unchanged.
  if(entry&&history.length===16&&history.every(h=>stable(h)===stable(entry))){
   const old=a.garage[bike]?.maintenance,m=b.garage[bike]?.maintenance;
   if(old&&m){
    if(entry.kind==='plugClean'&&m.plugCleanings>old.plugCleanings)return {kind:'plug_clean',bike};
    if(entry.kind==='plugReplace'&&m.plugWear<old.plugWear)return {kind:'plug_replace',bike};
    if(entry.kind==='batteryReplace'&&m.batteryCharge===100&&old.batteryCharge<100)return {kind:'battery_replace',bike};
    if(entry.kind==='batteryCharge'&&m.batteryCharge===m.batteryHealth&&m.batteryCharge>old.batteryCharge)return {kind:'battery_charge',bike};
    if(entry.kind==='oilChange'&&m.oilType!=='2t'&&m.oilKm===0&&m.oilLevel===100){
     const kit=`kit-${m.oilType}` as const;
     const paid=sameBalance(a.money-b.money,oilPrices(bike,m.oilType).workshop)&&stable({...a,money:b.money})===stable(b);
     if(paid||(parts?.[kit]??0)<(a.partsStock?.[bike]?.[kit]??0))return {kind:'oil_change',bike};
    }
   }
  }
 }
 if(stable(a.sunday)!==stable(b.sunday))return {kind:'sunday'};
 if((b.completedFreights??0)!==(a.completedFreights??0))return {kind:'freight'};
 if(b.completedTrips?.length!==a.completedTrips?.length)return {kind:'expedition'};
 if(b.cubUnlocked!==a.cubUnlocked||before.data.caramelos.found.length!==after.data.caramelos.found.length)return {kind:'discovery'};
 if(b.homes?.some(index=>!a.homes?.includes(index)))return {kind:'home'};
 const f=b.finance,oldFinance=a.finance;
 if(f&&a.owned.length===b.owned.length){
  if(stable(oldFinance?.tickets)!==stable(f.tickets)){
   const paid=f.tickets?.find(t=>t.paid&&!oldFinance?.tickets?.find(o=>o.time===t.time)?.paid);
   return paid?{kind:'finePayment',field:String(paid.time)}:{kind:'speeding'};
  }
  if(stable(oldFinance?.driver)!==stable(f.driver))return {kind:'license'};
  if(stable(oldFinance?.parking)!==stable(f.parking))return {kind:'parking'};
  for(const field of ['loans','insurance','leases'] as const){
   const prior=oldFinance?.[field]??{};
   const key=Object.keys({...prior,...f[field]}).find(k=>{
    if(field==='leases'){
     const prev=oldFinance?.leases[k],next=f.leases[k];
     if(typeof prev==='number'||typeof next==='number')return prev!==next;
     return prev?.due!==next?.due||prev?.amount!==next?.amount;
    }
    if(field!=='loans')return oldFinance?.[field][k]!==f[field][k];
    // JSONB can reorder keys even if the installment is unchanged.
    const prev=oldFinance?.loans[k],next=f.loans[k];
    return prev?.auto!==next?.auto||prev?.amount!==next?.amount||prev?.due!==next?.due||prev?.left!==next?.left;
   });
   if(key&&field==='loans'){
    const prev=oldFinance?.loans[key],next=f.loans[key];
    if(prev&&next&&prev.auto!==next.auto)return {kind:'autopay',field:key};
   }
   if(key)return {kind:field,field:key};
  }
  if(f.bank!==(oldFinance?.bank??0))return {kind:'transfer'};
 }
 const spent=a.money-b.money;
 const n=b.needs;
 if(n?.enabled&&sameBalance(spent,Math.min(1000,a.money))){
  const asleep=n.energy===100&&n.food===10&&n.water===10&&(a.needs?.energy??100)<=1;
  const depleted=a.needs?.enabled&&Math.min(a.needs.food,a.needs.water)<=1&&
    Math.min(n.food,n.water)===35&&n.energy>=25;
  if(asleep||depleted)return {kind:'blackout'};
 }
 if(n&&items.some(item=>(item==='water'||item==='meal'||item==='coffee'?n.enabled:
    (n.bag[item]??0)>(a.needs?.bag[item]??0))&&sameBalance(spent,supplies[item].price))&&
    b.owned.every(id=>a.tanks?.[id]===b.tanks?.[id]))return {kind:'supply'};
 const bought=b.owned.find(id=>!a.owned.includes(id));
 if(bought){
  const listing=a.market?.list.find(l=>l.vehicle===bought&&!b.market?.list.some(n=>n.id===l.id));
  return listing?{kind:'used',bike:bought,listing:listing.id}:{kind:'buy',bike:bought};
 }
 const sold=a.owned.find(id=>!b.owned.includes(id));
 if(sold)return {kind:'sell',bike:sold};
 for(const bike of b.owned){
  const old=a.garage[bike],next=b.garage[bike];
  if(!next)continue;
  if((next.box||next.storedBox)&&!old?.box&&!old?.storedBox)return {kind:'box',bike};
  if(next.color!==old?.color||next.finish!==old?.finish||next.rimColor!==old?.rimColor||next.boxColor!==old?.boxColor||next.mirrors!==old?.mirrors
    ||stable(next.kit)!==stable(old?.kit))return {kind:'paint',bike};
  if(next.tyre!==(old?.tyre??'original'))return {kind:'tyre',bike};
  if(next.prep){
   const previous=old?.prep??originalPrep();
   for(const field of ['engine','suspension','brakes','gearing','damper'] as const)
    if(next.prep[field]!==previous[field])return {kind:'part',bike,field};
  }
  for(const field of ['motor','freios','pneus','forkCondition'] as const)
   if((next[field]??100)>(old?.[field]??100))return {kind:'repair',bike,field};
 }
 for(const bike of b.owned){
  const level=a.tanks?.[bike],afterLevel=b.tanks?.[bike];
  if(sameBalance(b.money,a.money) && level!==undefined && level<=.01 && afterLevel!==undefined && afterLevel>level && afterLevel<=.700000001)return {kind:'rescue',bike};
 }
 // The pump charges whole cents. A tiny float remainder after paying is not a second purchase.
 const cost=Math.round((a.money-b.money)*100);
 if(cost>0){
  const selected=after.data.settings?.vehicle??'pop';
  const bike=b.owned.find(id=>(b.tanks?.[id]??0)>(a.tanks?.[id]??Infinity))??selected;
  return {kind:'fuel',bike,liters:Math.min(capacities[bike],cost/(GAS_PRICE*100))};
 }
 return {kind:'checkpoint'};
}
