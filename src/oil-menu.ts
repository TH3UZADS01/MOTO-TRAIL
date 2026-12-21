import {batteryText} from './battery';
import {batteryQuote,type BatteryService} from './battery-services';
import {diagnosePlug,plugStatus} from './plug';
import {plugQuote,type PlugOperation} from './plug-services';
import {cash,type Career} from './career';
import {maintenanceFor,oilTypes} from './maintenance';
import {describeOil,oilInterval,oilNames} from './oil';
import {oilQuote,stockKey} from './oil-services';
import {getVehicle,type VehicleId} from './vehicles';

type Place='Oficina'|'Garagem'|'Mochila';
type Order=Parameters<typeof oilQuote>[2];

function inspection(parent:HTMLElement,id:VehicleId,s:Career){
 const m=maintenanceFor(id,s.garage[id]),info=describeOil(id,m);
 const card=document.createElement('section');
 const level=document.createElement('div');
 level.style.cssText='height:16px;border-radius:5px;overflow:hidden;background:#121c1d;border:1px solid #fff5';
 const fill=document.createElement('div');
 fill.style.height='100%';fill.style.width=m.oilLevel+'%';
 fill.style.background=id==='caloi'?'#5abdb0':info.color==='Dourado'?'#f1b039':info.color==='Escuro'?'#854819':'#080707';
 level.append(fill);
 const caption=document.createElement('small');
 caption.style.cssText='display:flex;justify-content:space-between';
 for(const text of ['MÍN',info.color+' · '+m.oilLevel.toFixed(1)+'%','MÁX']){
  const label=document.createElement('span');label.textContent=text;caption.append(label);
 }
 const summary=document.createElement('p');
 summary.textContent=info.summary+(id==='caloi'?'':' · '+m.oilKm.toFixed(1)+' / '+oilInterval(id,m.oilType)+' km');
 card.append(level,caption,summary);parent.append(card);
}

export function oilMenu(dialog:HTMLDialogElement,s:Career,id:VehicleId,place:Place,near:()=>boolean,
 run:(edit:(draft:Career)=>void,msg:string)=>void,hot=false){
 const workshop=place==='Oficina',home=place==='Garagem';
 const m=maintenanceFor(id,s.garage[id]),types=id==='caloi'?['2t'] as const:oilTypes;
 const stock=s.partsStock?.[id];
 let parent:HTMLElement=dialog;
 function add<K extends keyof HTMLElementTagNameMap>(tag:K,text:string){
  const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
 }
 function order(label:string,op:Order,disabled=false){
  const q=oilQuote(s,id,op);
  const b=add('button',label+(q.price?' · '+cash(q.price):''));
  b.disabled=disabled||s.money<q.price;
  b.onclick=event=>{
   if(event.detail>1||!near()||!b.isConnected)return;
   const commit=()=>run(draft=>{
    if(!near())throw Error('Aproxime-se da moto novamente.');
    q.apply(draft);
   },op.kind==='maintenance_buy'?'Peça guardada na mochila':'Serviço registrado em Minhas motos');
   if(home&&op.kind==='oil_change')animateChange(dialog,commit);
   else commit();
  };
 }
 add('h3',(home?'Bancada':workshop?'Manutenção preventiva':'Peças')+' · '+getVehicle(id).name);
 if(place==='Mochila'){
  for(const bike of Object.keys(s.partsStock??{}) as VehicleId[]){
   const list=s.partsStock![bike]!;
   if(list.battery)add('p',getVehicle(bike).name+' · '+list.battery+' bateria(s)');
   if(list.plug)add('p',getVehicle(bike).name+' · '+list.plug+' vela(s)');
   for(const type of [...oilTypes,'2t'] as const){
    const kits=type==='2t'?0:list[stockKey(type,true)]??0;
    if(kits||list[type])add('p',getVehicle(bike).name+' · '+oilNames[type]+' · '+(list[type]??0)+' garrafa(s)'+(kits?' · '+kits+' kit(s)':''));
   }
  }
  if(!Object.keys(s.partsStock??{}).length)add('p','Sem peças. Compre peças na oficina.');
 }
 if(!near()){add('p',home?'Traga sua moto para a garagem.':'Desça e fique ao lado da moto para inspecionar ou completar.');return}
 if(workshop)inspection(dialog,id,s);
 else{
  const button=add('button','Inspecionar óleo');
  button.onclick=()=>{
   const details=document.createElement('div');inspection(details,id,s);button.replaceWith(details);
  };
 }
 function plugButton(label:string,kind:PlugOperation,disabled=false){
  const q=plugQuote(s,id,kind,workshop);
  const button=add('button',label+(q.price?' · '+cash(q.price):''));
  button.disabled=disabled||s.money<q.price;
  button.onclick=event=>{
   if(event.detail>1||!button.isConnected)return;
   run(draft=>{
    if(!near())throw Error('Aproxime-se da moto novamente.');
    q.apply(draft);
   },kind==='maintenance_buy'?'Vela guardada na mochila':kind==='plug_clean'?'Vela limpa':'Vela substituída');
  };
 }
 function batteryButton(label:string,kind:BatteryService,disabled=false){
  const q=batteryQuote(s,id,kind,workshop);
  const b=add('button',label+(q.price?' · '+cash(q.price):''));
  b.disabled=disabled||s.money<q.price;
  b.onclick=e=>{
   if(e.detail>1||!b.isConnected||!near())return;
   const commit=()=>run(draft=>{
    if(!near())throw Error('Aproxime-se da moto novamente.');
    q.apply(draft);
   },kind==='battery_charge'?'Carga completa':kind==='battery_replace'?'Bateria substituída':'Bateria guardada na mochila');
   if(kind==='battery_charge')chargeTimer(dialog,commit);
   else commit();
  };
 }
 if(!workshop){
  const inspect=add('button','Inspecionar vela');
  inspect.onclick=()=>{
   const d=diagnosePlug(m.plugWear,hot);
   const card=document.createElement('p');
   card.style.cssText='padding:12px;background:#122b26;border-radius:8px;border-left:12px solid '+d.hex;
   card.textContent=d.color+' · '+d.text;
   inspect.replaceWith(card);
  };
 }
 const type=m.oilType;
 order('Completar · '+oilNames[type]+(workshop?'':' ('+(stock?.[type]??0)+')'),
  {kind:'oil_topup',type,workshop},m.oilLevel>=100||(!workshop&&!stock?.[type]));
 if(id!=='caloi'&&(home||workshop)){
  add('p','Troca com filtro incluso'+(home?' · 10 s · usa um kit da mochila':''));
  for(const grade of oilTypes){
   const count=stock?.[stockKey(grade,true)]??0;
   order(oilNames[grade]+' · '+oilInterval(id,grade)+' km'+(home?' ('+count+')':''),
    {kind:'oil_change',type:grade,workshop},home&&!count);
  }
  if(workshop&&m.leak)order('Reparar vazamento · junta',{kind:'leak_repair'});
 }
 if(home||workshop){
  add('h3','Vela de ignição');
  add('p',plugStatus(m.plugWear)+' · Limpezas feitas: '+m.plugCleanings);
  if(home)plugButton('Limpar com escovinha · grátis','plug_clean',!m.plugWear);
  plugButton(workshop?'Trocar vela':'Instalar vela nova ('+(stock?.plug??0)+')','plug_replace',
   (!m.plugWear&&!m.plugCleanings)||(home&&!stock?.plug));
 }
 if(home||workshop){
  add('h3','Bateria');
  if(home){
   const inspect=add('button','Inspecionar bateria');
   inspect.onclick=()=>{inspect.textContent=batteryText(m)};
   add('p','Descansar em casa também recarrega a moto estacionada na garagem.');
  }else add('p',batteryText(m));
  batteryButton((home?'Conectar carregador':'Recarregar')+' · grátis · 60 s','battery_charge',m.batteryCharge>=m.batteryHealth);
  batteryButton(home?'Instalar bateria ('+(stock?.battery??0)+')':'Trocar bateria','battery_replace',
   m.batteryCharge>=100||(home&&!stock?.battery));
 }
 if(workshop){
  parent=add('details','');
  add('summary','Comprar peças, kits e garrafas para a mochila');
  batteryButton('Bateria · '+getVehicle(id).name,'maintenance_buy');
  plugButton('Vela · '+getVehicle(id).name,'maintenance_buy');
  for(const grade of types){
   order('Garrafa · '+oilNames[grade],{kind:'maintenance_buy',type:grade,kit:false});
   if(grade!=='2t')order('Kit de troca · '+oilNames[grade],{kind:'maintenance_buy',type:grade,kit:true});
  }
 }
}

