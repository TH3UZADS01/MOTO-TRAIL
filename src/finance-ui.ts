import {dueDay,price,payFine,policeReasons} from './fines';
import {cash,type Career} from './career';
import {getVehicle,type VehicleId} from './vehicles';
import {isMotorcycle,lateFee,dateLabel,dateOf,financePurchase,initial,insured,insure,lease,evictTenant,freeHomeCount,leaseDue,nextDue,setAutopay,payLoan,premium,quote,rentIncome,terms,today,transfer,week,weeklyInterest} from './finance';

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
 node(panel,'p','Multa única de 2% por parcela atrasada.'+(!isMotorcycle(key)?'':' Apreensão em blitz a partir do 1º dia de atraso e automática no 7º. Pague as parcelas vencidas para recuperar a moto.'));
 if(nextDue(s)<today(s)){node(panel,'p','Regularize as parcelas vencidas para financiar.');return}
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
 const fines=f.tickets?.filter(t=>!t.paid)??[];
 if(tab===4){
  node(panel,'h3','Multas do DETRAN');
  if(!fines.length)node(panel,'p','Nenhuma multa em aberto.');
  for(const t of fines){
   const due=dueDay(t),amount=price(t,day),item=node(panel,'div','','bank-event');
   node(item,'small',(day>due?'VENCIDA':day===due?'VENCE HOJE':'VENCIMENTO')+' · '+dateLabel(due));
   node(item,'p',t.road+' · '+(t.violation?policeReasons[t.violation]:t.speed+' km/h')+' · '+getVehicle(t.bike).name);
   if(day<due)node(item,'p','Desconto de 20% aplicado');
   action(item,'Pagar · '+money(amount),()=>run(x=>payFine(x,t.time,amount),'Multa paga'));
  }
  return;
 }
 if(tab===0&&fines.length)action(panel,'DETRAN · Multas em aberto ('+fines.length+')',()=>select(4));
 const events:{loan?:string;due:number;label:string;cost:number;pay?:Edit;button?:string}[]=[];
 for(const [key,l] of Object.entries(f.loans)){
  const name=key.startsWith('home')?home(Number(key.slice(4))):getVehicle(key as VehicleId).name;
  const fee=lateFee(l,day),deadline=l.due+week;
  const penalty=fee?' · Multa de 2% incluída ('+money(fee)+')':'';
  const warning=l.impounded?' · Moto apreendida · Pague todas as parcelas vencidas para liberá-la na garagem.':
    fee&&isMotorcycle(key)?' · Sujeita a apreensão em blitz. Recolhimento automático em '+dateLabel(deadline)+'.':'';
  events.push({loan:key,due:l.due,label:name+' · '+l.left+' restantes'+penalty+warning,cost:l.amount+fee,pay:x=>payLoan(x,key),button:'Pagar parcela'});
 }
 for(const i of homes){
  if(f.leases[i])events.push({due:leaseDue(f.leases[i]),label:home(i)+' · Depósito automático de '+money(rentIncome(i,f.leases[i])),cost:-rentIncome(i,f.leases[i])});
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
  node(panel,'p','Compras e entradas usam a carteira. Pague parcelas e seguros com o saldo bancário.');
  node(panel,'h3',due.length?'Vencimentos e recebimentos':'Tudo em dia');
  if(!events.length)node(panel,'p','Nenhuma parcela ou aluguel previsto.');
  else if(!due.length)action(panel,'Ver calendário →',()=>select(1));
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
     for(const t of fines)if(dueDay(t)===d)labels.push('Multa · '+t.road+' · '+money(price(t,d)));
    for(const [key,l] of Object.entries(f.loans)){
     const diff=d-l.due;
     if(isMotorcycle(key)&&diff===week)labels.push('Recolhimento se houver atraso · '+getVehicle(key as VehicleId).name);
     if(diff>=0&&diff%week===0&&diff<week*l.left)
      labels.push((key.startsWith('home')?home(Number(key.slice(4))):getVehicle(key as VehicleId).name)+' · '+money(l.amount+lateFee({...l,due:d},day))+(l.auto?' · Débito automático':''));
    }
    for(const i of homes){
     const next=leaseDue(f.leases[i]);
     if(next&&d>=next&&(d-next)%week===0)labels.push('Depósito de aluguel · '+home(i)+' · '+money(rentIncome(i,f.leases[i])));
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
  node(panel,'p','O ciclo tem 40 min de dia e 20 min de noite. Parcelas a cada 7 dias. Parcela atrasada tem multa única de 2%. A moto pode ser apreendida em blitz desde o 1º dia de atraso. No 7º, a apreensão é automática até regularizar as parcelas. Atrasos bloqueiam novos financiamentos.');
  node(panel,'h3','Agenda de pagamentos');
 }else{
  node(panel,'h3','Seguro de motos');
  node(panel,'p','Metade do preço no guincho e nos reparos de componentes durante 7 dias.');
  const cards=node(panel,'div','','bike-insurance');
  for(const id of s.owned){
   const covered=insured(s,id);
   action(cards,getVehicle(id).name+(covered?' · até '+dateLabel(f.insurance[id]):' · Segurar por '+money(premium)),
    ()=>run(x=>insure(x,id),'Seguro contratado')).disabled=covered;
  }
  node(panel,'h3','Aluguel de casas');
  const free=freeHomeCount(s);
  node(panel,'p','O aluguel cai na conta a cada 7 dias até você despejar o morador. Você mantém a garagem e precisa deixar uma casa livre para morar.');
  if(homes.length===1)node(panel,'p','Compre uma segunda casa para começar a alugar.');
  else if(free===1)node(panel,'p','Só resta uma casa livre. Encerre outro contrato ou compre mais uma casa para alugá-la.');
  for(const i of homes){
   const contract=f.leases[i],end=leaseDue(contract),amount=money(rentIncome(i,contract));
   const item=node(panel,'div','','bank-event');
   node(item,'small',contract?'PRÓXIMO DEPÓSITO · '+dateLabel(end):free===1?'ÚLTIMA CASA LIVRE':'LIVRE');
   node(item,'p',home(i)+' · '+amount+' por semana');
   if(!contract){
    action(item,'Alugar casa',()=>run(x=>lease(x,i),'Casa alugada · depósitos semanais')).disabled=free<=1;
   }else{
    const evict=action(item,'Despejar morador',()=>{
     evict.remove();
     const prompt=node(item,'div');
     node(prompt,'p','Despejar agora libera a casa e cancela os próximos depósitos. Você mantém os aluguéis já recebidos.');
     action(prompt,'Confirmar despejo',()=>run(x=>evictTenant(x,i),'Morador despejado · casa livre'),'confirm');
     action(prompt,'Cancelar',()=>{prompt.replaceWith(evict)});
    });
   }
  }
  return;
 }
 if(Object.keys(f.loans).length){
  node(panel,'p','O débito automático usa o saldo do banco e inclui parcelas já vencidas. Se faltar saldo, a parcela continua em aberto até haver dinheiro suficiente.');
 }
 for(const e of events){
  const item=node(panel,'div','','bank-event');
  node(item,'small',(e.due<day?(e.cost>0?'VENCIDA':'DISPONÍVEL'):e.due===day?'HOJE':'PREVISTO')+' · '+dateLabel(e.due));
  node(item,'p',e.label);
  const pay=e.pay;
  if(pay)action(item,e.button+' · '+money(e.cost),()=>run(pay,'Operação concluída'));
  const id=e.loan;
  if(id){
   const enabled=!!f.loans[id].auto;
   const toggle=action(item,enabled?'Débito automático ativado · Desativar':'Ativar débito automático',
    ()=>run(x=>setAutopay(x,id,!enabled),enabled?'Débito automático desativado':'Débito automático ativado'),
    enabled?'selected':'');
   toggle.setAttribute('aria-pressed',String(enabled));
   if(enabled&&e.due<=day&&f.bank<e.cost)node(item,'p','Saldo insuficiente. Deposite '+money(e.cost-f.bank)+' para cobrir esta parcela.');
  }
 }
}
