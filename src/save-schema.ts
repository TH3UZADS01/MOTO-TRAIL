import {finishes,validKit,validMirror} from './custom-kit.mjs';
import {readFinance} from './finance';
import {normalizeNeeds} from './needs';
import {historyLimit,maintenanceFor,oilTypes,services,type Parts} from './maintenance';
import {homePrices} from './real-estate';
import type {Career,Equipment,RegionCooldown} from './career';
import type {Market,TripProgress} from './adventures';
import {originalPrep,parts,type Part} from './adventure-tuning';
import {capacities} from './fuel';
import {normalizeSettings,type Settings} from './settings';
import {hasExpeditionJacket} from './expedition-rewards';
import {isVehicleId,vehicles,type VehicleId} from './vehicles';

import {readSunday} from './sunday';
import {readMotocross} from './motocross';
import {receiptId} from './assistance-rules.mjs';
import {readCarrier} from './carrier';
export const SAVE_VERSION=1;
export type SoloPosition={id:VehicleId;bx:number;by?:number;bz:number;bh:number;x:number;y?:number;z:number;side:1|-1;walking:boolean;engineRunning?:boolean};
export type PersistentCareer=Omit<Career,'job'|'cooldowns'>;
export type ProgressData={
 career:PersistentCareer;
 settings?:Partial<Settings>;
 colors:Partial<Record<VehicleId,string>>;
 clothingDirt?:number;
 dirt:Partial<Record<VehicleId,number>>;
 explored:string[];
 caramelos:{found:string[];discovered:string[]};
 soloPosition?:SoloPosition;
 nickname?:string;
 batteryAssists?:string[];
};
export type ProgressSave={
 version:typeof SAVE_VERSION;
 progressId:string;
 updatedAt:string;
 revision:number;
 data:ProgressData;
};

export const object=(value:unknown):Record<string,unknown> =>
 value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const bounded=(value:unknown,min:number,max:number)=>finite(value)?Math.min(max,Math.max(min,value)):undefined;
const list=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
const ids=(value:unknown)=>[...new Set(list(value).filter((id):id is string=>typeof id==='string'&&id.length>0&&id.length<=160))];
export const validColor=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-fA-F]{6}$/.test(value);
const nonnegative=(value:unknown)=>bounded(value,0,Number.MAX_SAFE_INTEGER);
const condition=(value:unknown)=>bounded(value,0,100);

function byVehicle<T>(value:unknown,parse:(value:unknown,id:VehicleId)=>T|undefined){
 const result:Partial<Record<VehicleId,T>>={};
 for(const [id,entry] of Object.entries(object(value))){
  if(!isVehicleId(id))continue;
  const validated=parse(entry,id);
  if(validated!==undefined)result[id]=validated;
 }
 return result;
}

function validateMaintenance(value:unknown,id:VehicleId){
 const saved=object(value);
 if(!Object.keys(saved).length)return;
 const state=maintenanceFor(id);
 if(id!=='caloi'){
  state.leak=saved.leak===true;
  state.oilKm=nonnegative(saved.oilKm)??0;
  const grade=typeof saved.oilType==='string'?saved.oilType.replace('é','e'):'';
  state.oilType=oilTypes.find(type=>type===grade)??state.oilType;
 }
 state.oilLevel=condition(saved.oilLevel)??100;
 state.plugWear=condition(saved.plugWear)??0;
 state.plugCleanings=Math.floor(nonnegative(saved.plugCleanings)??0);
 state.batteryHealth=Math.max(25,condition(saved.batteryHealth)??100);
 state.batteryCharge=Math.min(state.batteryHealth,condition(saved.batteryCharge)??100);
 const history=list(saved.history);
 for(let i=history.length-1;i>=0&&state.history.length<historyLimit;i--){
  const entry=object(history[i]);
  const kind=services.find(service=>service===entry.kind);
  if(!kind||(id==='caloi'&&(kind==='oilChange'||kind==='leakRepair')))continue;
  const {day,km}=entry;
  if(!finite(day)||!Number.isSafeInteger(day)||day<0||!finite(km)||km<0||km>Number.MAX_SAFE_INTEGER)continue;
  if(day>99_000_000)continue;
  const oilType=kind==='oilChange'||kind==='oilTopUp'
   ?id==='caloi'&&entry.oilType==='2t'?'2t':id!=='caloi'?oilTypes.find(t=>t===entry.oilType):undefined
   :undefined;
  state.history.push(oilType?{kind,day,km,oilType}:{kind,day,km});
 }
 state.history.reverse();
 return state;
}

