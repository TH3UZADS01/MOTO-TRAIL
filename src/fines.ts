import type {VehicleId} from './vehicles';
import {competitionBike,vehicles} from './vehicles';
import type {Career} from './career';
import {dayMs} from './world-clock';

export const policeReasons={
 competition:'Pilotar moto de competição sem placa em via pública',
 outside:'Transitar fora da pista',
 patrol:'Excesso de velocidade',wheelie:'Grau em via pública',escape:'Desobediência à ordem de parada',suspended:'Pilotar com CNH suspensa'
};
export type Violation=keyof typeof policeReasons;
export type Ticket={time:number;road:string;bike:VehicleId;limit:number;speed:number;mobile:boolean;paid?:number;violation?:Violation};
export const dueDay=(t:Ticket)=>Math.floor(t.time/dayMs)+14;
export function penalty(t:Pick<Ticket,'speed'|'limit'|'violation'>){
 if(t.violation==='outside')return {amount:12000,points:4};
 if(t.violation==='wheelie'||t.violation==='competition')return {amount:35000,points:7};
 if(t.violation==='escape')return {amount:150000,points:10};
 if(t.violation==='suspended')return {amount:200000,points:0};
 const excess=(t.speed-5)*10;
 return excess<=t.limit*10?undefined:excess<=t.limit*12?{amount:10000,points:3}:
  excess<=t.limit*15?{amount:20000,points:5}:{amount:45000,points:7};
}
export function price(t:Ticket,day:number){
 return t.paid??penalty(t)!.amount*(day<dueDay(t) ? .8 : 1);
}
export function readTickets(value:unknown):Ticket[]|undefined{
 if(!Array.isArray(value)||!value.length)return;
 const result:Ticket[]=[];
 for(const t of value){
  if(!t||!Number.isSafeInteger(t.time)||t.time<0||t.time>=(result.at(-1)?.time??1e15)||
   typeof t.road!=='string'||!t.road.length||t.road.length>100||typeof t.mobile!=='boolean'||
   !vehicles.some(v=>v.id===t.bike)||t.bike==='caloi'||![40,60,80,100,120].includes(t.limit)||
   (t.violation!==undefined&&!Object.hasOwn(policeReasons,t.violation))||
   (t.violation==='competition'&&(!competitionBike(t.bike)||!t.mobile))||
   !Number.isInteger(t.speed)||t.speed<0||t.speed>999||!penalty(t))continue;
  const {time,road,bike,limit,speed,mobile}=t;
  const item:Ticket={time,road,bike,limit,speed,mobile};
  if(t.violation)item.violation=t.violation;
  if(t.paid===price(item,0)||t.paid===price(item,Infinity))item.paid=t.paid;
  result.push(item);
 }
 return result.length?result:undefined;
}
export function payFine(s:Career,time:number,quoted:number){
 const f=s.finance,t=f?.tickets?.find(v=>v.time===time);
 if(!f||!t||t.paid)throw Error('Multa indisponível ou já paga.');
 const amount=price(t,Math.floor(f.time/dayMs));
 if(amount!==quoted)throw Error('O desconto expirou. Abra o Monetra novamente.');
 if(f.bank<amount)throw Error('Saldo insuficiente. Deposite dinheiro no Monetra.');
 f.bank-=amount;
 t.paid=amount;
 let receipts=0;
 f.tickets=f.tickets!.filter(v=>!v.paid||++receipts<=20);
}
