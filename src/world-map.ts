import {basins,shoreline} from './interior-terrain';
import {interior} from './map-layout';
import {Navigation,roadPath,type RoutePreference,type RoadPath,type Destination,type MapPoint} from './navigation';
import type {Track} from './map-layout';
import {travelFare,travelRate} from './fast-travel';
import {cash} from './career';
import type {Controller} from './input';

type MapPad=ReturnType<Controller['poll']>;
const clampZoom=(value:number)=>Math.max(.65,Math.min(160,value));

export type MapFilters=Record<string,Destination[]>;
type Travel={
 deliveries?:()=>{x:number;z:number;name:string;color:string}[];
 known:(site:Destination)=>boolean;
 visible:(site:Destination)=>boolean;
 home:(site:Destination)=>boolean;
 blocked:()=>string|undefined;balance:()=>number;go:(site:Destination,route:RoadPath)=>void};
export function worldMap(roads:Track[],filters:MapFilters,gps:Navigation,player:()=>MapPoint,heading:()=>number,sync:()=>void,travel:Travel){
 const dialog=document.createElement('dialog');dialog.className='world-chart';
 dialog.innerHTML='<header><h2>Mapa do Horizonte</h2><div class="map-legend"><span>Asfalto</span><span>Terra</span><span>Trilha</span></div><button data-close aria-label="Fechar mapa">Fechar</button></header><canvas aria-label="Mapa das estradas e localidades"></canvas><footer><label>Filtrar <select data-filter></select></label><label>Destino <select data-site><option value="">Selecione no mapa</option></select></label><label>Percurso <select data-preference><option value="curta">Mais curto</option><option value="rápida">Priorizar asfalto</option><option value="trilha">Priorizar trilhas</option></select></label><button data-go>Traçar rota</button><button data-clear>Cancelar GPS</button><button data-all>Mapa inteiro</button><button data-center>Centralizar</button><button data-out aria-label="Afastar">−</button><button data-in aria-label="Aproximar">+</button></footer><output aria-live="polite"></output>';
 document.body.append(dialog);
 const canvas=dialog.querySelector('canvas')!,ctx=canvas.getContext('2d')!,select=dialog.querySelector<HTMLSelectElement>('[data-site]')!,info=dialog.querySelector('output')!;
 // Resolve the map fonts during loading, before the first modal paint.
 for(const font of ['11px sans-serif','bold 11px sans-serif','bold 12px sans-serif']){
  ctx.font=font;ctx.measureText('Vale do Horizonte');
 }
 const preference=dialog.querySelector<HTMLSelectElement>('[data-preference]')!;
 const trip=document.createElement('div');
 trip.className='map-trip';
 const summary=document.createElement('span'),button=document.createElement('button'),back=document.createElement('button');
 back.textContent='Voltar';
 trip.append(summary,back,button);dialog.append(trip);
 let confirming=false,timer=0;
 function refreshTrip(){
  trip.hidden=!selected||!preview||!travel.known(selected);
  if(!selected||!preview||!travel.known(selected))return;
  const price=preview.metres>0?travelFare(preview.metres):0;
  const reason=travel.blocked()||(!price?'Você já está aqui.':travel.balance()<price?'Saldo insuficiente na carteira.':'');
  if(reason)confirming=false;
  back.hidden=!confirming;button.disabled=!!reason;
  const label=confirming?'Confirmar · '+cash(price):'Viagem rápida'+(price?' · '+cash(price):'');
  const detail=reason||(confirming?'Ir com a moto até a estrada perto de '+selected.name+'? Carteira · '+cash(travel.balance()):
    cash(travelRate)+'/km · mín. R$ 10 · máx. R$ 999 · intervalo de 5 min');
  if(summary.textContent!==detail)summary.textContent=detail;
  if(button.textContent!==label)button.textContent=label;
 }
 function resetTrip(){confirming=false;refreshTrip()}
 back.onclick=resetTrip;
 button.onclick=()=>{
  if(!selected||!preview||!travel.known(selected))return;
  if(!confirming){confirming=true;refreshTrip();return}
  try{travel.go(selected,preview);dialog.close()}
  catch(error){resetTrip();info.textContent=error instanceof Error?error.message:'Viagem indisponível.'}
 };
 dialog.addEventListener('close',()=>window.clearInterval(timer));
 const water=basins.map(shoreline);
 const regions=interior.sites.filter(s=>['square','paddock','dam'].includes(s.feature)||s.name==='Ferrovia Abandonada'||s.name==='Serra das Águias'||s.name==='Zona Rural do Horizonte');
 const category=dialog.querySelector<HTMLSelectElement>('[data-filter]')!;
 const all=Object.keys(filters)[0];
 for(const name of Object.keys(filters))category.add(new Option(name,name));
 let sites:Destination[]=[],markers:Destination[]=[];
 function refreshList(){
  const candidates=category.value===all?[...filters[all],...filters.Radares??[]]:filters[category.value];
  sites=candidates.filter(s=>travel.known(s)||category.value==='Casas e garagens'&&travel.home(s)||category.value==='Histórias');
  markers=candidates.filter(s=>travel.visible(s)&&!sites.includes(s));
  select.replaceChildren(new Option('Selecione no mapa',''),...sites.map((s,i)=>new Option(s.name,String(i))));
 }
 function resetPreview(){
  selected=null;preview=null;select.value='';
  resetTrip();
  info.textContent=sites.length+' destinos · '+(markers.length?'Aproxime-se dos pontos cinza para descobrir novos locais.':'Explore o vale para descobrir novos locais.');
  dialog.querySelector<HTMLButtonElement>('[data-go]')!.disabled=true;
  draw();
 }
 category.onchange=()=>{refreshList();resetPreview()};

 const bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
 for(const r of roads)for(const p of r.points){bounds.left=Math.min(bounds.left,p.x);bounds.right=Math.max(bounds.right,p.x);bounds.top=Math.min(bounds.top,p.z);bounds.bottom=Math.max(bounds.bottom,p.z)}
 let center={x:(bounds.left+bounds.right)/2,z:(bounds.top+bounds.bottom)/2};
 let preview:RoadPath|null=null;
 let zoom=1,scale=1,w=0,h=0,selected:Destination|null=null;
 let showAim=false;
 const xy=(p:MapPoint)=>[w/2+(p.x-center.x)*scale,h/2+(p.z-center.z)*scale];
 function draw(){
  if(!dialog.open)return;
  w=canvas.clientWidth;h=canvas.clientHeight;const ratio=Math.min(2,devicePixelRatio);
  const width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  scale=zoom*Math.min((w-36)/(bounds.right-bounds.left),(h-36)/(bounds.bottom-bounds.top));
  function stroke(points:MapPoint[],color:string,width:number,start=0,skip=1){
   ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;
   for(let i=start;i<points.length;i+=skip){const [x,y]=xy(points[i]);if(i===start)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
   if(points.length){const [x,y]=xy(points[points.length-1]);ctx.lineTo(x,y)}ctx.stroke();
  }
  const labels:{x:number;y:number;width:number;name:string;color:string;region?:boolean}[]=[];
  function fits(x:number,y:number,width:number){
   return x>4&&y>15&&x+width<w-4&&y<h-6&&!labels.some(l=>Math.abs(l.y-y)<20&&x<l.x+l.width+10&&x+width+10>l.x);
  }
  function label(name:string,x:number,y:number,color:string){
   const width=ctx.measureText(name).width;
   if(fits(x,y,width))labels.push({x,y,width,name,color});
  }
  ctx.font='11px sans-serif';
  for(const outline of water){ctx.beginPath();outline.forEach((p,i)=>{const [x,y]=xy(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});ctx.closePath();ctx.fillStyle='#417b86';ctx.fill()}
  if(zoom>2){
   stroke(interior.rail,'#909389',1,0,2);
   ctx.strokeStyle='#999c93';ctx.lineWidth=1;ctx.beginPath();let lastX=-Infinity,lastY=-Infinity;
   for(let i=1;i<interior.rail.length;i++){const [x,y]=xy(interior.rail[i]);if(Math.hypot(x-lastX,y-lastY)<7)continue;
    const [ax,ay]=xy(interior.rail[i-1]),l=Math.hypot(x-ax,y-ay)||1,dx=2*(y-ay)/l,dy=2*(ax-x)/l;
    ctx.moveTo(x-dx,y-dy);ctx.lineTo(x+dx,y+dy);lastX=x;lastY=y;
   }ctx.stroke();
  }
  // Reserve opposite sides of the valley for neighbouring names at overview scale.
  ctx.font='bold 11px sans-serif';
  for(const s of regions){
   if(!sites.includes(s))continue;
   const [px,py]=xy(s);
   if(px<0||px>w||py<0||py>h)continue;
   const width=ctx.measureText(s.name).width;
   const west=s.feature==='lookout'||s.feature==='hamlet'||s.feature==='square';
   const top=s.feature==='lookout'||s.feature==='dam',bottom=s.feature==='station'||s.feature==='hamlet';
   for(const side of [west,!west]){
    const x=side?px-width-11:px+11;
    const y=[top?-10:bottom?18:4,4,-15,23,-32,40].map(d=>py+d).find(y=>fits(x,y,width));
    if(y===undefined)continue;
    labels.push({x,y,width,name:s.name,color:'#ffe5ab',region:true});break;
   }
  }
  ctx.font='11px sans-serif';
  for(const road of roads){
   if(road.id===interior.forest.id&&!travel.known(interior.forestSite))continue;
   const trail=road.roadClass==='trilha';ctx.setLineDash(trail?[3,3]:[]);
   stroke(road.points,trail?'#e3af69':road.surface==='terra'?'#bc895e':'#adc7ad',road.roadClass==='central'||road.id==='main'?2:1.35,0,zoom<3?3:1);
   ctx.setLineDash([]);
   const mid=road.points[Math.floor(road.points.length/2)], [x,y]=xy(mid);
   if(zoom>1.8||road.points.length>450)label(road.name,x+6,y-7,'#b0c8ba');
  }
  if(gps.path)stroke(gps.path.points,'#55dfff',3,gps.index,zoom>6?1:6);
  if(preview&&(selected!==gps.goal||preference.value!==gps.preference))stroke(preview.points,'#90e9e3',2.5,0,zoom>6?1:4);
  function dot(p:MapPoint,color:string,r:number){const [x,y]=xy(p);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()}
  for(const s of markers){
   dot(s,'#173d40',5);
   dot(s,'#c3d7d1',3);
  }
  for(const s of sites){dot(s,'profession' in s?'#ffcf65':s.name.startsWith('Casa ·')?'#a4e49a':s.name.startsWith('Garagem ·')?'#f2ac60':s.name.startsWith('Lava-jato')?'#5ce2ef':s.name.startsWith('Oficina')?'#a4c8ed':s.name.startsWith('Posto')?'#f6cd75':'#d9a982',category.value!==all?4:zoom>2?3:2);if(zoom>3&&!regions.some(r=>r.name===s.name)){const [x,y]=xy(s);label(s.name,x+5,y+10,'#fff2d8')}}
  for(const story of filters['Histórias']??[]){
   const [x,y]=xy(story);dot(story,'#45285e',8);dot(story,'#ffbd59',5);
   label(story.name,x+10,y-8,'#ffdc91');
  }
  for(const radar of filters.Radares??[]){
   if(!travel.known(radar))continue;
   dot(radar,'mobile' in radar&&radar.mobile?'#ff941d':'#d83224',zoom>3?6:4);
   dot(radar,'white',zoom>3?3.5:2);
  }
  for(const {name,x,y,width,color,region} of labels){
   ctx.font=region?'bold 11px sans-serif':'11px sans-serif';
   if(region){
    ctx.fillStyle='#0b231fee';ctx.beginPath();ctx.roundRect(x-4,y-12,width+8,17,4);ctx.fill();
   }else{
    ctx.strokeStyle='#122f2a';ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeText(name,x,y);
   }
   ctx.fillStyle=color;ctx.fillText(name,x,y);
  }
  for(const rider of travel.deliveries?.()??[]){
   dot(rider,'#10232b',6);dot(rider,rider.color,4);
   const [x,y]=xy(rider);
   ctx.font='bold 12px sans-serif';ctx.strokeStyle='#10232b';ctx.lineWidth=3;
   ctx.strokeText(rider.name,x+8,y-6);ctx.fillStyle='#fff';ctx.fillText(rider.name,x+8,y-6);
  }
  if(selected)dot(selected,'#ffa357',6);if(gps.goal)dot(gps.goal,'#55dfff',4);
  const [x,y]=xy(player());ctx.save();ctx.translate(x,y);ctx.rotate(-heading());ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(-5,-5);ctx.lineTo(5,-5);ctx.closePath();ctx.fill();ctx.restore();
  if(showAim){
   ctx.save();
   ctx.font='bold 12px sans-serif';
   const hint='X / □  Marcar destino';
   ctx.fillStyle='#081429e6';ctx.beginPath();ctx.roundRect(8,8,ctx.measureText(hint).width+20,26,7);ctx.fill();
   ctx.fillStyle='#ffda71';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(hint,18,21);
   ctx.translate(w/2,h/2);
   ctx.lineCap='round';
   ctx.beginPath();
   for(let i=0;i<4;i++){
    ctx.moveTo(7,0);ctx.lineTo(14,0);ctx.rotate(Math.PI/2);
   }
   ctx.strokeStyle='#081429';ctx.lineWidth=5;ctx.stroke();
   ctx.strokeStyle='#ffda71';ctx.lineWidth=2.5;ctx.stroke();
   ctx.beginPath();ctx.arc(0,0,2,0,Math.PI*2);
   ctx.fillStyle='#fff9e5';ctx.fill();ctx.strokeStyle='#081429';ctx.lineWidth=1;ctx.stroke();
   ctx.restore();
  }
 }
 function pick(s:Destination){selected=s;const i=sites.indexOf(s);select.value=i>=0?String(i):'';
  const route=preview=s===gps.goal&&gps.path&&gps.index===0&&preference.value===gps.preference
   ?gps.path:roadPath(player(),s,preference.value as RoutePreference,gps.forestKnown());info.textContent=route?s.name+' · '+(route.metres/1000).toFixed(1)+' km por estrada':s.name+' · sem acesso pela malha rodoviária';
  dialog.querySelector<HTMLButtonElement>('[data-go]')!.disabled=!route;resetTrip();draw()}
 preference.onchange=()=>{if(selected)pick(selected)};
 select.onchange=()=>{if(select.value!=='')pick(sites[Number(select.value)]);else resetPreview()};
 let drag:{x:number;y:number;ox:number;oz:number;moved:boolean}|null=null;
 canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,ox:center.x,oz:center.z,moved:false};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;
  if(drag.moved){center={x:drag.ox-dx/scale,z:drag.oz-dy/scale};draw()}};
 canvas.onpointercancel=()=>{drag=null};
 canvas.onpointerup=e=>{if(!drag)return;const click=!drag.moved;drag=null;if(!click)return;
  const rect=canvas.getBoundingClientRect(),p={x:center.x+(e.clientX-rect.left-w/2)/scale,z:center.z+(e.clientY-rect.top-h/2)/scale};
  pickAt(p,category.value===all);
 };
 function pickAt(p:MapPoint,allowPin:boolean){
  if(sites.length){
   const nearest=sites.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b);
   if(Math.hypot(nearest.x-p.x,nearest.z-p.z)*scale<12)return pick(nearest);
  }
  // Copy coordinates so moving the map never moves an existing pin.
  if(allowPin)pick({...p,name:'Ponto marcado'});
 }
 const magnify=(factor:number)=>{zoom=clampZoom(zoom*factor);draw()};
 canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.35:1/1.35)};
 function action(key:string,fn:()=>void){dialog.querySelector<HTMLButtonElement>('[data-'+key+']')!.onclick=fn}
 action('in',()=>magnify(1.5));action('out',()=>magnify(1/1.5));action('close',()=>dialog.close());
 action('all',()=>{center={x:(bounds.left+bounds.right)/2,z:(bounds.top+bounds.bottom)/2};zoom=1;draw()});
 action('center',()=>{center={x:player().x,z:player().z};zoom=Math.max(zoom,4);draw()});
 action('go',()=>{if(selected){gps.mark(selected,preference.value as RoutePreference);sync();dialog.close()}});
 action('clear',()=>{gps.cancel();sync();resetPreview();info.textContent='GPS cancelado'});
 new ResizeObserver(()=>{
  if(dialog.open&&(canvas.clientWidth!==w||canvas.clientHeight!==h))draw();
 }).observe(canvas);
 function pad(input:MapPad,dt:number){
  if(input.pause||input.push){dialog.close();return}
  if(showAim!==input.connected){
   showAim=input.connected;
   draw();
  }
  // X / Square opens the phone outside the map and marks the aim here.
  if(input.phone){
   pickAt(center,true);
   const go=dialog.querySelector<HTMLButtonElement>('[data-go]')!;
   if(!go.disabled)go.focus();
   else category.focus();
   return;
  }
  const horizontal=Number(input.next)-Number(input.previous);
  const vertical=Number(input.shiftDown)-Number(input.shiftUp);
  if(horizontal||vertical||input.start){
   const items=Array.from(dialog.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button:enabled,select:enabled'))
    .filter(item=>item.getClientRects().length);
   const index=items.findIndex(item=>item===document.activeElement);
   const active=items[index];
   if(!active)category.focus();
   else if(horizontal){
    items[(index+horizontal+items.length)%items.length].focus();
   }else if(active instanceof HTMLSelectElement){
    const count=active.options.length;
    if(count>1){
     active.selectedIndex=(active.selectedIndex+(vertical||1)+count)%count;
     active.dispatchEvent(new Event('change',{bubbles:true}));
    }
   }else if(input.start)active.click();
   else items[(index+vertical+items.length)%items.length].focus();
   return;
  }
  const nextZoom=clampZoom(zoom*4**((input.throttle-input.brake)*dt));
  if(!input.turn&&!input.body&&nextZoom===zoom)return;
  // Pan in screen units so zooming doesn't change the stick's apparent speed.
  if(scale>0){
   const step=Math.min(w,h)*dt/scale;
   if(input.turn)center.x=Math.max(bounds.left,Math.min(bounds.right,center.x-input.turn*step));
   if(input.body)center.z=Math.max(bounds.top,Math.min(bounds.bottom,center.z-input.body*step));
  }
  zoom=nextZoom;
  draw();
 }
 return {dialog,pad,get filtered(){return category.value===all?null:filters[category.value]},clearDestination(site:Destination){
  if(selected?.x===site.x&&selected.z===site.z){
   resetPreview();info.textContent='Selecione um local ou toque perto de uma estrada.';
  }
  draw();
 },open(){sync();
  refreshList();
  dialog.showModal();
  timer=window.setInterval(refreshTrip,1000);
  preference.value=gps.manual?gps.preference:'curta';
  if(gps.goal&&(category.value===all||sites.includes(gps.goal)))pick(gps.goal);
  else resetPreview();
 }};
}