function validateParts(value:unknown,id:VehicleId){
 const saved=object(value),parts:Parts={};
 const oils=id==='caloi'?['2t'] as const:[...oilTypes,...oilTypes.map(t=>`kit-${t}` as const)] as const;
 for(const key of [...oils,'plug','battery'] as const){
  const count=saved[key];
  if(finite(count)&&Number.isSafeInteger(count)&&count>0)parts[key]=count;
 }
 return Object.keys(parts).length?parts:undefined;
}

function validateEquipment(value:unknown,id:VehicleId):Equipment|undefined {
 const saved=object(value);
 if(!Object.keys(saved).length)return;
 const {box,tyre,color,prep}=saved;
 const gear:Equipment={
  box:box===true,tyre:tyre==='pista'||tyre==='trilha'?tyre:'original',
  motor:condition(saved.motor)??100,freios:condition(saved.freios)??100,pneus:condition(saved.pneus)??100,
 };
 if(!gear.box&&saved.storedBox===true)gear.storedBox=true;
 if(validColor(color))gear.color=color;
 if(validColor(saved.rimColor))gear.rimColor=saved.rimColor;
 if(validColor(saved.boxColor))gear.boxColor=saved.boxColor;
 if(validMirror(saved.mirrors))gear.mirrors=saved.mirrors;
 const finish=finishes.find(f=>f===saved.finish);
 if(finish)gear.finish=finish;
 if(validKit(saved.kit,id)&&Object.keys(saved.kit).length)gear.kit={...saved.kit};
 if(finite(saved.km))gear.km=nonnegative(saved.km);
 if(saved.maintenance!==undefined){
  const maintenance=validateMaintenance(saved.maintenance,id);
  if(maintenance)gear.maintenance=maintenance;
 }
 if(finite(saved.forkCondition))gear.forkCondition=condition(saved.forkCondition);
 if(prep&&typeof prep==='object'&&!Array.isArray(prep)){
  const value=object(prep),validated=originalPrep();
  delete validated.engine;
  const known=(part:unknown):part is Part=>typeof part==='string'&&Object.hasOwn(parts,part);
  for(const slot of ['damper','engine','gearing','suspension','brakes'] as const){
   const part=value[slot];
   if(part==='original'||known(part)&&parts[part].slot===slot)Object.assign(validated,{[slot]:part});
  }
  validated.bought=[...new Set(list(value.bought).filter(known))];
  gear.prep=validated;
 }
 return gear;
}

function validateMarket(value:unknown):Market|undefined {
 const saved=object(value);
 if(!finite(saved.until)||saved.until<0||!Array.isArray(saved.list))return;
 const listings:Market['list']=[];
 for(const row of saved.list){
  const {id,vehicle,km,motor,freios,pneus,color,price}=object(row);
  if(typeof id!=='string'||!id||!isVehicleId(vehicle)||vehicle==='cub'||!validColor(color)||
     !finite(km)||km<0||!finite(price)||price<0||
     !finite(motor)||motor<0||motor>100||!finite(freios)||freios<0||freios>100||!finite(pneus)||pneus<0||pneus>100)continue;
  listings.push({id,vehicle,km,motor,freios,pneus,color,price});
 }
 return {until:saved.until,list:listings,...(finite(saved.pricing)?{pricing:saved.pricing}:{})};
}

const tripStages={vila:3,interior:5,travessia:8};
const isTrip=(id:unknown):id is keyof typeof tripStages=>typeof id==='string'&&Object.hasOwn(tripStages,id);
function validateTrip(value:unknown):TripProgress|undefined {
 const {id,next,paused,expanded}=object(value);
 if(!isTrip(id)||!finite(next)||!Number.isInteger(next)||next<0||next>=tripStages[id])return;
 return {id,next,paused:paused===true,...(typeof expanded==='boolean'?{expanded}:{})};
}

