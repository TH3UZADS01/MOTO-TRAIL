import {buyLocalUsed,restorationQuote} from './adventures';
import {batteryText} from './battery';
import {cash,type Career} from './career';
import {canBuyExpeditionBike} from './expedition-rewards';
import {oilNames} from './oil';
import {diagnosePlug,plugStatus} from './plug';
import {getVehicle,type VehicleId} from './vehicles';

function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text=''){
 const node=document.createElement(tag);
 node.textContent=text;parent.append(node);
 return node;
}
const names={motor:'Motor',freios:'Freios',pneus:'Pneus'};

export function usedMarketMenu(dialog:HTMLElement,s:Career,act:(edit:(s:Career)=>void,message:string)=>void,
 preview:(parent:HTMLElement,id:VehicleId,color:string)=>void){
 const batch=s.market;
 if(!batch)return;
 const offers=batch.list.filter(l=>!s.owned.includes(l.vehicle)&&canBuyExpeditionBike(s,l.vehicle))
  .map(l=>({l,q:restorationQuote(l)}));
 const section=add(dialog,'div');section.className='used-market';
 const until=new Date(batch.until).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
 add(section,'p',offers.length?'Próximo lote às '+until:'Lote esgotado. Novas ofertas às '+until+'.');
 if(!offers.length)return;
 const sort=add(section,'select');sort.setAttribute('aria-label','Ordenar ofertas');
 for(const label of ['Maior lucro estimado','Menor preço','Menor quilometragem'])add(sort,'option',label);
 add(section,'p','Compre à vista, restaure na oficina e venda na concessionária. A estimativa cobre motor, freios e pneus a 100%, sem seguro, deslocamento ou serviços extras.');
 const cards=add(section,'div');
 function render(){
  cards.replaceChildren();
  offers.sort((a,b)=>sort.selectedIndex===1?a.l.price-b.l.price:sort.selectedIndex===2?a.l.km-b.l.km:b.q.profit-a.q.profit);
  for(const {l,q} of offers){
   const name=getVehicle(l.vehicle).name;
   const card=add(cards,'section');card.className='menu-card';
   const title=add(card,'h3',name);
   const color=add(title,'span');color.className='used-color';color.style.backgroundColor=l.color;
   const worst=q.repairs.reduce((a,b)=>a.condition<b.condition?a:b);
   add(card,'p',l.km.toLocaleString('pt-BR')+' km · Maior desgaste em '+names[worst.part].toLowerCase()+' ('+worst.condition+'%)');
   const row=(parent:HTMLElement,label:string,amount:number)=>{
    const el=add(parent,'div');el.className='used-value';
    add(el,'span',label);add(el,'b',cash(amount));return el;
   };
   row(card,'Compra',l.price);
   row(card,'Reparos',q.cost);
   row(card,'Revenda após reparos',q.resale);
   const result=row(card,q.profit<0?'Prejuízo estimado':'Lucro estimado',Math.abs(q.profit));
   result.classList.add(q.profit<0?'used-loss':'used-profit');
   const details=add(card,'details');add(details,'summary','Ver laudo e orçamento');
   for(const part of q.repairs){
    const line=row(details,names[part.part]+' · '+part.condition+'%',part.cost);
    const bar=document.createElement('meter');
    bar.max=100;bar.low=40;bar.high=75;bar.optimum=100;bar.value=part.condition;
    bar.setAttribute('aria-label',names[part.part]);line.firstChild!.after(bar);
   }
   row(details,'Investimento total',q.total);
   row(details,'Revenda sem reparos',q.asIs);
   const m=q.maintenance;
   add(details,'p','Óleo '+oilNames[m.oilType]+' · '+m.oilLevel.toFixed(0)+'% · '+m.oilKm.toFixed(0)+' km · '+(m.leak?'Com vazamento':'Sem vazamento'));
   add(details,'p','Vela '+diagnosePlug(m.plugWear).color.toLowerCase()+' · '+plugStatus(m.plugWear));
   add(details,'p','Bateria · '+batteryText(m));
   if(s.money<q.total&&s.money>=l.price)add(card,'p','Faltam '+cash(q.total-s.money)+' para cobrir também os reparos.');
   const actions=add(card,'div');actions.className='used-actions';
   add(actions,'button','Ver prévia').onclick=()=>preview(card,l.vehicle,l.color);
   const buy=add(actions,'button',s.money<l.price?'Saldo insuficiente':'Comprar');
   buy.disabled=s.money<l.price;
   buy.onclick=()=>{
    actions.replaceChildren();
    add(actions,'button','Cancelar').onclick=()=>render();
    add(actions,'button','Confirmar · '+cash(l.price)).onclick=()=>act(state=>buyLocalUsed(state,l.id),name+' na garagem · Faça os reparos na oficina');
   };
  }
 }
 sort.onchange=render;render();
}
