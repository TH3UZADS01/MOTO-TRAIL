import {assign,available,candidates,commission,dismiss,free,level,openCarrier,outstanding,payBill,quote,remainingMs,total,type Carrier} from './carrier';
import {cash,type Career,type Job} from './career';
import {dateLabel,today} from './finance';
import {getVehicle,type VehicleId} from './vehicles';
import {maintenanceFor} from './maintenance';
import {capacities,formatLiters} from './fuel';

export type CompanyApi={active:()=>VehicleId;ready:()=>Promise<boolean>;change:(edit:(s:Career)=>void)=>Promise<void>};
export type Dispatch={job:Job;timing?:1|2|3;send:(who:number,timing?:1|2|3)=>Promise<void>};
function duration(seconds:number){
 const n=Math.max(0,Math.ceil(seconds));
 return n<60?n+' s':Math.floor(n/60)+' min'+(n%60?' '+n%60+' s':'');
}
const money=(cents:number)=>cash(cents/100);
const sum=(a:number[])=>a.reduce((n,v)=>n+v,0);
export function companyPage(root:HTMLElement,s:Career,api:CompanyApi,refresh:()=>void,dispatch?:Dispatch){
 const timers:(()=>void)[]=[];
 const panel=document.createElement('section');panel.className='carrier';root.append(panel);
 function add<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,parent:HTMLElement=panel){
  const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
 }
 function action(text:string,run:()=>unknown,parent:HTMLElement=panel){
  const b=add('button',text,parent);
  b.onclick=async()=>{
   panel.inert=true;
   try{await run()}catch(error){message.textContent=(error as Error).message;message.scrollIntoView({block:'nearest'})}
   finally{panel.inert=false}
  };
  return b;
 }
 const message=add('output','');
 async function change(fn:(state:Career)=>void){await api.change(fn);refresh()}
 const c=s.carrier;
 add('h2',c?.name??'Transportadora');
 if(!c){
  add('p','Abra sua empresa e delegue fretes nos depósitos. Cada motoboy precisa de uma moto guardada.');
  const name=add('input','',add('label','Nome da empresa'));name.maxLength=24;name.placeholder='Ex. Expresso do Vale';
  const color=add('input','',add('label','Cor do colete'));color.type='color';color.value='#f26128';
  action('Abrir transportadora',async()=>{
   if(!await api.ready())throw Error('A atualização da Transportadora ainda não está disponível na nuvem. Seu progresso está preservado.');
   await change(x=>openCarrier(x,name.value.trim(),color.value));
  });
  return;
 }
 panel.style.setProperty('--vest',c.color);
 if(outstanding(c))add('strong','Delegações suspensas até quitar '+money(outstanding(c))+' no Monetra.');
 if(dispatch){
  const j=dispatch.job;
  add('h3',j.name+' → '+j.to.name);
  add('p','Frete de '+cash(j.pay)+' · escolha quem vai entregar');
  const team=c.crew.filter(w=>free(s,w));
  if(!team.length)add('p','Nenhum funcionário livre. Confira a equipe e a agenda no app.');
  for(const {who} of team){
   const q=quote(c,who,j,dispatch.timing);
   action(candidates[who][0]+' · Nível '+q.lv+' · '+q.percent+'% ('+money(q.fee)+')\nVocê recebe '+money(q.net)+' · ~'+duration(q.seconds),()=>dispatch.send(who,dispatch.timing));
  }
  return;
 }
 const b=c.book;
 add('small',b.month+'  /  '+c.crew.length+' de 2 funcionários');
 const summary=add('article','');
 add('b','Faturamento  '+money(sum(b.sales)),summary);
 add('span','Comissões  '+money(sum(b.fees)),summary);
 add('span','Custos parciais  '+money(total(b)),summary);
 add('strong','Resultado  '+money(sum(b.sales)-sum(b.fees)-total(b)),summary);
 function statement(label:string,a:Carrier['book']){
  const details=add('details','');add('summary',label+' · '+money(total(a)),details);
  if(!a.expenses.length)add('small','Sem despesas.',details);
  for(const e of a.expenses)add('small',dateLabel(e.day)+' · '+candidates[e.who][0]+' / '+getVehicle(e.bike).name+' · '+e.item+' '+money(e.amount),details);
 }
 statement('Extrato deste mês',b);
 if(c.closed)statement('Fatura '+c.closed.month+(c.paid?' · Paga':' · Pendente'),c.closed);
 add('small','Saldo Monetra · '+money(s.finance!.bank));
 if(outstanding(c))action('Pagar pelo Monetra · '+money(outstanding(c)),()=>change(payBill));
 action('Débito automático · '+(c.auto?'Desativar':'Ativar'),()=>change(x=>{x.carrier!.auto=!c.auto}));
 function choose(parent:HTMLElement,who:number,old?:VehicleId){
  const row=add('details','',parent);add('summary',old?'Trocar moto':'Contratar',row);
  const bikes=available(s,api.active());
  if(!bikes.length)add('small','Guarde outra moto na garagem.',row);
  for(const id of bikes)action('Emprestar '+getVehicle(id).name,()=>change(x=>assign(x,who,id,api.active(),old)),row);
 }
 add('h3','Equipe');
 add('small','Até 3 fretes por pessoa ao dia. Escolha Delegar em um depósito. Sem salário fixo.');
 for(const {who,bike,trip} of c.crew){
  const card=add('article',''),lv=level(c,who),m=maintenanceFor(bike,s.garage[bike]);
  add('b',candidates[who][0]+' · Nível '+lv+' · '+commission(who)+'%',card);
  const bar=add('progress','',card);bar.max=8;bar.value=lv===5?8:c.xp[who]%8;
  add('small',lv===5?'Nível máximo':bar.value+'/8 entregas para subir',card);
  if(trip?.event==='gorjeta')add('small','Gorjeta prevista · '+money(Math.round(trip.gross*.05)),card);
  const status=add('span','',card);
  const update=()=>status.textContent=(trip?'Em rota · '+duration(remainingMs(trip,s.finance!.time)/1000)+(trip.event==='chuva'?' · Chuva':trip.event==='pneu'?' · Pneu furado':''):'Livre')+' · '+(c.day===today(s)?c.used[who]:0)+'/3 hoje';
  update();if(trip)timers.push(update);
  add('b',getVehicle(bike).name+' · '+formatLiters(s.tanks?.[bike]??capacities[bike]),card);
  add('small','Óleo '+Math.round(m.oilLevel)+'% · Pneus '+Math.round(s.garage[bike]?.pneus??100)+'% · Bateria '+Math.round(m.batteryHealth)+'%',card);
  add('small',b.count[who]+' entregas no mês · Comissão '+money(b.fees[who])+' · Repasse '+money(b.sales[who]-b.fees[who])+' · Custos '+money(total(b,who)),card);
  if(!trip){
   choose(card,who,bike);
   const d=add('details','',card);add('summary','Demitir',d);
   add('small','A moto volta à garagem. As despesas ficam na fatura.',d);
   action('Confirmar demissão',()=>change(x=>dismiss(x,who)),d);
  }
 }
 add('h3','Candidatos');
 if(c.crew.length===2)add('small','Equipe completa.');
 candidates.forEach(([name,,intro],i)=>{
  if(c.crew.some(w=>w.who===i))return;
  const row=add('article',''),lv=level(c,i);
  add('b',name+' · Nível '+lv+' · '+commission(i)+'%',row);
  add('small',intro,row);
  if(c.crew.length<2)choose(row,i);
 });
 return ()=>timers.forEach(update=>update());
}
