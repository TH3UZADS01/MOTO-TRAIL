import type {ProgressSave} from './save-schema';
import type {VehicleId} from './vehicles';
import {prices,type Job} from './career';
import {capacities} from './fuel';
import {originalPrep} from './adventure-tuning';

export type CloudAction={kind:string;bike?:VehicleId;field?:string;liters?:number;listing?:string;
 delivery?:Pick<Job,'id'|'vehicle'|'referenceKm'|'load'>};
export type PendingOperation={id:string;origin:number;action:CloudAction;document:ProgressSave};

export function operationBetween(before:ProgressSave,after:ProgressSave):CloudAction{
 const a=before.data.career,b=after.data.career;
 if((b.completedFreights??0)!==(a.completedFreights??0))return {kind:'freight'};
 if(b.completedTrips?.length!==a.completedTrips?.length)return {kind:'expedition'};
 if(b.cubUnlocked!==a.cubUnlocked||before.data.caramelos.found.length!==after.data.caramelos.found.length)return {kind:'discovery'};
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
  if(next.box&&!old?.box)return {kind:'box',bike};
  if(next.color!==old?.color)return {kind:'paint',bike};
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
  if(b.money===a.money && level!==undefined && level<=.01 && afterLevel!==undefined && afterLevel>level && afterLevel<=.700000001)return {kind:'rescue',bike};
 }
 if(b.money<a.money){
  const selected=after.data.settings?.vehicle??'pop';
  if(Math.abs(a.money-b.money-prices.paint)<1e-8 && b.garage[selected]?.color &&
     JSON.stringify(a.tanks)===JSON.stringify(b.tanks))return {kind:'paint',bike:selected};
  const cost=Math.round((a.money-b.money)*100);
  const bike=b.owned.find(id=>(b.tanks?.[id]??0)>(a.tanks?.[id]??Infinity))??after.data.settings?.vehicle??'pop';
  return {kind:'fuel',bike,liters:Math.min(capacities[bike],cost/700)};
 }
 return {kind:'checkpoint'};
}