export function validateCareer(value:unknown):PersistentCareer {
 const saved=object(value),purchased=new Set(list(saved.owned));
 const owned=vehicles.filter(vehicle=>purchased.has(vehicle.id)).map(vehicle=>vehicle.id);
 const garage=byVehicle(saved.garage,validateEquipment);
 if(!owned.length)owned.push('pop');
 if(!Object.keys(saved).length)garage.pop={box:false,tyre:'original',motor:100,freios:100,pneus:100,km:0};
 const career:PersistentCareer={
  money:nonnegative(saved.money)??0,owned,garage,
  pet:saved.pet!==false,cubUnlocked:saved.cubUnlocked===true||owned.includes('cub'),
 };
 const sunday=readSunday(saved.sunday);
 if(sunday)career.sunday=sunday;
 const motocross=readMotocross(saved.motocross);
 if(motocross)career.motocross=motocross;
 if(saved.needs!==undefined)career.needs=normalizeNeeds(saved.needs);
 if(saved.partsStock!==undefined){
  const stock=byVehicle(saved.partsStock,validateParts);
  if(Object.keys(stock).length)career.partsStock=stock;
 }
 if(Array.isArray(saved.homes))career.homes=homePrices.map((_,i)=>i).filter(i=>i>0&&list(saved.homes).includes(i));
 if(typeof saved.sleepHours==='number'&&[0,6,12,18].includes(saved.sleepHours))career.sleepHours=saved.sleepHours;
 const finance=readFinance(saved.finance,career);
 if(finance)career.finance=finance;
 const carrier=readCarrier(saved.carrier,career);
 if(carrier)career.carrier=carrier;
 if(saved.tanks!==undefined)career.tanks=byVehicle(saved.tanks,(litres,id)=>bounded(litres,0,capacities[id]));
 if(typeof saved.completedFreights==='number' && Number.isSafeInteger(saved.completedFreights) && saved.completedFreights>=0)
  career.completedFreights=saved.completedFreights;
 if(Array.isArray(saved.completedTrips))career.completedTrips=ids(saved.completedTrips).filter(isTrip);
 const expedition=validateTrip(saved.expedition),market=validateMarket(saved.market);
 if(expedition)career.expedition=expedition;
 if(market)career.market=market;
 return career;
}

export function validateCooldowns(value:unknown):RegionCooldown[]{
 return list(value).flatMap(entry=>{
  const {x,z,until}=object(entry);
  return finite(x)&&finite(z)&&finite(until)&&until>Date.now()?[{x,z,until}]:[];
 });
}

const coordinate=(value:unknown):value is number=>finite(value)&&Math.abs(value)<40000-30;
export function validateSoloPosition(value:unknown):SoloPosition|undefined {
 const {id,bx,by,bz,bh,x,y,z,side,walking,engineRunning}=object(value);
 if(!isVehicleId(id)||!coordinate(bx)||!coordinate(bz)||!finite(bh)||!coordinate(x)||!coordinate(z))return;
 return {id,bx,bz,bh,x,z,side:side===-1?-1:1,walking:walking===true,
  ...(finite(by)?{by}:{}),...(finite(y)?{y}:{}),...(typeof engineRunning==='boolean'?{engineRunning}:{})};
}

// Keep legacy place names intact. A discovery supersedes an anonymous marker.
export function mergeExplored(previous:string[],incoming:string[]){
 const records=new Set([...previous,...incoming]);
 return [...records].filter(id=>!id.startsWith('@seen:')||!records.has(id.slice(6)));
}

export function validateProgress(value:unknown):ProgressData {
 const saved=object(value),caramelos=object(saved.caramelos),career=validateCareer(saved.career);
 const found=ids(Array.isArray(saved.caramelos)?saved.caramelos:caramelos.found);
 const data:ProgressData={
  career,colors:byVehicle(saved.colors,value=>validColor(value)?value:undefined),
  dirt:byVehicle(saved.dirt,value=>bounded(value,0,1)),explored:mergeExplored([],ids(saved.explored)),
  caramelos:{found,discovered:[...new Set([...ids(caramelos.discovered),...found])]},
 };
 const assists=[...new Set(list(saved.batteryAssists).filter(receiptId))].slice(-32);
 if(assists.length)data.batteryAssists=assists;
 const clothingDirt=bounded(saved.clothingDirt,0,1);
 if(clothingDirt!==undefined)data.clothingDirt=clothingDirt;
 if(saved.settings&&typeof saved.settings==='object'&&!Array.isArray(saved.settings)){
  const savedSettings=object(saved.settings) as Partial<Settings>;
  const settings:Partial<Settings>=normalizeSettings(savedSettings,'medio');
  if(settings.parts?.top==='couro'&&!hasExpeditionJacket(career))settings.parts.top='original';
  if(savedSettings.quality!==settings.quality)delete settings.quality;
  if(!career.owned.includes(settings.vehicle!))settings.vehicle=career.owned[0];
  data.settings=settings;
 }
 const solo=validateSoloPosition(saved.soloPosition);
 if(solo)data.soloPosition=solo;
 if(typeof saved.nickname==='string')data.nickname=saved.nickname.slice(0,20);
 return data;
}
