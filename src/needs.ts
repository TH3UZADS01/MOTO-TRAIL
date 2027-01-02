import {backpackCapacity,type Backpack} from './outfits';
import type {Career} from './career';
import {homePrices,ownsHome} from './home-catalog';

import {validCamp,grillItems,type Camp,type CampResult} from './camp.mjs';
export const supplies={
 kit:{name:'Kit de acampamento',price:450},picanha:{name:'Picanha',price:60},
 linguica:{name:'Linguiça',price:25},frango:{name:'Frango',price:30},
 alho:{name:'Pão de alho',price:12},soda:{name:'Refrigerante',price:8},
 water:{name:'Água',price:4},meal:{name:'Marmita',price:16},coffee:{name:'Café',price:6}
};
export type Item=keyof typeof supplies;
export const items=['water','meal','coffee','kit',...grillItems,'soda'] as Item[];
type Stock=Partial<Record<Item,number>>;
export const shelfLimit=99;
export type Needs={enabled:boolean;food:number;water:number;energy:number;coffee:number;camp?:Camp;lockers?:Record<number,Stock>;bag:Record<'water'|'meal'|'coffee',number>&Stock};
const clamp=(x:number,max=100)=>Math.max(0,Math.min(max,x));
export function normalizeNeeds(value:unknown):Needs{
 const n=value as Partial<Needs>|null;
 const valid=(x:unknown,fallback:number,max=100)=>typeof x==='number'&&Number.isFinite(x)?clamp(x,max):fallback;
 const bag:Needs['bag']={water:0,meal:0,coffee:0};
 // A smaller pack limits purchases without discarding saved items.
 let space=Math.max(...Object.values(backpackCapacity));
 for(const item of items){
  const units=Math.floor(valid(n?.bag?.[item],0,item==='kit'?Math.min(1,space):space));
  if(units)bag[item]=units;
  space-=units;
 }
 const camp=bag.kit&&validCamp(n?.camp)?{...n.camp,owner:'solo',seats:[null,null,null,null]}:undefined;
 const result:Needs={...(camp?{camp}:{}),enabled:n?.enabled!==false,food:valid(n?.food,100),water:valid(n?.water,100),energy:valid(n?.energy,100),coffee:valid(n?.coffee,0,300),bag};
 if(n?.lockers){
  let hasKit=!!bag.kit;
  for(const index of homePrices.keys()){
   const stock=n.lockers[index];
   if(!stock)continue;
   for(const k of items){
    const qty=Math.floor(valid(stock[k],0,k==='kit'?(hasKit?0:1):shelfLimit));
    if(!qty)continue;
    ((result.lockers??={})[index]??={})[k]=qty;
    if(k==='kit')hasKit=true;
   }
  }
 }
 return result;
}
export function needs(s:Career){return s.needs??=normalizeNeeds(null)}
export const energySecondsPerPoint=45,foodSecondsPerPoint=36,waterSecondsPerPoint=24;
export function advanceNeeds(n:Needs,seconds:number,pauseEnergy=false){
 if(!n.enabled)return;
 n.food=clamp(n.food-seconds/foodSecondsPerPoint);n.water=clamp(n.water-seconds/waterSecondsPerPoint);
 if(!pauseEnergy){
  n.energy=clamp(n.energy-seconds/energySecondsPerPoint);
  n.coffee=Math.max(0,n.coffee-seconds);
 }
}
export const countItems=(n:Needs)=>items.reduce((sum,k)=>sum+(n.bag[k]??0),0);
export function discardItems(n:Needs,k:Item,quantity:number,onlineCamp=false){
 const available=n.bag[k]??0;
 if(!items.includes(k)||!Number.isInteger(quantity)||quantity<1||quantity>available)
  throw Error('Quantidade indisponível');
 if(k==='kit'&&(n.camp||onlineCamp))throw Error('Desmonte o acampamento primeiro.');
 if(quantity===available&&k!=='water'&&k!=='meal'&&k!=='coffee')delete n.bag[k];
 else n.bag[k]=available-quantity;
}
export const kitHome=(n:Needs)=>homePrices.findIndex((_,i)=>!!n.lockers?.[i]?.kit);
export function transferItems(s:Career,index:number,direction:'store'|'take',k:Item,qty:number,pack:Backpack,onlineCamp=false){
 if(!ownsHome(s,index)||s.finance?.leases[index])throw Error('Casa indisponível');
 if(!items.includes(k)||!Number.isInteger(qty)||qty<1)throw Error('Quantidade indisponível');
 const n=needs(s),stock=n.lockers?.[index],stored=stock?.[k]??0;
 if(direction==='store'){
  if(stored+qty>(k==='kit'?1:shelfLimit))throw Error('Sem espaço no armário');
  discardItems(n,k,qty,onlineCamp);
  ((n.lockers??={})[index]??={})[k]=stored+qty;
 }else{
  if(!stock||qty>stored)throw Error('Quantidade indisponível');
  if(countItems(n)+qty>backpackCapacity[pack])throw Error('Sem espaço na mochila');
  n.bag[k]=(n.bag[k]??0)+qty;
  if(qty<stored)stock[k]=stored-qty;
  else delete stock[k];
  if(!Object.keys(stock).length)delete n.lockers![index];
  if(!Object.keys(n.lockers!).length)delete n.lockers;
 }
}
export function supply(s:Career,k:Item,action:'buy'|'eat'|'use',pack:Backpack='none'){
 const n=needs(s);
 if(k==='kit'&&(n.bag.kit||kitHome(n)>=0))throw Error('Você já tem o kit');
 if(k==='soda'&&action==='eat')throw Error('Guarde o refrigerante na mochila');
 if(action!=='buy'&&k!=='soda'&&k!=='meal'&&k!=='coffee'&&k!=='water')throw Error('Use no acampamento');
 if(!n.enabled&&k!=='kit')throw Error('Ative as necessidades');
 if(action==='buy'&&countItems(n)>=backpackCapacity[pack])throw Error('Mochila cheia');
 if(action==='use'){
  if(!n.bag[k])throw Error('Item indisponível');
  n.bag[k]=n.bag[k]!-1;
 }else{
  if(s.money<supplies[k].price)throw Error('Saldo insuficiente');
  s.money-=supplies[k].price;
 }
 if(action==='buy')n.bag[k]=(n.bag[k]??0)+1;
 else if(k==='soda'){n.water=clamp(n.water+35);n.energy=clamp(n.energy+3)}
 else if(k==='meal')n.food=clamp(n.food+65);
 else if(k==='water')n.water=clamp(n.water+55);
 else {
  n.coffee=300;
  n.water=clamp(n.water+10);
 }
}
export function applyGrill(n:Needs,{spent,ate}:CampResult){
 if(spent){
  if(!n.bag[spent])throw Error('Item indisponível');
  n.bag[spent]=n.bag[spent]!-1;
 }
 if(ate&&n.enabled){
  n.food=clamp(n.food+(ate==='no ponto'?55:10));
  n.energy=clamp(n.energy+(ate==='no ponto'?6:1));
 }
}
export function chairRest(n:Needs,seconds:number){
 if(n.enabled&&n.energy<60)n.energy=clamp(n.energy+seconds/12,60);
}
export function tired(n?:Needs,pauseEnergy=false){
 return !!n?.enabled&&(n.food<15||n.water<15||(!pauseEnergy&&n.energy<15&&n.coffee<=0));
}
export function status(n:Needs){
 return 'Fome '+Math.round(100-n.food)+'% · Sede '+Math.round(100-n.water)+'% · Energia '+Math.round(n.energy)+'%'+(n.coffee?' · Café '+Math.ceil(n.coffee/60)+' min':'');
}
