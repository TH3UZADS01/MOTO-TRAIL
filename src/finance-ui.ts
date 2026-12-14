import {cash,type Career} from './career';
import {getVehicle,type VehicleId} from './vehicles';
import {homePrices} from './real-estate';
import {graceDays,lateFee,dateLabel,dateOf,financePurchase,initial,insured,insure,lease,leaseDue,nextDue,payBills,payLoan,powerFee,premium,quote,rentIncome,terms,today,transfer,waterFee,week,weeklyInterest} from './finance';

type Edit=(s:Career)=>void;
type Run=(edit:Edit,message:string)=>void;
const money=(c:number)=>cash(c/100);
function node<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
}
function action(p:HTMLElement,label:string,click:()=>void,cls=''){
 const b=node(p,'button',label,cls);b.onclick=click;return b;
}
export function plans(parent:HTMLElement,s:Career,key:string,price:number,name:string,buy:Edit,run:Run){
 if(!price)return;
 const panel=node(parent,'details','','credit');
 node(panel,'summary','Financiar '+name+' · entrada de '+money(quote(price,4).down));
 node(panel,'p','Juros simples de '+weeklyInterest+'% por semana sobre o valor financiado. Primeira parcela em '+dateLabel(today(s)+week)+'.');
 node(panel,'p','Multa única de 2% por parcela atrasada.'+(key.startsWith('home')?'':' Após 14 dias de atraso, a moto será recolhida sem devolução da entrada ou das parcelas.'));
 if(nextDue(s)<today(s)){node(panel,'p','Regularize as contas vencidas para financiar.');return}
 for(const count of terms){
  const q=quote(price,count);
  action(panel,count+' × '+money(q.amount)+' · total com entrada '+money(q.total),()=>{
   panel.querySelector('.confirm')?.remove();
   action(panel,'Confirmar · pagar '+money(q.down)+' agora e '+count+' parcelas de '+money(q.amount),
    ()=>run(state=>financePurchase(state,key,price,count,buy),'Financiamento aprovado · '+name),'confirm');
  }).disabled=s.money+1e-8<q.down/100;
 }
 if(s.money+1e-8<quote(price,4).down/100)node(panel,'p','Saldo insuficiente na carteira para a entrada.');
}
export function bankPanel(dialog:HTMLElement,s:Career,home:(i:number)=>string,run:Run,tab:number,select:(t:number)=>void){
 const f=s.finance??initial(s),day=today(s),homes=[0,...s.homes??[]];
 const panel=node(dialog,'section','','bank');
 const card=node(panel,'div','','bank-card');
 node(card,'small','CONTA CORRENTE   /   '+dateLabel(day));
 node(card,'strong',money(f.bank));
 node(card,'span','Carteira · '+cash(s.money));
 const tabs=node(panel,'div','','bank-tabs');
 ['Conta','Calendário','Patrimônio'].forEach((label,i)=>action(tabs,label,()=>select(i),tab===i?'selected':''));
 const events:{limit?:number;due:number;label:string;cost:number;pay:Edit;button:string}[]=[];
 for(const [key,l] of Object.entries(f.loans)){
  const name=key.startsWith('home')?home(Number(key.slice(4))):getVehicle(key as VehicleId).name;
  const fee=lateFee(l,day),deadline=l.due+graceDays;
  const penalty=fee?' · Multa de 2% incluída ('+money(fee)+')':'';
  const warning=fee&&!key.startsWith('home')?' · Pague até '+dateLabel(deadline)+' para evitar o recolhimento sem reembolso.':'';
  events.push({due:l.due,label:name+' · '+l.left+' restantes'+penalty+warning,cost:l.amount+fee,pay:x=>payLoan(x,key),button:'Pagar parcela'});
 }
 for(const i of homes){
  events.push({limit:day+week,due:f.bills[i]??week,label:home(i)+' · Água '+money(waterFee)+' + luz '+money(powerFee),cost:waterFee+powerFee,pay:x=>payBills(x,i),button:'Pagar contas'});
  if(f.leases[i])events.push({due:leaseDue(f.leases[i]),label:home(i)+' · aluguel',cost:-rentIncome(homePrices[i],f.leases[i]),pay:x=>lease(x,i,homePrices[i]),button:'Receber e encerrar'});
 }
 events.sort((a,b)=>a.due-b.due);
 const due=events.filter(e=>e.due<=day);
 if(tab===0){
  node(panel,'h3','Movimentar dinheiro');
  const field=node(panel,'input');field.type='number';field.min='0.01';field.step='0.01';field.placeholder='Valor em R$';field.setAttribute('aria-label','Valor em reais');
  const row=node(panel,'div','','bank-tabs');
  for(const sign of [1,-1])action(row,sign===1?'Depositar':'Sacar',()=>{
   const amount=Math.round(field.valueAsNumber*100);
   if(!field.checkValidity()||!(amount>0)){field.reportValidity();field.focus();return}
   run(x=>transfer(x,amount*sign),sign===1?'Depósito concluído':'Saque concluído');
  });
  field.required=true;
  node(panel,'p','Compras e entradas usam a carteira. Pague parcelas, contas e seguros com o saldo bancário.');
  node(panel,'h3',due.length?'Vencimentos e recebimentos':'Tudo em dia');
  if(!due.length)action(panel,'Próxima data · '+dateLabel(events[0].due)+' →',()=>select(1));
 }else if(tab===1){
  const calendar=node(panel,'section','','bank-calendar');
  function month(start:number){
   calendar.replaceChildren();
   const date=dateOf(start),first=start-date.getUTCDate()+1;
   const nav=node(calendar,'div','','month-nav');
   action(nav,'‹',()=>month(first-1)).disabled=first===0;
   node(nav,'strong',date.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}));
   const end=first+new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
   action(nav,'›',()=>month(end));
   const grid=node(calendar,'div','','bank-days');
   for(const label of ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'])node(grid,'small',label);
   for(let i=0;i<dateOf(first).getUTCDay();i++)node(grid,'span');
   const info=node(calendar,'p','Dias sublinhados têm movimentações previstas.');
   for(let d=first;d<end;d++){
    const labels:string[]=[];
    for(const [key,l] of Object.entries(f.loans)){
     const diff=d-l.due;
     if(!key.startsWith('home')&&diff===graceDays+1)labels.push('Recolhimento se houver atraso · '+getVehicle(key as VehicleId).name);
     if(diff>=0&&diff%week===0&&diff<week*l.left)
      labels.push((key.startsWith('home')?home(Number(key.slice(4))):getVehicle(key as VehicleId).name)+' · '+money(l.amount+lateFee({...l,due:d},day)));
    }
    for(const i of homes){
     const due=f.bills[i]??week;
     if(d>=due&&(d-due)%week===0)labels.push('Água e luz · '+home(i)+' · '+money(waterFee+powerFee));
     if(f.leases[i]&&leaseDue(f.leases[i])===d)labels.push('Receber aluguel · '+home(i)+' · '+money(rentIncome(homePrices[i],f.leases[i])));
    }
    for(const id of s.owned)if(f.insurance[id]===d)labels.push('Fim do seguro · '+getVehicle(id).name);
    const cell=action(grid,String(d-first+1),()=>{
     info.textContent=dateLabel(d)+'\n'+(labels.join('\n')||'Sem movimentações previstas');
    },d===day?'selected':'');
    cell.setAttribute('aria-label',dateLabel(d)+' '+labels.join(', '));
    if(labels.length)cell.classList.add('marked');
   }
  }
  month(day);
  node(panel,'p','O ciclo tem 40 min de dia e 20 min de noite. Pagamentos manuais a cada 7 dias. Parcela atrasada tem multa única de 2%. No 15º dia de atraso, a moto é recolhida sem reembolso. Atrasos bloqueiam novos financiamentos.');
  node(panel,'h3','Agenda de pagamentos');
 }else{
  node(panel,'h3','Seguro de motos');
  node(panel,'p','Metade do preço nos reparos de componentes durante 7 dias.');
  for(const id of s.owned){
   const covered=insured(s,id);
   action(panel,getVehicle(id).name+(covered?' · até '+dateLabel(f.insurance[id]):' · Segurar por '+money(premium)),
    ()=>run(x=>insure(x,id),'Seguro contratado')).disabled=covered;
  }
  node(panel,'h3','Aluguel de casas');
  node(panel,'p','Novos aluguéis rendem 1% do preço do imóvel a cada contrato de 7 dias. Receba pelo calendário. A garagem fica livre e a casa inicial é reservada para você.');
  for(const i of s.homes??[]){
   const end=leaseDue(f.leases[i]);
   action(panel,home(i)+(end?' · contrato até '+dateLabel(end):' · Alugar por '+money(rentIncome(homePrices[i]))),
    ()=>run(x=>lease(x,i,homePrices[i]),'Casa alugada')).disabled=!!end;
  }
  return;
 }
 for(const e of tab===0?due:events){
  const item=node(panel,'div','','bank-event');
  node(item,'small',(e.due<day?(e.cost>0?'VENCIDA':'DISPONÍVEL'):e.due===day?'HOJE':'PREVISTO')+' · '+dateLabel(e.due));
  node(item,'p',e.label);
  action(item,e.button+' · '+money(Math.abs(e.cost)),()=>run(e.pay,'Operação concluída')).disabled=e.cost<0?e.due>day:e.limit!==undefined&&e.due>e.limit;
 }
}
