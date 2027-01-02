import {batteryText} from './battery';
import {plugStatus} from './plug';
import {describeOil,oilInterval,oilNames,serviceNames} from './oil';
import {maintenanceFor} from './maintenance';

import {license,plate} from './license';
import {schoolDoor} from './driving-school';
import {sampleWeather,type WeatherPreview} from './weather';
import {hourOfDay,startTime,timeOfDay} from './world-clock';
import {cash,type Career,type Site} from './career';
import {dateLabel,today} from './finance';
import {dueDay,price,penalty,policeReasons} from './fines';
import {radarPhoto} from './radar-photos';
import {competitionBike,getVehicle} from './vehicles';
import {dayMs} from './world-clock';
import {showPix} from './phone-pix';
import {PhotoCamera,photoKeys,type PhotoKey} from './photo-camera';
import type {PixRequest,PixResult} from './cloud-sync';

export function forecast(clock:number,y:number,preview?:WeatherPreview,skyClock=clock){
 const hour=hourOfDay(skyClock+startTime);
 return Array.from({length:7},(_,i)=>{
  const h=hour+i;
  const time=clock+timeOfDay(h)-timeOfDay(hour);
  const w=sampleWeather(time,h%24,y,preview);
  const icon=w.rain>.68?'⛈':w.rain>.03?'☂':w.mist>.3?'≋':w.clouds>.45?'☁':h%24<6||h%24>=18?'☾':'☀';
  const label=[Math.floor(h)%24,Math.floor(hour%1*60)].map(n=>String(n).padStart(2,'0')).join(':');
  return {label,icon,weather:w};
 });
}

export function nearestWork(here:{x:number;z:number},sites:Site[]){
 const distance=(s:Site)=>Math.hypot(here.x-s.x,here.z-s.z);
 return sites.map(site=>({site,meters:distance(site)})).sort((a,b)=>a.meters-b.meters)[0];
}

import {outstanding,unlocked} from './carrier';
import {companyPage,type CompanyApi,type Dispatch} from './carrier-ui';
const paths={
 Transportadora:'M2 6h12v11H2zM14 10h5l3 4v3h-8M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 Câmera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 Monetra:'M3 20V4l9 11 9-11v16',
 GPS:'M3 10 21 3l-7 18-3-8-8-3Z',
 Trabalhos:'M3 7h18v13H3zM8 7V4h8v3M3 12l9 2 9-2M12 13v3',
 Classificados:'M3 3h9l10 10-9 9L3 12ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
 Tempo:'M6 19a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7ZM12 5a5 5 0 0 1 8 5M17 1v1m5 2-1 1',
 Histórias:'M12 6Q7 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 1v14',
 DETRAN:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M6 14a6 6 0 0 1 12 0M12 15l4-6M10 17h4',
 Guincho:'M2 17V7h6v10m-6 0h20M8 9l10-6 3 7m-3-6v7a2 2 0 1 1-4 0M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0m13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
};

