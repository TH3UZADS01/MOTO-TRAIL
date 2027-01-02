import {lent,needsSettlement,resumeTrips,settle,type Carrier} from './carrier';
import {license} from './license';
import {oilInterval} from './oil';
import {maintenanceFor} from './maintenance';
import {repairCost,today,overdueBikes,nextAutopay,payLoan,depositRent,leaseDue} from './finance';
import {freightDistance} from './navigation';
import {adventure,prices,retailPrice,type Prep} from './adventure-tuning';
import {freightEconomy,resaleEconomy} from './economy-tuning';
import type {TripProgress,Market} from './adventures';
import {canBuyExpeditionBike,harleyUnlockHint} from './expedition-rewards';
import {vehicles,economySpeed,type VehicleId} from './vehicles';
import {CONSUMPTION_MULTIPLIER,GAS_PRICE,kmPerLiter} from './fuel';
import {consumeFreightNotice,localProgress,profileKey,progressKey,readFreightCooldowns,rememberActiveFreight,saveFreightCooldowns} from './save-store';

export type Tyre='original'|'pista'|'trilha';
export type Condition='motor'|'freios'|'pneus';
export type Equipment=import('./bike-style').BikeStyle & {maintenance?:import('./maintenance').Maintenance;forkCondition?:number;km?:number;prep?:Prep;box:boolean;storedBox?:true;tyre:Tyre;color?:string}&Record<Condition,number>;
export const factory=():Equipment=>({box:false,tyre:'original',motor:100,freios:100,pneus:100});
export type Site={x:number;z:number;name:string};
export type Job={queued?:Job[];profession?:'taxi'|'food'|'mail'|'mechanic'|'guide';stops?:Site[];stage?:number;fault?:number;id:string;name:string;from:Site;to:Site;returning:boolean;pickup:boolean;referenceKm?:number;kg?:number;load:number;pay:number;vehicle:VehicleId;difficultyBonus?:number;falls?:number;conditionAtStart?:Partial<Record<Condition,number>>;deadline?:number;session?:string};
export type RegionCooldown={x:number;z:number;until:number};
export type Career={carrier?:Carrier;motocross?:import('./motocross').MotocrossProgress;partsStock?:import('./maintenance').PartsStock;sunday?:import('./sunday').Sunday;finance?:import('./finance').Finance;needs?:import("./needs").Needs;homes?:number[];sleepHours?:number;completedFreights?:number;market?:Market;expedition?:TripProgress;completedTrips?:string[];tanks?:Partial<Record<VehicleId,number>>;cubUnlocked?:boolean;money:number;owned:VehicleId[];garage:Partial<Record<VehicleId,Equipment>>;pet:boolean;job:Job|null;cooldowns:RegionCooldown[]};
export const payment=(base:number)=>base*1365/100;
export const baseBikePrices:Record<Exclude<VehicleId,'cub'>,number>={gsx750:42000,twister:18000,xt660r:32000/1.18,saveiro:30000/1.18,tiger660:62990/1.18,tiger800:49000/1.18,africaTwin:63000,r1200gs:65000,pop:0,caloi:100*21,urban:350*21,cg150:650*21,biz:10500/1.18,r15:19500/1.18,xj6:38000/1.18,harley:42000/1.18,yz450f:30000/1.18,crf450r:30000/1.18,ktm450:30000/1.18,sahara:1250*21};
export const cubBikePrice=12000;
export const bikePrices={...Object.fromEntries(Object.entries(baseBikePrices).map(([id,base])=>[id,retailPrice(base)])),cub:cubBikePrice} as Record<VehicleId,number>;
export function buyVehicle(state:Career,id:VehicleId,color?:string){
 if(id==='cub'&&!state.cubUnlocked)throw Error('Descubra todos os locais do mapa para desbloquear a Honda Cub');
 if(!canBuyExpeditionBike(state,id))throw Error(harleyUnlockHint);
 if(state.owned.includes(id))throw Error('Esta moto já está na garagem');
 purchase(state,bikePrices[id],()=>{state.owned.push(id);state.garage[id]={...factory(),km:0,...(color?{color}:{})}});
}
export function canUseOwnedVehicle(state:Career,id:VehicleId){
 return state.owned.includes(id);
}
export function awardCub(state:Career){
 if(state.cubUnlocked||state.owned.includes('cub')){state.cubUnlocked=true;return false}
 state.cubUnlocked=true;state.owned.push('cub');state.garage.cub={...factory(),km:0};return true;
}
export {prices} from './adventure-tuning';
export type RepairComponent=Condition|'forkCondition';
// Valores finais de serviço completo (0 a 100%), sem ligação com os upgrades.
export const repairBase:Record<RepairComponent,number>={motor:900,freios:450,pneus:480,forkCondition:650};
export const repairMultipliers:Record<VehicleId,Record<RepairComponent,number>>={
 caloi:{motor:.45,freios:.8,pneus:.75,forkCondition:.6},
 pop:{motor:1,freios:1,pneus:1,forkCondition:1},
 cub:{motor:1.05,freios:1.05,pneus:1,forkCondition:1.1},
 urban:{motor:1.15,freios:1.1,pneus:1.1,forkCondition:1.15},
 cg150:{motor:1.25,freios:1.15,pneus:1.15,forkCondition:1.2},
 twister:{motor:2.1,freios:1.7,pneus:1.65,forkCondition:1.8},
 biz:{motor:1,freios:1,pneus:1,forkCondition:1},
 r15:{motor:1.8,freios:1.5,pneus:1.5,forkCondition:1.6},
 xj6:{motor:5,freios:3,pneus:3,forkCondition:4},
 harley:{motor:5,freios:3,pneus:3,forkCondition:4},
 yz450f:{motor:3,freios:2,pneus:2,forkCondition:2.5},crf450r:{motor:3,freios:2,pneus:2,forkCondition:2.5},ktm450:{motor:3,freios:2,pneus:2,forkCondition:2.5},
 sahara:{motor:2.2,freios:1.65,pneus:1.7,forkCondition:2.1},
 gsx750:{motor:5.5,freios:3.2,pneus:3.1,forkCondition:3.8},
 xt660r:{motor:4,freios:2,pneus:2,forkCondition:3},saveiro:{motor:5,freios:3,pneus:3,forkCondition:4},tiger660:{motor:5,freios:3,pneus:3,forkCondition:4},tiger800:{motor:5,freios:3,pneus:3,forkCondition:4},africaTwin:{motor:7,freios:4.5,pneus:3.6,forkCondition:5.5},
 r1200gs:{motor:7.5,freios:4.5,pneus:3.6,forkCondition:5.5},
};
const resaleComponents=['motor','freios','pneus','forkCondition'] as const;
export type ResaleAssessment={vehicle:VehicleId;km?:number;newPrice:number;mileageDepreciation:number;condition:number;conservationFactor:number;totalDepreciation:number;value:number};
export function mileageDepreciation(km:number){
 const points=resaleEconomy.mileageDepreciation,odometer=Math.max(0,km);
 if(odometer>=points[points.length-1].km)return points[points.length-1].depreciation;
 for(let i=1;i<points.length;i++){
  const upper=points[i],lower=points[i-1];
  if(odometer<=upper.km){
   const amount=(odometer-lower.km)/(upper.km-lower.km);
   return lower.depreciation+(upper.depreciation-lower.depreciation)*amount;
  }
 }
 return points[0].depreciation;
}
export function bookBonus(m?:ReturnType<typeof maintenanceFor>,id:VehicleId='pop'){
 if(!m)return 0;
 const current=!m.leak&&m.oilLevel>=35&&m.oilKm<oilInterval(id,m.oilType)&&m.plugWear<70&&m.batteryHealth>=60;
 const categories=new Set<string>();
 for(const {kind} of m.history){
  if(kind==='oilChange'||kind==='leakRepair'||(id==='caloi'&&kind==='oilTopUp'))categories.add('oil');
  if(kind==='plugReplace'||kind==='batteryReplace')categories.add(kind);
 }
 return (current?2:0)+categories.size;
}
export function resaleAssessment(state:Career,id:VehicleId):ResaleAssessment{
 return appraise(id,state.garage[id]??factory());
}
export function appraise(id:VehicleId,gear:Equipment):ResaleAssessment{
 const knownKm=typeof gear.km==='number'&&Number.isFinite(gear.km);
 const km=knownKm?Math.max(0,gear.km!):undefined;
 let weightTotal=0,conditionTotal=0;
 for(const part of resaleComponents){
  const weight=repairBase[part]*repairMultipliers[id][part];
  const condition=Math.max(0,Math.min(100,gear[part]??100));
  weightTotal+=weight;conditionTotal+=condition*weight;
 }
 const condition=weightTotal?conditionTotal/weightTotal:100;
 const mileageLoss=mileageDepreciation(km??0),mileageFactor=1-mileageLoss;
 const conservationFactor=resaleEconomy.conservationFloor+(1-resaleEconomy.conservationFloor)*condition/100;
 const newPrice=bikePrices[id],base=Math.round(newPrice*mileageFactor*conservationFactor);
 const value=Math.min(newPrice,Math.round(base*(100+bookBonus(gear.maintenance,id))/100));
 return {vehicle:id,km,newPrice,mileageDepreciation:mileageLoss,condition,conservationFactor,totalDepreciation:newPrice>0?1-value/newPrice:0,value};
}
export function sellVehicle(state:Career,id:VehicleId,current:VehicleId,quotedValue?:number){
 if(lent(state,id))throw Error('Moto emprestada à transportadora.');
 if(!state.owned.includes(id))throw Error('Esta motocicleta não está na garagem');
 if(state.owned.length<=1)throw Error('Você precisa manter pelo menos uma motocicleta na garagem.');
 if(id===current)throw Error('Troque de motocicleta antes de vender este veículo.');
 if(state.job?.vehicle===id)throw Error('Conclua o trabalho antes de vender este veículo.');
 if(state.finance?.loans[id])throw Error('Quite o financiamento antes de vender');
 const assessment=resaleAssessment(state,id);
 if(quotedValue!==undefined&&quotedValue!==assessment.value)throw Error('A avaliação mudou. Reabra a aba de vendas.');
 state.owned=state.owned.filter(vehicle=>vehicle!==id);
 delete state.garage[id];
 if(state.finance)delete state.finance.insurance[id];
 state.money+=assessment.value;
 return assessment;
}
export function repairPrice(condition:number,id:VehicleId='pop',component:RepairComponent='motor',target=100){
 if(!Number.isFinite(condition)||!Number.isFinite(target))throw Error('Condição inválida');
 const proportion=Math.max(0,Math.min(100,target)-Math.max(0,Math.min(100,condition)))/100;
 const fullCostCents=Math.round(repairBase[component]*repairMultipliers[id][component]*100);
 return Math.round(fullCostCents*proportion)/100;
}
export function repairComponent(state:Career,id:VehicleId,component:RepairComponent,target=100,quotedCost?:number){
 const gear=equipment(state,id),condition=gear[component]??100;
 const restored=Math.max(0,Math.min(100,target));
 const cost=repairCost(state,id,repairPrice(condition,id,component,restored));
 if(restored<=condition)throw Error('Componente em dia');
 // Condition drifts naturally while the workshop menu is open, so an exact
 // quote match would expire on its own. Charge the current cost instead.
 void quotedCost;
 purchase(state,cost,()=>{gear[component]=restored});
 return cost;
}
export const capacity=(gear:Equipment,id?:VehicleId)=>id==='africaTwin'?58+(gear.box?12:0):gear.box?12:2;
export const weightLimit=(gear:Equipment,id?:VehicleId)=>(id==='africaTwin'?12:0)+(gear.box?adventure.cargo.boxKg:adventure.cargo.baseKg);
export const jobKg=(j:Job)=>j.kg??j.load*adventure.cargo.density;
// The first job drives the GPS. Queued jobs are flat and share its vehicle and session.
export const jobs=(j:Job|null):Job[]=>j?[j,...(j.queued??[])]:[];
export const carriedKg=(j:Job|null,id:VehicleId)=>j?.vehicle===id&&!j.pickup?
 jobKg(j)+(j.queued?.reduce((sum,v)=>sum+jobKg(v),0)??0):0;
