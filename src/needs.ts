import type {Career} from './career';

export const supplies={
 water:{name:'Água',price:4},meal:{name:'Marmita',price:16},coffee:{name:'Café',price:6}
};
export type Item=keyof typeof supplies;
export const items=Object.keys(supplies) as Item[];
export type Needs={enabled:boolean;food:number;water:number;energy:number;coffee:number;bag:Record<Item,number>};
const clamp=(x:number,max=100)=>Math.max(0,Math.min(max,x));
export function normalizeNeeds(value:unknown):Needs{
 const n=value as Partial<Needs>|null;
 const valid=(x:unknown,fallback:number,max=100)=>typeof x==='number'&&Number.isFinite(x)?clamp(x,max):fallback;
 const bag={water:0,meal:0,coffee:0};
 let space=8;
 for(const item of items){
  bag[item]=Math.floor(valid(n?.bag?.[item],0,space));space-=bag[item];
 }
 return {enabled:n?.enabled!==false,food:valid(n?.food,100),water:valid(n?.water,100),energy:valid(n?.energy,100),coffee:valid(n?.coffee,0,300),bag};
}
export function needs(s:Career){return s.needs??=normalizeNeeds(null)}
export const energySecondsPerPoint=45;
export function advanceNeeds(n:Needs,seconds:number,pauseEnergy=false){
 if(!n.enabled)return;
 n.food=clamp(n.food-seconds/36);n.water=clamp(n.water-seconds/24);
 if(!pauseEnergy){
  n.energy=clamp(n.energy-seconds/energySecondsPerPoint);
  n.coffee=Math.max(0,n.coffee-seconds);
 }
}
export const countItems=(n:Needs)=>items.reduce((sum,k)=>sum+n.bag[k],0);
export function supply(s:Career,k:Item,action:'buy'|'eat'|'use'){
 const n=needs(s);
 if(!n.enabled)throw Error('Ative as necessidades');
 if(action==='buy'&&countItems(n)>=8)throw Error('Mochila cheia');
 if(action==='use'){
  if(!n.bag[k])throw Error('Item indisponível');
  n.bag[k]--;
 }else{
  if(s.money<supplies[k].price)throw Error('Saldo insuficiente');
  s.money-=supplies[k].price;
 }
 if(action==='buy')n.bag[k]++;
 else if(k==='meal')n.food=clamp(n.food+65);
 else if(k==='water')n.water=clamp(n.water+55);
 else {
  n.coffee=300;
  n.water=clamp(n.water+10);
 }
}
export function tired(n?:Needs,pauseEnergy=false){
 return !!n?.enabled&&(n.food<15||n.water<15||(!pauseEnergy&&n.energy<15&&n.coffee<=0));
}
export function status(n:Needs){
 return 'Fome '+Math.round(100-n.food)+'% · Sede '+Math.round(100-n.water)+'% · Energia '+Math.round(n.energy)+'%'+(n.coffee?' · Café '+Math.ceil(n.coffee/60)+' min':'');
}