function animateChange(dialog:HTMLDialogElement,finish:()=>void){
 const label=document.createElement('h3'),tank=document.createElement('div'),liquid=document.createElement('div');
 tank.style.cssText='margin:24px auto;width:104px;height:126px;border:3px solid #cee4d9;border-radius:14px;overflow:hidden;background:#132425';
 liquid.style.cssText='height:100%;transform-origin:bottom;background:#442818';
 tank.append(liquid);
 label.textContent='Drenando o óleo usado…';
 const cancel=document.createElement('button');cancel.textContent='Cancelar';cancel.onclick=()=>dialog.close();
 dialog.replaceChildren(label,tank,cancel);
 const start=performance.now();
 function frame(now:number){
  if(!dialog.open||!tank.isConnected)return;
  const t=(now-start)/10000;
  if(t>=1){label.textContent='Confirmando serviço…';cancel.textContent='Fechar';dialog.append(document.createElement('output'));finish();return}
  if(t>=.5){label.textContent='Abastecendo com óleo novo…';liquid.style.background='#e9a322'}
  else if(t>=.4)label.textContent='Substituindo o filtro…';
  liquid.style.transform='scaleY('+Math.max(0,1-t/.4,(t-.5)*2)+')';
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}

function chargeTimer(dialog:HTMLDialogElement,finish:()=>void){
 const title=document.createElement('h3'),bar=document.createElement('progress'),cancel=document.createElement('button');
 bar.max=60;bar.style.width='100%';cancel.textContent='Desconectar';cancel.onclick=()=>dialog.close();
 dialog.replaceChildren(title,bar,cancel,document.createElement('output'));
 const start=performance.now();
 function tick(){
  if(!dialog.open||!bar.isConnected)return;
  const elapsed=(performance.now()-start)/1000;
  bar.value=elapsed;
  title.textContent='Carregando bateria · '+Math.max(0,Math.ceil(60-elapsed))+' s';
  if(elapsed>=60){cancel.textContent='Fechar';finish();return}
  setTimeout(tick,250);
 }
 tick();
}
