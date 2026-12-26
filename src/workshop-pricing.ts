import catalog from './workshop-prices.json';
import {purchase,type Career,type Equipment} from './career';
import type {BikeStyle} from './bike-style';
import type {Kit} from './custom-kit.mjs';

export type Appearance=BikeStyle & {color?:string};
type Item=Exclude<keyof typeof catalog,'remove'>;
const labels:Record<Item,string>={
 color:'Carroceria',finish:'Acabamento',rimColor:'Frisos nas rodas',boxColor:'Cor do baú',mirrors:'Retrovisores',
 tank:'Tanque',fairing:'Carenagens',frame:'Quadro',wheel:'Cor das rodas',seat:'Banco',thread:'Costuras',
 spring:'Mola',ink:'Tinta',screen:'Bolha',guards:'Protetores de mão',barEnds:'Pesos de guidão',gps:'Celular com GPS',
 graphics:'Adesivos',carbon:'Fibra de carbono',lamp:'Farol',wheels:'Rodas',saddles:'Alforjes laterais',
 tankBag:'Bolsa de tanque',topCase:'Baú',baggage:'Bagagem na garupa',can:'Galão de reserva'
};
const base=['color','finish','rimColor','boxColor','mirrors'] as const;

// All catalog amounts are in centavos. A replacement is one service.
export function itemCents(key:Item,value?:string){
 if(value===undefined)return catalog.remove;
 const price=catalog[key];
 if(typeof price==='number')return price;
 if(!Object.hasOwn(price,value))throw Error('Opção de oficina inválida');
 return (price as Record<string,number>)[value];
}
export function workshopQuote(before:Appearance,after:Appearance){
 const lines:{label:string;price:number}[]=[];
 let cents=0;
 function compare(key:Item,old?:string,next?:string){
  if(old===next||old?.startsWith('#')&&old.toLowerCase()===next?.toLowerCase())return;
  const amount=itemCents(key,next);
  cents+=amount;
  const suffix=next===undefined?' · original':next==='none'?' · remoção':'';
  lines.push({label:labels[key]+suffix,price:amount/100});
 }
 for(const key of base)compare(key,before[key],after[key]);
 const parts=new Set([...Object.keys(before.kit??{}),...Object.keys(after.kit??{})] as (keyof Kit)[]);
 for(const key of parts)compare(key,before.kit?.[key],after.kit?.[key]);
 return {lines,total:cents/100};
}

export function installVisual(state:Career,gear:Equipment,style:Appearance,expected:number){
 const {total}=workshopQuote(gear,style);
 if(!total||total!==expected)throw Error('O orçamento mudou. Reabra a oficina.');
 purchase(state,total,()=>{
  for(const key of [...base,'kit'] as const){
   if(style[key]===undefined)delete gear[key];
   else Object.assign(gear,{[key]:style[key]});
  }
 });
}
