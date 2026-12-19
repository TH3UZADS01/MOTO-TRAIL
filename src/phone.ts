import {sampleWeather,type WeatherPreview} from './weather';
import {hourOfDay,startTime,timeOfDay} from './world-clock';
import type {Site} from './career';
import {showPix} from './phone-pix';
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

const paths={
 Câmera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 Pix:'M2 12 12 2l10 10-10 10zM6 8h3l3 3 3-3h3M6 16h3l3-3 3 3h3',
 Banco:'M2 9 12 3l10 6H2ZM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
 GPS:'M3 10 21 3l-7 18-3-8-8-3Z',
 Trabalhos:'M3 7h18v13H3zM8 7V4h8v3M3 12l9 2 9-2M12 13v3',
 Classificados:'M3 3h9l10 10-9 9L3 12ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
 Tempo:'M6 19a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7ZM12 5a5 5 0 0 1 8 5M17 1v1m5 2-1 1',
 Guincho:'M2 17V7h6v10m-6 0h20M8 9l10-6 3 7m-3-6v7a2 2 0 1 1-4 0M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0m13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
};

export function mountPhone(api:{
 pix:(request:PixRequest)=>Promise<PixResult>;
 forecast:()=>ReturnType<typeof forecast>;balance:()=>string;work:()=>[string,Site[]][];
 position:()=>{x:number;z:number};route:(s:Site)=>void;
 bank:()=>void;map:()=>void;manage:()=>void;market:()=>void;tow:()=>void;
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
 let page:'home'|'jobs'|'weather'|'pix'|'camera'='home';
 let preview:HTMLCanvasElement|undefined;
 const lens={yaw:0,pitch:0,zoom:1};
 let frozen=false;
 function cameraPage(){
  const canvas=add('canvas','');preview=canvas;
  canvas.setAttribute('aria-label','Visor da câmera');
  const controls=add('div','');controls.className='phone-lens';
  const hint=add('small','Arraste para enquadrar');
  let x=0,y=0;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY};
  canvas.onpointermove=e=>{
   if(frozen||!canvas.hasPointerCapture(e.pointerId))return;
   lens.yaw+=(e.clientX-x)*2/(canvas.clientWidth*lens.zoom);
   lens.pitch=Math.max(-1.25,Math.min(1.25,lens.pitch+(e.clientY-y)*1.5/(canvas.clientHeight*lens.zoom)));
   x=e.clientX;y=e.clientY;
  };
  function live(){
   frozen=false;controls.replaceChildren();hint.textContent='Arraste para enquadrar';
   for(const zoom of [1,2,3]){
    const b=button(zoom+'×',()=>{
     lens.zoom=zoom;
     controls.querySelectorAll('[aria-pressed]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    },controls);
    b.setAttribute('aria-pressed',String(lens.zoom===zoom));
   }
   button('Tirar foto',()=>{
    if(!canvas.dataset.ready)return;
    frozen=true;
    controls.replaceChildren();hint.textContent='Baixe para guardar esta foto';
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
 let updateClock=()=>{};
 function draw(next:typeof page){
  page=next;
  preview=undefined;frozen=false;Object.assign(lens,{yaw:0,pitch:0,zoom:1});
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
   const apps={Câmera:()=>draw('camera'),Pix:()=>draw('pix'),Banco:api.bank,GPS:api.map,Trabalhos:()=>draw('jobs'),Classificados:api.market,Tempo:()=>draw('weather'),Guincho:api.tow};
   for(const name of Object.keys(paths) as (keyof typeof paths)[]){
    const b=button('',apps[name],grid);
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
    add('span',name,b);
   }
   const balance=button('',api.bank);balance.className='phone-row';
   add('small','Conta corrente',balance);add('b',api.balance(),balance);
  }else if(page==='camera')cameraPage();
  else if(page==='pix')showPix(add('div',''),api.pix,api.balance);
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
  if(page!=='home')button('‹ Início',()=>draw('home')).className='phone-back';
  if(dialog.open)dialog.querySelector('button')?.focus();
 }
 dialog.oncancel=e=>{if(page!=='home'){e.preventDefault();draw('home')}};
 return {dialog,get lens(){return dialog.open&&preview&&!frozen?lens:undefined},
  frame(source:HTMLCanvasElement){
   if(!preview||frozen)return;
   if(preview.width!==source.width||preview.height!==source.height){
    preview.width=source.width;preview.height=source.height;
   }
   preview.getContext('2d')!.drawImage(source,0,0);
   preview.dataset.ready='true';
  },open(){
   draw('home');dialog.showModal();
   const timer=setInterval(()=>updateClock(),1000);
   dialog.addEventListener('close',()=>{clearInterval(timer);preview=undefined;dialog.replaceChildren()},{once:true});
  },refresh(){if(dialog.open)draw(page)},
  back(){if(page==='home')dialog.close();else draw('home')}};
}