export function freightWeight(load:number){return load===1?2:load===2?4:load}
export function changeBox(state:Career,id:VehicleId,action:'buy'|'remove'|'restore'){
 const gear=equipment(state,id);
 if(action==='remove'&&gear.box){
  const bare={...gear,box:false};
  if(state.job?.vehicle===id){
   const cargo=jobs(state.job);
   if(cargo.reduce((sum,j)=>sum+j.load,0)>capacity(bare,id)||
      cargo.reduce((sum,j)=>sum+jobKg(j),0)>weightLimit(bare,id))
    throw Error('A carga não cabe sem o baú. Conclua as entregas antes de removê-lo.');
  }
  gear.box=false;gear.storedBox=true;
 }else if(action==='restore'&&gear.storedBox){
  gear.box=true;delete gear.storedBox;
 }else if(action==='buy'&&!gear.box&&!gear.storedBox){
  purchase(state,prices.box,()=>{gear.box=true});
 }else throw Error('O estado do baú mudou. Abra a oficina novamente.');
}
export function depotJob(j:Job){return !j.profession&&!j.returning&&j.from.name!=='Motociclista'}
export function canLoad(current:Job|null,job:Job,gear:Equipment){
 if(current&&(!depotJob(current)||!depotJob(job)||current.vehicle!==job.vehicle))return false;
 const cargo=jobs(current);
 return !cargo.some(v=>v.id===job.id)&&
  cargo.reduce((sum,v)=>sum+v.load,job.load)<=capacity(gear,job.vehicle)&&
  carriedKg(current,job.vehicle)+jobKg(job)<=weightLimit(gear,job.vehicle);
}
function manifest(list:Job[]):Job|null{
 if(!list.length)return null;
 const [first,...rest]=list.map(({queued,...job})=>job);
 return rest.length?{...first,queued:rest}:first;
}
export function prioritizeJob(state:Career,id:string){
 const list=jobs(state.job),job=list.find(v=>v.id===id);
 if(!job)throw Error('Entrega indisponível');
 state.job=manifest([job,...list.filter(v=>v!==job)]);
}
export const target=(j:Job)=>j.stops?.[j.stage??0]??(j.returning&&!j.pickup?j.from:j.to);
export const DELIVERY_RADIUS=8;
export const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
export const eligibleFreight=(from:Site,to:Site)=>distance(from,to)>600;
export const cash=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const freightRates=freightEconomy;
export function estimatedOperatingCostPerKm(id:VehicleId,load=0){
 const t=freightEconomy,spec=vehicles.find(v=>v.id===id)!;
 const speed=economySpeed(spec)*t.estimatedSpeedRatio;
 const effort=.58+.30*t.estimatedThrottle+.36*t.estimatedRpmRatio
  +.12*(speed/(economySpeed(spec)*.55))**2+Math.max(0,Math.min(12,load))*.014;
 const fuelCost=GAS_PRICE*CONSUMPTION_MULTIPLIER*effort/kmPerLiter[id];
 const highRpm=Math.max(0,(t.estimatedRpmRatio-.78)/.22);
 const maintenancePoints:Record<RepairComponent,number>={
  motor:.12*(1+5*highRpm**2+t.estimatedThrottle*load/20),
  freios:.35*1000/1100*t.estimatedBrakeInput**2*(1+speed/18),
  pneus:.30*1000/1500*(1+t.estimatedDirtShare*.3+t.estimatedBrakeInput**2),
  forkCondition:.30*1000/3500
 };
 const maintenanceCost=Object.entries(maintenancePoints).reduce((sum,[part,points])=>
  sum+points*repairBase[part as RepairComponent]*repairMultipliers[id][part as RepairComponent]/100,0);
 return fuelCost+maintenanceCost;
}
export function freightPay(km:number,load:number,vehicle:VehicleId='pop'){
 const t=freightEconomy,routeKm=Math.max(0,km),cargo=Math.max(0,load);
 const operatingCost=estimatedOperatingCostPerKm(vehicle,cargo);
 const estimatedHours=routeKm/t.estimatedCruiseKmh;
 const calculated=(routeKm*(t.perKm+operatingCost)+estimatedHours*t.timeAllowancePerHour+cargo*t.loadBonusPerUnit)*t.globalMultiplier;
 return Math.round(Math.max(t.minimumPay,calculated));
}
export function offer(name:string,from:Site,to:Site,load:number,vehicle:VehicleId,returning=false,difficult=false):Job{
 const km=freightDistance(from,to)/1000*(returning?2:1);
 if(!Number.isFinite(km))throw Error("Destino sem acesso rodoviário");
 return {id:crypto.randomUUID(),name,from,to,load,vehicle,returning,pickup:returning,kg:returning||from.name==='Motociclista'?load*adventure.cargo.density:freightWeight(load),referenceKm:km,pay:freightPay(km,load,vehicle),difficultyBonus:difficult?freightEconomy.difficultyBonus:0};
}
export function acceptJob(state:Career,job:Job,session:string){
 if(job.profession==='taxi'&&license(state).status!=='Válida')throw Error('Mototáxi exige CNH válida. Consulte o DETRAN.');
 if(!session)throw Error('Sessão de frete indisponível');
 if(state.job&&state.job.session!==session||state.expedition&&!state.expedition.paused)throw Error('Pause a expedição ou conclua a viagem atual');
 const gear=equipment(state,job.vehicle);
 if(!canLoad(state.job,job,gear))throw Error('Carga incompatível ou espaço insuficiente no baú.');
 state.job=manifest([...jobs(state.job),{...job,session,falls:0,conditionAtStart:{motor:gear.motor,freios:gear.freios,pneus:gear.pneus}}]);
}
export function recordJobFall(state:Career){
 for(const job of jobs(state.job))job.falls=(job.falls??0)+1;
}
export function cancelJob(state:Career,id:string){
 const remaining=jobs(state.job).filter(v=>v.id!==id);
 if(remaining.length===jobs(state.job).length)throw Error('Entrega indisponível');
 state.job=manifest(remaining);
}
export function arrive(state:Career,id:string,at:Site,session:string,conditionAtFinish?:Partial<Record<Condition,number>>){
 const j=jobs(state.job).find(v=>v.id===id);
 if(!session||!j||j.session!==session||distance(at,target(j))>DELIVERY_RADIUS)return '';
 if(j.stops&&(j.stage??0)+1<j.stops.length){
  j.stage=(j.stage??0)+1;
  return (j.profession==='mail'?'Correspondência entregue':'Parada concluída')+' · Siga para '+target(j).name;
 }
 if(j.pickup){j.pickup=false;return 'Item retirado. Volte ao motociclista.'}
 let bonus=j.difficultyBonus??0;
 if(j.falls===0)bonus+=freightEconomy.qualityBonuses.noFalls;
 const initialCondition=j.conditionAtStart;
 if(initialCondition){
  const current=conditionAtFinish??state.garage[j.vehicle]??factory();
  const damaged=(['motor','freios','pneus'] as const).some(part=>
   (initialCondition[part]??100)-(current[part]??100)>=freightEconomy.significantDamageThreshold);
  if(!damaged)bonus+=freightEconomy.qualityBonuses.noSignificantDamage;
 }
 if(j.deadline!==undefined&&Date.now()<=j.deadline)bonus+=freightEconomy.qualityBonuses.onTime;
 bonus=Math.min(freightEconomy.maxQualityBonus,bonus);
 const earned=Math.round(j.pay*(1+bonus));
 state.money+=earned;cancelJob(state,id);state.completedFreights=(state.completedFreights??0)+1;
 if(j.from.name==='Motociclista')suppressRegion(state,j.from);
 return 'Serviço concluído · +'+cash(earned);
}
function suppressRegion(state:Career,site:Site){
 const now=Date.now();
 state.cooldowns=state.cooldowns.filter(c=>c.until>now);
 state.cooldowns.push({x:site.x,z:site.z,until:now+180000});
}
export function purchase(state:Career,price:number,install:()=>void){
 if(state.money<price)throw Error('Saldo insuficiente');
 state.money-=price;install();
}
export function repossess(s:Career,checkpoint?:VehicleId,active?:VehicleId){
 const ids=overdueBikes(s,checkpoint);
 if(!ids.length)return ids;
 const f=s.finance!;
 for(const id of ids){
  f.loans[id].impounded=true;
  if(s.job?.vehicle===id)s.job=null;
 }
 if(f.parking)f.parking.list=f.parking.list.filter(v=>!ids.includes(v.id));
 if(active&&ids.includes(active))(f.parking??={list:[],stored:true}).stored=true;
 if(s.carrier)s.carrier.crew=s.carrier.crew.filter(w=>!ids.includes(w.bike));
 return ids;
}
export function loadCareer():Career{
 return {...localProgress().read().data.career,job:null,cooldowns:readFreightCooldowns()};
}
export function openCareer(){
 let current=loadCareer();
 const canceledOnLoad=consumeFreightNotice();
 let scope='solo',session=crypto.randomUUID();
 let freightEpoch=0;
 let onNewDay:(()=>void)|undefined;
 let onFreightChange:((prioritized?:boolean)=>void)|undefined;
 function readCurrent():Career {
  return {...loadCareer(),job:current.job?.session===session?current.job:null};
 }
 window.addEventListener('storage',e=>{if(e.key===profileKey(progressKey))current=readCurrent()});
 // Each rental and installment needs a separate receipt. Rent funds same-day debits.
 let collecting=false;
 function collectAutopay(){
  if(collecting)return;
  collecting=true;
  try{
   const day=today(current);
   for(const [key,contract] of Object.entries(current.finance?.leases??{})){
    if(leaseDue(contract)<=day)changeNow(s=>depositRent(s,Number(key)));
   }
   for(let id=nextAutopay(current);id;id=nextAutopay(current)){
    const key=id;
    changeNow(s=>payLoan(s,key));
   }
   if(needsSettlement(current))changeNow(settle);
  }finally{collecting=false}
 }
 function changeNow(edit:(s:Career)=>void,done?:()=>void,travel?:import('./save-schema').SoloPosition){
  const day=today(current);
  const liveJob=current.job?.session===session?structuredClone(current.job):null;
  const temporary={job:liveJob,cooldowns:readFreightCooldowns()};
  const saved=localProgress().update(data=>{
   const next={...data.career,...temporary};
   edit(next);
   const {job,cooldowns,...career}=next;
   data.career=career;
   if(travel){data.soloPosition=travel;if(data.settings)data.settings.vehicle=travel.id}
   if(data.settings?.vehicle&&!career.owned.includes(data.settings.vehicle))data.settings.vehicle=career.owned[0];
   if(data.soloPosition&&!career.owned.includes(data.soloPosition.id))delete data.soloPosition;
   temporary.job=job;
   temporary.cooldowns=cooldowns;
  },undefined,()=>{
   // Identify the paid parcel even when the rider stopped at a later destination first.
   const remaining=jobs(temporary.job);
   const paid=jobs(current.job).find(j=>!remaining.some(v=>v.id===j.id));
   return paid?manifest([paid,...remaining]):null;
  });
  const prioritized=!!current.job?.queued&&current.job.id!==temporary.job?.id&&
    current.job.queued.length===temporary.job?.queued?.length;
  const changed=current.job?.queued?.length!==temporary.job?.queued?.length||current.job?.id!==temporary.job?.id||current.job?.pickup!==temporary.job?.pickup;
  current={...saved.data.career,...temporary};
  saveFreightCooldowns(temporary.cooldowns);
  rememberActiveFreight(!!temporary.job);
  collectAutopay();
  done?.();
  if(changed)onFreightChange?.(prioritized);
  if(today(current)!==day)onNewDay?.();
 }
 async function withSaveLock(commit:()=>void){
  if(navigator.locks)await navigator.locks.request(profileKey(progressKey),commit);else commit();
 }
 async function change(edit:(s:Career)=>void,done?:()=>void){
  await withSaveLock(()=>changeNow(edit,done));
 }
 function discardFreight(){
  const job=current.job;
  current={...current,job:null};
  rememberActiveFreight(false);
  return job;
 }
 return {
  get state(){return current},get freightSession(){return session},canceledOnLoad,changeNow,change,collectAutopay,
  resumeDeliveries(){
   const savedAt=Date.parse(localProgress().read().updatedAt);
   changeNow(s=>resumeTrips(s,savedAt));
  },
  refreshBank(){current=readCurrent();collectAutopay()},
  onNewDay(listener:()=>void){onNewDay=listener},
  onFreightChange(listener:(prioritized?:boolean)=>void){onFreightChange=listener},
  interruptFreight(){freightEpoch++},
  verifyResumedFreight(checkpoint:{id:string;pickup:boolean;kg:number}|null|undefined,vehicle:VehicleId){
   const job=current.job;
   if(!job || (job.session===session && job.vehicle===vehicle && checkpoint?.id===job.id &&
     checkpoint.pickup===job.pickup && checkpoint.kg===carriedKg(job,vehicle)))return null;
   discardFreight();
   onFreightChange?.();
   return job;
  },
  switchFreightSession(nextScope:string){
   if(scope===nextScope)return null;
   scope=nextScope;
   session=crypto.randomUUID();
   return discardFreight();
  },
  async changeFreight(expected:string,edit:(s:Career)=>void,available=()=>true){
   // Check after acquiring the write lock, before using coordinates captured
   // by the old session to collect cargo or credit a delivery.
   let applied=false;
   const epoch=freightEpoch;
   await withSaveLock(()=>{
    if(expected!==session||epoch!==freightEpoch||!available())return;
    changeNow(edit);
    applied=true;
   });
   return applied&&expected===session;
  },
 };
}
export function equipment(s:Career,id:VehicleId){return s.garage[id]??=factory()}
// Only materialize the sparse state inside a career.change transaction.
export function editMaintenance(s:Career,id:VehicleId){
 if(!s.owned.includes(id))throw new Error('Moto fora da garagem.');
 const gear=equipment(s,id);
 return gear.maintenance??=maintenanceFor(id);
}
// Above the workshop warning, preserve the normal wear curve. Below it,
// interpolate from the critical condition to each component's residual output.
export const criticalCondition=20;
const wearResponse={
 motor:{floor:.12,normalLoss:.10},
 freios:{floor:.06,normalLoss:.20},
 pneus:{floor:.24,normalLoss:.14}
};
export function conditionFactor(part:Condition,condition:number){
 const {floor,normalLoss}=wearResponse[part];
 const health=Math.max(0,Math.min(100,condition));
 if(health>=criticalCondition)return 1-normalLoss*(1-health/100);
 const atWarning=1-normalLoss*(1-criticalCondition/100);
 return floor+(atWarning-floor)*health/criticalCondition;
}