export function mountPhone(api:{
 company:CompanyApi;
 capture:()=>string|undefined;
 stories:(parent:HTMLDialogElement)=>void;
 identity:()=>{id:string;name:string;photo:HTMLCanvasElement};
 career:()=>Career;
 pix:(request:PixRequest)=>Promise<PixResult>;
 forecast:()=>ReturnType<typeof forecast>;balance:()=>string;work:()=>[string,Site[]][];
 position:()=>{x:number;z:number};route:(s:Site)=>void;
 bank:(parent:HTMLElement,tab:number,select:(tab:number)=>void)=>void;map:()=>void;manage:()=>void;market:()=>void;tow:()=>void;
}){
 const dialog=document.createElement('dialog');
 dialog.className='trail-phone';
 dialog.setAttribute('aria-label','Celular');
 document.body.append(dialog);
 function add<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,parent:HTMLElement=dialog){
  const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
 }
 function button(text:string,click:()=>void,parent:HTMLElement=dialog){
  const b=add('button',text,parent);b.onclick=click;return b;
 }
 let dispatch:Dispatch|undefined;
 let page:'carrier'|'home'|'jobs'|'weather'|'monetra'|'camera'|'detran'|'stories'='home';
 function notebook(){
  const s=api.career();
  add('h2','Minhas motos');
  button('‹ Documentos e multas',()=>draw('detran'));
  for(const id of s.owned){
   const gear=s.garage[id],m=maintenanceFor(id,gear),km=gear?.km;
   const row=add('details','');row.className='crlv';
   const info=describeOil(id,m);
   add('summary',getVehicle(id).name+' · '+info.level+' · '+info.advice+(m.leak?' Vazamento!':''),row);
   const card=add('article','',row);card.className='detran-ticket';
   add('b',info.summary,card);
   if(id!=='caloi'){
    const last=[...m.history].reverse().find(e=>e.kind==='oilChange');
    const at=last?.km??(km===undefined?undefined:Math.max(0,km-m.oilKm));
    const interval=oilInterval(id,m.oilType);
    add('small','Última troca · '+(at===undefined?'km não registrado':at.toFixed(1)+' km')+' · '+oilNames[m.oilType],card);
    add('small','Próxima troca · '+(km===undefined?'em '+Math.max(0,interval-m.oilKm).toFixed(1):(km-m.oilKm+interval).toFixed(1))+' km',card);
   }
   add('b','Vela · '+plugStatus(m.plugWear),card);
   add('small','Limpezas feitas · '+m.plugCleanings,card);
   add('b','Bateria',card);
   add('small',batteryText(m),card);
   add('b','Histórico de serviços',card);
   if(!m.history.length)add('small','Nenhum serviço registrado.',card);
   for(const item of [...m.history].reverse()){
    add('small',dateLabel(item.day)+' · '+item.km.toFixed(1)+' km · '+serviceNames[item.kind]+(item.oilType?' · '+oilNames[item.oilType]:''),card);
   }
  }
 }
 function detran(tab:number){
  if(tab===1){notebook();return}
  const s=api.career(),day=today(s),tickets=s.finance?.tickets??[];
  const open=tickets.filter(t=>!t.paid);
  add('h2','DETRAN');
  button('Minhas motos',()=>draw('detran',1)).className='phone-row';
  const driver=license(s),owner=api.identity();
  const card=add('article','');card.className='cnh-card';
  add('small','CNH DIGITAL  /  CATEGORIA A',card);
  const row=add('div','',card);row.append(owner.photo);
  const data=add('div','',row);
  add('b',owner.name,data);
  add('small',driver.issued<0?'Primeira habilitação pendente':'Registro '+owner.id.slice(0,8).toUpperCase()+' · '+dateLabel(driver.issued),data);
  add('strong',driver.status+(driver.status==='Suspensa'?' até '+dateLabel(driver.until):''),data);
  if(driver.issued>=0){
   const bar=add('progress','',card);bar.max=40;bar.value=driver.points;
   add('small',driver.points+' de 40 pontos · Suspensão por 7 dias',card);
  }
  add('p',driver.status==='Suspensa'?'Faça a reciclagem gratuita para voltar antes do prazo.':
   driver.issued<0?'A prova custa R$ 800 na aprovação. Você precisa da CNH para trabalhar de mototáxi.':
   'Pagar multas não remove pontos. A reciclagem antecipa o fim da suspensão.',card);
  button('GPS · Autoescola de São Bento ↗',()=>{api.route(schoolDoor);dialog.close()},card);
  const docs=add('details','');docs.className='crlv';
  const bikes=s.owned.filter(id=>id!=='caloi');
  add('summary','Documentos das motos · '+bikes.length,docs);
  for(const id of bikes){
   const doc=add('article','',docs);doc.className='detran-ticket';
   add('small',(competitionBike(id)?'COMPETIÇÃO':'CRLV DIGITAL')+' · '+owner.name,doc);
   add('b',getVehicle(id).name,doc);
   if(competitionBike(id))add('strong','Sem placa · Transporte na caçamba da Saveiro em vias públicas.',doc);
   else add('strong',plate(owner.id,id),doc).className='document-plate';
   const loan=s.finance?.loans[id],insurance=s.finance?.insurance[id],km=s.garage[id]?.km;
   add('small',(loan?'Financiada · '+loan.left+' parcelas':'Quitada')+(km===undefined?'':' · '+km.toFixed(1)+' km'),doc);
   add('small',insurance&&insurance>day?'Seguro até '+dateLabel(insurance):'Sem seguro ativo',doc);
   const pending=open.filter(t=>t.bike===id);
   add('b',pending.length?'Multas em aberto · '+pending.length:'Sem multas pendentes',doc);
  }
  const summary=add('section','');summary.className='detran-summary';
  add('small',open.length+' EM ABERTO · '+dateLabel(day),summary);
  add('strong',cash(open.reduce((n,t)=>n+price(t,day),0)/100),summary);
  if(open.length)button('Pagar no Monetra →',()=>draw('monetra',4),summary);
  add('p','Tolerância de 5 km/h. Pague antes do vencimento em 14 dias para ganhar 20% de desconto.');
  add('h3','Histórico de multas');
  if(!tickets.length)add('p','Nenhuma infração registrada.');
  for(const t of tickets){
   const card=add('article','');card.className='detran-ticket';
   const hour=hourOfDay(t.time),due=dueDay(t);
   const clock=[Math.floor(hour),Math.floor(hour%1*60)].map(v=>String(v).padStart(2,'0')).join(':');
   add('small',dateLabel(Math.floor(t.time/dayMs))+' · '+clock+' · '+(t.violation&&t.violation!=='outside'?'Polícia':'Radar '+(t.mobile?'móvel':'fixo')),card);
   add('b',t.road,card);
   add('small',getVehicle(t.bike).name,card);
   if(t.violation)add('b',policeReasons[t.violation],card);
   if(!t.violation||t.violation==='patrol')add('p',t.speed+' km/h medidos · '+(t.speed-5)+' considerados · Limite de '+t.limit+' km/h',card);
   const fine=penalty(t)!;
   add('small',cash(fine.amount/100)+' · '+fine.points+' pontos',card);
   add('b',t.paid?'Paga · '+cash(t.paid/100):(day>due?'Vencida em ':'Vence em ')+dateLabel(due),card);
   const photo=radarPhoto(t.time);
   if(photo){
    const img=add('img','',card);img.src=photo;img.alt='Foto do radar';
    img.style.cssText='display:block;width:100%;border-radius:8px;filter:grayscale(1) contrast(1.15)';
    const download=add('a','⬇ Baixar foto do radar',card);
    download.href=photo;download.download='multa-radar-'+t.time+'.jpg';
   }
  }
  if(tickets.length)add('small','O histórico inclui os 20 últimos comprovantes por data da infração.');
 }
 function monetra(initialTab:number){
  const brand=add('h2','Monetra');brand.className='monetra-title';
  const carrier=api.career().carrier;
  if(carrier&&outstanding(carrier))
   button('Transportadora · Fatura '+cash(outstanding(carrier)/100)+' →',()=>draw('carrier')).className='phone-row';
  const tabs=add('nav','');tabs.className='monetra-tabs';
  const content=add('div','');content.className='monetra-content';
  const sections=[['Conta',0],['Pix',3],['Multas',4],['Calendário',1],['Patrimônio',2]] as const;
  const buttons=sections.map(([name,id])=>button(name,()=>select(id),tabs));
  function select(tab:number){
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(tab===sections[i][1])));
   content.replaceChildren();dialog.scrollTop=0;
   const panel=add('div','',content);
   if(tab===3)showPix(panel,api.pix,api.balance);
   else api.bank(panel,tab,select);
  }
  select(initialTab);
 }
 let preview:HTMLCanvasElement|undefined;
 const lens=new PhotoCamera();
 let frozen=false;
 window.addEventListener('keydown',e=>{
  if(!dialog.open||!preview||frozen||e.ctrlKey||e.metaKey||e.altKey||!Object.hasOwn(photoKeys,e.code))return;
  e.preventDefault();
  if(!e.repeat)lens.press(e.code,e.code as PhotoKey);
 });
 window.addEventListener('keyup',e=>lens.release(e.code));
 window.addEventListener('blur',()=>lens.stop());
 function cameraPage(){
  const canvas=add('canvas','');preview=canvas;
  canvas.setAttribute('aria-label','Visor da câmera');
  const pad=add('div','');pad.className='phone-move';
  for(const key of Object.keys(photoKeys) as PhotoKey[]){
   const b=add('button',photoKeys[key],pad);
   b.onclick=e=>{
    // Keyboard activation and controller clicks have no pointer sequence.
    if(e.detail)return;
    lens.press('tap',key);lens.release('tap');
   };
   add('kbd',key.slice(-1),b);
   b.onpointerdown=e=>{
    b.setPointerCapture(e.pointerId);
    lens.press(String(e.pointerId),key);
   };
   b.onlostpointercapture=e=>lens.release(String(e.pointerId));
  }
  const controls=add('div','');controls.className='phone-lens';
  const hint=add('small','Arraste para enquadrar');
  let x=0,y=0;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY};
  canvas.onpointermove=e=>{
   if(frozen||!canvas.hasPointerCapture(e.pointerId))return;
   lens.drag((e.clientX-x)/canvas.clientWidth,(e.clientY-y)/canvas.clientHeight);
   x=e.clientX;y=e.clientY;
  };
  function live(){
   frozen=false;pad.hidden=false;controls.replaceChildren();hint.textContent='Arraste para girar · Segure para mover';
   button('Centralizar',()=>{lens.reset();live()},controls);
   for(const zoom of [1,2,3]){
    const b=button(zoom+'×',()=>{
     lens.zoom=zoom;
     controls.querySelectorAll('[aria-pressed]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    },controls);
    b.setAttribute('aria-pressed',String(lens.zoom===zoom));
   }
   button('Tirar foto',()=>{
    if(!canvas.dataset.ready)return;
    frozen=true;lens.stop();pad.hidden=true;
    controls.replaceChildren();hint.textContent=api.capture()??'Baixe para guardar esta foto';
    button('Outra foto',live,controls);
    const save=button('Baixar foto',()=>{
     canvas.toBlob(blob=>{
      if(!blob){hint.textContent='Não foi possível gerar a foto.';return}
      const link=document.createElement('a');
      link.download='Moto-Trail-'+Date.now()+'.jpg';link.href=URL.createObjectURL(blob);link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
     },'image/jpeg',.95);
    },controls);
    save.focus();
   },controls);
  }
  live();
 }
 let updateCompany:(()=>void)|undefined;
 let updateClock=()=>{};
 function draw(next:typeof page,tab=0){
  updateCompany=undefined;
  page=next;
  preview=undefined;frozen=false;lens.reset();
  dialog.classList.toggle('phone-camera',page==='camera');
  dialog.replaceChildren();
  dialog.scrollTop=0;
  const bar=add('div','');bar.className='phone-bar';
  const time=add('b','',bar);
  add('small','MOTO TRAIL',bar);
  button('Fechar',()=>dialog.close(),bar);
  const readings=api.forecast();
  time.textContent=readings[0].label;
  updateClock=()=>{time.textContent=api.forecast()[0].label};
  if(page==='home'){
   const widget=button('',()=>draw('weather'));widget.className='phone-widget';
   const icon=add('span',readings[0].icon,widget);
   const current=add('strong',readings[0].weather.label,widget);
   updateClock=()=>{
    const now=api.forecast()[0];
    time.textContent=now.label;icon.textContent=now.icon;current.textContent=now.weather.label;
   };
   add('small','Previsão local  ›',widget);
   const grid=add('div','');grid.className='phone-grid';
   const apps={Transportadora:()=>draw('carrier'),Câmera:()=>draw('camera'),Monetra:()=>draw('monetra'),GPS:api.map,Trabalhos:()=>draw('jobs'),Classificados:api.market,Tempo:()=>draw('weather'),Guincho:api.tow,DETRAN:()=>draw('detran'),Histórias:()=>draw('stories')};
   for(const name of Object.keys(paths) as (keyof typeof paths)[]){
    if(name==='Transportadora'&&!unlocked(api.career()))continue;
    const b=button('',apps[name],grid);
    if(name==='Monetra')b.className='monetra-icon';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
    add('span',name,b);
   }
   const balance=button('',apps.Monetra);balance.className='phone-row';
   add('small','Monetra · Conta corrente',balance);add('b',api.balance(),balance);
  }else if(page==='carrier')updateCompany=companyPage(dialog,api.career(),api.company,()=>draw('carrier'),dispatch);
  else if(page==='camera')cameraPage();
  else if(page==='monetra')monetra(tab);
  else if(page==='stories')api.stories(dialog);
  else if(page==='detran')detran(tab);
  else if(page==='weather'){
   add('h2','Previsão local');
   add('p','Próximas 6 horas no jogo');
   const rows=readings.map(({label,icon,weather},i)=>{
    const row=add('div','');row.className='phone-row';
    return {hour:add('b',i?label:'Agora',row),summary:add('span',weather.label+'  '+icon,row)};
   });
   updateClock=()=>api.forecast().forEach(({label,icon,weather},i)=>{
    if(!i)time.textContent=label;else rows[i].hour.textContent=label;
    rows[i].summary.textContent=weather.label+'  '+icon;
   });
  }else{
   add('h2','Trabalhos');
   button('Gerenciar entregas e expedições',api.manage).className='phone-manage';
   add('p','Escolha uma rota e aceite o serviço no local. Distâncias em linha reta.');
   for(const [name,sites] of api.work()){
    const closest=nearestWork(api.position(),sites);
    if(!closest)continue;
    const {site,meters}=closest;
    const row=button('',()=>{api.route(site);dialog.close()});row.className='phone-row';
    const info=add('div','',row);
    add('b',name,info);add('small',site.name,info);
    add('span',(meters<1000?Math.round(meters)+' m':(meters/1000).toFixed(1)+' km')+' ↗',row);
   }
  }
  if(page!=='home')button(dispatch?'‹ Fretes':'‹ Início',()=>dispatch?dialog.close():draw('home')).className='phone-back';
  if(dialog.open)dialog.querySelector('button')?.focus();
 }
 dialog.oncancel=e=>{if(!dispatch&&page!=='home'){e.preventDefault();draw('home')}};
 return {dialog,get lens(){return dialog.open&&preview&&!frozen?lens:undefined},
  frame(source:HTMLCanvasElement){
   if(!preview||frozen)return;
   if(preview.width!==source.width||preview.height!==source.height){
    preview.width=source.width;preview.height=source.height;
   }
   preview.getContext('2d')!.drawImage(source,0,0);
   preview.dataset.ready='true';
  },open(offer?:Dispatch){
   dispatch=offer;
   draw(offer?'carrier':'home');dialog.showModal();
   const timer=setInterval(()=>{updateClock();updateCompany?.()},1000);
   dialog.addEventListener('close',()=>{clearInterval(timer);dispatch=undefined;lens.reset();preview=undefined;dialog.replaceChildren()},{once:true});
  },refreshCompany(){if(dialog.open&&page==='carrier')draw(page)},refresh(){if(dialog.open)draw(page)},
  back(){if(dispatch||page==='home')dialog.close();else draw('home')}};
}
