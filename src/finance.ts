import {readDriver,type Driver} from './license';
import {readTickets,type Ticket} from './fines';
import {homePrices,ownsHome} from './home-catalog';
import {lots,type Park} from './parking.mjs';
import type {Career} from './career';
import type {VehicleId} from './vehicles';

import {dayMs,hourOfDay,startHour,timeOfDay} from './world-clock';

// All ledger amounts are cents.
export const week=7, premium=12000;
export const terms=[4,8,12];
export const weeklyInterest=5;
const weeklyRentPercent=1;
// Older contracts stored just the due day and paid 1.5% of the house price.
type Lease=number|{due:number;amount:number};
export type Loan={impounded?:true;auto?:true;amount:number;left:number;due:number};
export type Parking={list:Park[];stored:boolean;receipt?:{key:string;amount:number;fastTravelUntil?:number}};
export type Finance={
 driver?:Driver;
 tickets?:Ticket[];
 parking?:Parking;
 time:number; bank:number; loans:Record<string,Loan>;
 // Legacy save field, retained only to round-trip old cloud documents.
 bills:Record<string,number>; leases:Record<string,Lease>; insurance:Record<string,number>;
};
type Account=Pick<Career,'finance'|'sleepHours'|'homes'>;
export function initial(s:Account):Finance{
 return {time:timeOfDay((startHour+(s.sleepHours??0))%24),bank:0,loans:{},bills:{},leases:{},insurance:{}};
}
export function ledger(s:Account){return s.finance??=initial(s)}
// Transport receipts and the wallet use whole reais for the service fee.
export function chargeTransport(s:Career,r:{key:string;amount:number}){
  const parking=ledger(s).parking??={list:[],stored:false};
  if(parking.receipt?.key===r.key)return;
  if(!Number.isSafeInteger(r.amount)||r.amount<10||r.amount>s.money)throw Error('Saldo insuficiente.');
  s.money-=r.amount;
  // A later tow or garage transfer must not reset the travel timer.
  const until=parking.receipt?.fastTravelUntil;
  parking.receipt=until?{...r,fastTravelUntil:until}:r;
}
export function today(s:Account){return Math.floor((s.finance?.time??initial(s).time)/dayMs)}
export function advanceCalendar(s:Account,seconds:number){
 if(seconds>0&&Number.isFinite(seconds))ledger(s).time+=Math.round(seconds*1000);
}
export function advanceRest(s:Account,hours:number=6){
 const f=ledger(s);
 f.time=today(s)*dayMs+Math.round(timeOfDay(hourOfDay(f.time)+hours));
 // Legacy saves only accept six-hour sleep offsets. The calendar stores all rests.
 if(hours===6)s.sleepHours=((s.sleepHours??0)+6)%24;
}
export function dateOf(day:number){return new Date(Date.UTC(2026,0,1+day))}
const formatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'});
export function dateLabel(day:number){return formatter.format(dateOf(day))}
export function readFinance(value:unknown,s:Account & Pick<Career,'owned'>){
 const f=value as Finance;
 if(!f||typeof f!=='object')return;
 const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<1e15;
 const bikes=new Set<string>(s.owned),houses=new Set((s.homes??[]).map(String));
 const out=initial(s);
 if(valid(f.time)&&f.time<dayMs*99000000)out.time=f.time;
 if(valid(f.bank))out.bank=f.bank;
 const tickets=readTickets(f.tickets);
 const driver=readDriver(f.driver);
 if(driver)out.driver=driver;
 if(tickets)out.tickets=tickets;
 for(const [id,v] of Object.entries(f.leases??{})){
  if(id!=='0'&&!houses.has(id))continue;
  const due=leaseDue(v);
  if(!valid(due)||due<=0||due>1e8)continue;
  if(typeof v==='number')out.leases[id]=due;
  else if(valid(v.amount)&&v.amount>0)out.leases[id]={due,amount:v.amount};
 }
 // A malformed save must never leave the player without a home.
 if(!freeHomeCount({...s,finance:out}))delete out.leases[0];
 for(const key of ['bills','insurance'] as const){
  for(const [id,v] of Object.entries(f[key]??{})){
   const owned=key==='insurance'?bikes.has(id):houses.has(id)||(key==='bills'&&id==='0');
   if(owned&&valid(v)&&v>0&&v<=1e8)out[key][id]=v;
  }
 }
 for(const [key,v] of Object.entries(f.loans??{})){
  const owned=bikes.has(key)||(key.startsWith('home')&&houses.has(key.slice(4)));
  if(owned&&v&&valid(v.amount)&&v.amount>0&&valid(v.left)&&v.left>0&&v.left<=12&&valid(v.due)&&v.due<=1e8)
   out.loans[key]={amount:v.amount,left:v.left,due:v.due,...(v.impounded===true&&bikes.has(key)&&isMotorcycle(key)&&today({finance:out})>v.due?{impounded:true as const}:{}),...(v.auto===true?{auto:true as const}:{})};
 }
 if(Array.isArray(f.parking?.list)){
  const list:Park[]=[],parking:Parking={list,stored:f.parking.stored===true};
  for(const v of f.parking.list){
   if(!v||!bikes.has(v.id)||list.some(p=>p.id===v.id))continue;
   if(v.home!==undefined){
    const bay=lots[v.home]?.[v.slot!];
    if(bay&&ownsHome(s,v.home)&&!list.some(p=>p.home===v.home&&p.slot===v.slot))
     list.push({...bay,id:v.id,home:v.home,slot:v.slot});
   }else if([v.x,v.z,v.heading].every(n=>Number.isFinite(n)&&Math.abs(n)<40000))
    list.push({x:v.x,z:v.z,heading:v.heading,id:v.id});
  }
  const r=f.parking.receipt;
  if(r&&typeof r.key==='string'&&valid(r.amount)){
   parking.receipt={key:r.key,amount:r.amount};
   if(r.fastTravelUntil&&valid(r.fastTravelUntil))parking.receipt.fastTravelUntil=r.fastTravelUntil;
  }
  out.parking=parking;
 }
 return out;
}
export function quote(price:number,count:number){
 if(!terms.includes(count)||price<=0)throw Error('Plano indisponível');
 const down=Math.round(price*20),principal=Math.round(price*100)-down;
 const amount=Math.round(principal*(100+count*weeklyInterest)/(100*count));
 return {down,amount,total:down+amount*count};
}
export function nextDue(s:Account){
 const f=s.finance;
 return Math.min(...Object.values(f?.loans??{}).map(l=>l.due));
}
export function financePurchase(s:Career,key:string,price:number,count:number,buy:(state:Career)=>void){
 const {down,amount}=quote(price,count);
 if(s.money+1e-8<down/100)throw Error('Falta dinheiro na carteira para a entrada');
 if(nextDue(s)<today(s))throw Error('Pague as parcelas vencidas antes de financiar');
 const f=ledger(s);
 if(f.loans[key])throw Error('Já existe um contrato em aberto');
 // Apply the ordinary purchase rules on a draft funded by the loan.
 const draft=structuredClone(s);
 draft.money=price;
 buy(draft);
 if(draft.money!==0)throw Error('O preço foi alterado');
 draft.money=Math.max(0,s.money-down/100);
 ledger(draft).loans[key]={amount,left:count,due:today(s)+week};
 Object.assign(s,draft);
}
export function transfer(s:Career,cents:number){
 if(!Number.isSafeInteger(cents)||!cents)throw Error('Informe um valor válido');
 const f=ledger(s);
 if(f.bank+cents<0||s.money*100+1e-6<cents)throw Error('Saldo insuficiente');
 f.bank+=cents;s.money=Math.max(0,s.money-cents/100);
}
export function debit(f:Finance,cents:number){
 if(f.bank<cents)throw Error('Saldo bancário insuficiente. Faça um depósito.');
 f.bank-=cents;
}
export const isMotorcycle=(id:string)=>id!=='caloi'&&id!=='saveiro'&&!id.startsWith('home');
export function impounded(s:Account,id:string){return !!s.finance?.loans[id]?.impounded}
export function lateFee(loan:Loan,day:number){
 return day>loan.due?Math.round(loan.amount*2/100):0;
}
export function overdueBikes(s:Account & Pick<Career,'owned'>,checkpoint?:VehicleId){
 const day=today(s);
 return s.owned.filter(id=>{
  const loan=s.finance?.loans[id];
  return isMotorcycle(id)&&loan&&!loan.impounded&&day-loan.due>=(id===checkpoint?1:week);
 });
}
export function payLoan(s:Career,id:string){
 const f=ledger(s),l=f.loans[id];
 if(!l)throw Error('Contrato encerrado');
 const day=today(s);
 debit(f,l.amount+lateFee(l,day));
 if(--l.left===0)delete f.loans[id];else {
  l.due+=week;
  if(l.due>=day)delete l.impounded;
 }
}
export function setAutopay(s:Account,id:string,enabled:boolean){
 const loan=s.finance?.loans[id];
 if(!loan)throw Error('Contrato encerrado');
 if(enabled)loan.auto=true;else delete loan.auto;
}
// Oldest affordable installment first.
export function nextAutopay(s:Account){
 const f=s.finance;
 if(!f)return;
 const day=today(s);
 return Object.entries(f.loans)
  .filter(([,l])=>l.auto&&l.due<=day
   &&l.amount+lateFee(l,day)<=f.bank)
  .sort(([a,x],[b,y])=>x.due-y.due||a.localeCompare(b))[0]?.[0];
}
export function leaseDue(contract?:Lease){return typeof contract==='number'?contract:contract?.due??0}
export function freeHomeCount(s:Account){
 return homePrices.filter((_,i)=>ownsHome(s,i)&&!s.finance?.leases[i]).length;
}
// Saves keep the original base in cents. Apply the increase only at payout/display.
function baseRent(i:number,contract?:Lease){
 if(typeof contract==='number')return Math.round(homePrices[i]*1.5);
 // The starter home has no purchase price.
 return contract?.amount??(i===0?10000:Math.round(homePrices[i]*weeklyRentPercent));
}
export function rentIncome(i:number,contract?:Lease){return 2*baseRent(i,contract)}
export function lease(s:Career,i:number){
 if(!ownsHome(s,i))throw Error('Imóvel indisponível');
 if(s.finance?.leases[i])throw Error('Contrato em andamento');
 if(freeHomeCount(s)<=1)throw Error('Você precisa manter pelo menos uma casa livre.');
 ledger(s).leases[i]={due:today(s)+week,amount:baseRent(i)};
}
// Advance from the contracted date, even if a save missed several weeks.
export function depositRent(s:Career,i:number){
 const f=s.finance,contract=f?.leases[i];
 if(!f||!contract||!ownsHome(s,i))return;
 const due=leaseDue(contract),day=today(s);
 if(day<due)return;
 const weeks=1+Math.floor((day-due)/week);
 f.bank+=weeks*rentIncome(i,contract);
 const next=due+weeks*week;
 // Numeric contracts retain their original 1.5% rent.
 f.leases[i]=typeof contract==='number'?next:{...contract,due:next};
}
export function evictTenant(s:Career,i:number){
 if(!s.finance?.leases[i]||!ownsHome(s,i))throw Error('Casa sem contrato de aluguel');
 depositRent(s,i);
 delete s.finance.leases[i];
}
export function insured(s:Account,id:string){return (s.finance?.insurance[id]??0)>today(s)}
export function insure(s:Career,id:VehicleId){
 if(!s.owned.includes(id)||insured(s,id))throw Error('Seguro indisponível');
 const f=ledger(s);debit(f,premium);f.insurance[id]=today(s)+week;
}
export function repairCost(s:Account,id:string,full:number){
 return insured(s,id)?Math.ceil(Math.round(full*100)/2)/100:full;
}
