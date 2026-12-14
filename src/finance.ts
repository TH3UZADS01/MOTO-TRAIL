import type {Career} from './career';
import type {VehicleId} from './vehicles';

import {dayMs,hourOfDay,startHour,timeOfDay} from './world-clock';

// All ledger amounts are cents.
export const week=7, premium=12000, waterFee=1800, powerFee=4200;
export const terms=[4,8,12];
export const weeklyInterest=5;
const weeklyRentPercent=1;
// Older contracts stored just the due day and paid 1.5% of the house price.
type Lease=number|{due:number;amount:number};
export type Loan={amount:number;left:number;due:number};
export type Finance={
 time:number; bank:number; loans:Record<string,Loan>;
 bills:Record<string,number>; leases:Record<string,Lease>; insurance:Record<string,number>;
};
type Account=Pick<Career,'finance'|'sleepHours'|'homes'>;
export function initial(s:Account):Finance{
 return {time:timeOfDay((startHour+(s.sleepHours??0))%24),bank:0,loans:{},bills:{},leases:{},insurance:{}};
}
export function ledger(s:Account){return s.finance??=initial(s)}
export function today(s:Account){return Math.floor((s.finance?.time??initial(s).time)/dayMs)}
export function advanceCalendar(s:Account,seconds:number){
 if(seconds>0&&Number.isFinite(seconds))ledger(s).time+=Math.round(seconds*1000);
}
export function advanceRest(s:Account){
 const f=ledger(s);
 f.time=today(s)*dayMs+Math.round(timeOfDay(hourOfDay(f.time)+6));
 s.sleepHours=((s.sleepHours??0)+6)%24;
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
 for(const [id,v] of Object.entries(f.leases??{})){
  if(!houses.has(id))continue;
  const due=leaseDue(v);
  if(!valid(due)||due<=0||due>1e8)continue;
  if(typeof v==='number')out.leases[id]=due;
  else if(valid(v.amount)&&v.amount>0)out.leases[id]={due,amount:v.amount};
 }
 for(const key of ['bills','insurance'] as const){
  for(const [id,v] of Object.entries(f[key]??{})){
   const owned=key==='insurance'?bikes.has(id):houses.has(id)||(key==='bills'&&id==='0');
   if(owned&&valid(v)&&v>0&&v<=1e8)out[key][id]=v;
  }
 }
 for(const [key,v] of Object.entries(f.loans??{})){
  const owned=bikes.has(key)||(key.startsWith('home')&&houses.has(key.slice(4)));
  if(owned&&v&&valid(v.amount)&&v.amount>0&&valid(v.left)&&v.left>0&&v.left<=12&&valid(v.due)&&v.due<=1e8)
   out.loans[key]={amount:v.amount,left:v.left,due:v.due};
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
 return Math.min(...[0,...s.homes??[]].map(i=>f?.bills[i]??week),...Object.values(f?.loans??{}).map(l=>l.due));
}
export function financePurchase(s:Career,key:string,price:number,count:number,buy:(state:Career)=>void){
 const {down,amount}=quote(price,count);
 if(s.money+1e-8<down/100)throw Error('Falta dinheiro na carteira para a entrada');
 if(nextDue(s)<today(s))throw Error('Pague as contas vencidas antes de financiar');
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
function debit(f:Finance,cents:number){
 if(f.bank<cents)throw Error('Saldo bancário insuficiente. Faça um depósito.');
 f.bank-=cents;
}
export const graceDays=14;
export function lateFee(loan:Loan,day:number){
 return day>loan.due?Math.round(loan.amount*2/100):0;
}
export function overdueBikes(s:Account & Pick<Career,'owned'>){
 const day=today(s);
 return s.owned.filter(id=>{
  const loan=s.finance?.loans[id];
  return loan&&day>loan.due+graceDays;
 });
}
export function payLoan(s:Career,id:string){
 const f=ledger(s),l=f.loans[id];
 if(!l)throw Error('Contrato encerrado');
 const day=today(s);
 if(!id.startsWith('home')&&day>l.due+graceDays)throw Error('Prazo encerrado · moto recolhida');
 debit(f,l.amount+lateFee(l,day));
 if(--l.left===0)delete f.loans[id];else l.due+=week;
}
export function payBills(s:Career,i:number){
 const f=ledger(s),due=f.bills[i]??week;
 if((i!==0&&!s.homes?.includes(i))||due>today(s)+week)throw Error('Conta indisponível');
 debit(f,waterFee+powerFee);f.bills[i]=due+week;
}
export function leaseDue(contract?:Lease){return typeof contract==='number'?contract:contract?.due??0}
export function rentIncome(price:number,contract?:Lease){
 if(typeof contract==='number')return Math.round(price*1.5);
 // The price is in reais, the result is in cents.
 return contract?.amount??Math.round(price*weeklyRentPercent);
}
export function lease(s:Career,i:number,price:number){
 if(!i||!s.homes?.includes(i))throw Error('Imóvel indisponível');
 const f=ledger(s),contract=f.leases[i];
 if(!contract)f.leases[i]={due:today(s)+week,amount:rentIncome(price)};
 else{
  if(today(s)<leaseDue(contract))throw Error('Contrato em andamento');
  f.bank+=rentIncome(price,contract);delete f.leases[i];
 }
}
export function insured(s:Account,id:string){return (s.finance?.insurance[id]??0)>today(s)}
export function insure(s:Career,id:VehicleId){
 if(!s.owned.includes(id)||insured(s,id))throw Error('Seguro indisponível');
 const f=ledger(s);debit(f,premium);f.insurance[id]=today(s)+week;
}
export function repairCost(s:Account,id:string,full:number){
 return insured(s,id)?Math.ceil(Math.round(full*100)/2)/100:full;
}
