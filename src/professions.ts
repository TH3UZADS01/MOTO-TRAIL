import {distance,freightPay,type Job,type Site} from './career';
import {freightDistance} from './navigation';
import {viewpoints,specials,stations,villages} from './map-layout';
import type {VehicleId} from './vehicles';

export const repairs=[
 ['O pneu traseiro está vazio.','Remendar a câmara'],
 ['A corrente saiu da coroa.','Reencaixar a corrente'],
 ['O painel não liga e a bateria está sem carga.','Trocar a bateria']
];
export function professionOffers(from:Site,vehicle:VehicleId,shops:Site[],depots:Site[]){
 const jobs:Job[]=[];
 function route(pool:Site[],count:number){
  const result:Site[]=[];
  let last=from;
  while(result.length<count){
   const options=pool.filter(p=>!result.includes(p)&&distance(last,p)>600&&distance(from,p)>600)
    .sort((a,b)=>distance(last,a)-distance(last,b));
   if(!options.length)break;
   last=options[Math.floor(Math.random()*Math.min(2,options.length))];
   result.push(last);
  }
  return result;
 }
 function add(profession:NonNullable<Job['profession']>,name:string,stops:Site[],load:number,multiplier:number){
  if(!stops.length)return;
  let km=0;
  for(const [i,p] of stops.entries())km+=freightDistance(i?stops[i-1]:from,p)/1000;
  if(!Number.isFinite(km))return;
  jobs.push({id:crypto.randomUUID(),name,profession,vehicle,from,to:stops[stops.length-1],stops,stage:0,load,
   referenceKm:km,pay:Math.round(freightPay(km,load,vehicle)*multiplier),returning:false,pickup:false,
   fault:profession==='mechanic'?Math.floor(Math.random()*repairs.length):undefined});
 }
 add('taxi','Mototáxi',route(villages,1),0,1.25);
 add('food','Entregador de comida',route([...villages,...stations],1),1,1.15);
 add('mail','Carteiro',route([...villages,...depots],3),1,1.3);
 const shop=shops.slice().sort((a,b)=>distance(a,from)-distance(b,from))[0];
 const client=route(depots,1)[0]??route(stations,1)[0];
 if(shop&&client)add('mechanic','Mecânico', [shop,client],2,1.4);
 add('guide','Guia de expedições',route([...viewpoints,...specials],3),0,1.45);
 return jobs;
}
export function instruction(j:Job){
 switch(j.profession){
  case 'taxi':return 'Leve o passageiro na garupa e pare no destino';
  case 'food':return 'Entregue a refeição no prazo para ganhar bônus';
  case 'mail':return 'Pare em cada endereço para entregar as cartas';
  case 'mechanic':return j.stage?'Desça da moto e pressione G para fazer o reparo':'Retire a peça na oficina e vá ao cliente';
  case 'guide':return 'Desça da moto em cada ponto turístico para apresentar o local';
  default:return j.pickup?'Retire o item':'Entregue a carga';
 }
}
export const foodTime=(j:Job)=>Math.ceil(2+(j.referenceKm??0)*1.5);
