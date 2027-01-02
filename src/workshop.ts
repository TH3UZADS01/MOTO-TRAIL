import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {DEFAULT_COLORS,PALETTE,applyBikeColor} from './paint';
import {cash,type Equipment} from './career';
import {getVehicle,type VehicleId} from './vehicles';
import {itemCents,workshopQuote,type Appearance} from './workshop-pricing';
import catalog from './workshop-prices.json';
import {mirrorDonors,validMirror,type Kit} from './custom-kit.mjs';
import type {BikeStyle} from './bike-style';
import {plate} from './license';
import {localProgress} from './save-store';

type Design=BikeStyle & {color:string};

// A separate clean bike lets the player try changes without mutating the
// parked bike, its dirt, or the saved equipment before payment.
export function workshop(dialog:HTMLElement,renderer:T.WebGLRenderer,id:VehicleId,gear:Equipment,color:string,money:number,buy:(v:Appearance,total:number)=>void){
 const initial:Design={color,finish:gear.finish,rimColor:gear.rimColor,boxColor:gear.boxColor,mirrors:gear.mirrors,kit:gear.kit};
 let draft={...initial},angle=1.18,closeUp=false;
 const panel=document.createElement('div');
 panel.className='workshop';
 panel.innerHTML=`
 <canvas width="680" height="340" aria-label="Prévia da moto"></canvas>
 <div class="turn-bike"><button type="button">↶ Girar</button><button type="button" class="detail">Ver guidão</button><button type="button">Girar ↷</button></div>
 <label>Carroceria · ${cash(catalog.color/100)}<input type="color"></label><div class="paint-palette"></div>
 <label>Acabamento<select><option value="">Original</option><option value="fosco">Fosco</option><option value="brilho">Brilhante</option><option value="metalico">Metálico</option><option value="perolizado">Perolizado</option><option value="cromado">Cromado</option></select></label>
 <label><span><input type="checkbox"> Frisos nas rodas · ${cash(catalog.rimColor/100)}</span><input type="color" aria-label="Cor dos frisos"></label>
 <label>Retrovisores<select class="mirrors"></select></label>
 <label>Cor do baú · ${cash(catalog.boxColor/100)}<input type="color"></label>
 <div class="kits"></div>
 <small class="hint"></small><button class="factory">Restaurar visual original</button>
 <div class="estimate" aria-live="polite"></div><button class="buy"></button>`;
 dialog.append(panel);
 const canvas=panel.querySelector('canvas')!,ctx=canvas.getContext('2d')!;
 const [body,toggle,rims,box]=Array.from(panel.querySelectorAll('input'));
 const finish=panel.querySelector('select')!,buyButton=panel.querySelector<HTMLButtonElement>('.buy')!;
 const estimate=panel.querySelector<HTMLElement>('.estimate')!;
 function priceOptions(select:HTMLSelectElement,key:'finish'|'mirrors'|keyof Kit,installed?:string){
  for(const option of Array.from(select.options)){
   const value=option.value||undefined;
   if(value===installed)option.text+=' · atual';
   else option.text+=' · '+cash(itemCents(key,value)/100);
  }
 }
 priceOptions(finish,'finish',gear.finish);
 const preview=createBike(id,plate(localProgress().read().progressId,id));
 const mirrors=panel.querySelector<HTMLSelectElement>('.mirrors')!;
 if(id==='saveiro'){
  for(const field of [mirrors,toggle,box])field.closest('label')!.style.display='none';
  for(const field of Array.from(panel.querySelectorAll<HTMLElement>('.kits,.detail,.hint')))field.style.display='none';
 }
 const stockMirrors=mirrorDonors.some(model=>model===id);
 mirrors.add(new Option(stockMirrors?'Originais':'Sem retrovisores (original)',''));
 if(stockMirrors)mirrors.add(new Option('Sem retrovisores','none'));
 for(const model of mirrorDonors){
  if(model!==id)mirrors.add(new Option(getVehicle(model).name,model));
 }
 priceOptions(mirrors,'mirrors',gear.mirrors);
 mirrors.onchange=()=>{
  draft.mirrors=validMirror(mirrors.value)?mirrors.value:undefined;
  draw();
  watchTextures();
 };
 preview.rider.visible=false;preview.cargo.visible=gear.box;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.57,1.57,.785,-.785,.05,12);
 scene.add(preview.root,new T.HemisphereLight(0xf4faff,0xe1d9c0,1.6));
 for(const [x,y,z] of [[3,4,2],[-3,2,-3]]){
  const sun=new T.DirectionalLight(0xffffff,2.2);sun.position.set(x,y,z);scene.add(sun);
 }
 const {width,height}=canvas;
 const target=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:2});
 const pixels=new Uint8Array(width*height*4),frame=ctx.createImageData(width,height);
 function draw(){
  applyBikeColor(preview,draft.color);preview.applyStyle(draft);preview.headlight?.update(draft.kit?.lamp?1:0);
  camera.zoom=id==='saveiro'?.56:closeUp?2.05:.85;
  camera.updateProjectionMatrix();
  if(closeUp){
   const y=({sahara:1.32,yz450f:1.29,crf450r:1.29,ktm450:1.29,africaTwin:1.26,r1200gs:1.28,xt660r:1.3,saveiro:1.16,tiger660:1.16,tiger800:1.32,gsx750:1.06,biz:1.11,r15:1.04,xj6:1.08,twister:1.07} as Partial<Record<VehicleId,number>>)[id]??1.16;
   camera.position.set(0,y+.78,-3);camera.lookAt(0,y,.27);
  }else{
   camera.position.set(4*Math.sin(angle),1.42,4*Math.cos(angle));camera.lookAt(0,.78,0);
  }
  const old=renderer.getRenderTarget(),background=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  try{
   renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);
   renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
  }finally{renderer.setRenderTarget(old);renderer.setClearColor(background,alpha)}
  const row=width*4;
  for(let y=0;y<height;y++)frame.data.set(pixels.subarray(y*row,(y+1)*row),(height-y-1)*row);
  ctx.putImageData(frame,0,0);
  const {lines,total}=workshopQuote(initial,draft);
  estimate.replaceChildren();
  function priceRow(name:string,value:number){
   const line=document.createElement('div'),amount=document.createElement('b');
   amount.textContent=cash(value);line.append(name,amount);estimate.append(line);
  }
  for(const line of lines)priceRow(line.label,line.price);
  priceRow('Saldo disponível',money);
  if(money<total)priceRow('Faltam',total-money);
  buyButton.textContent='Aplicar visual · '+cash(total);
  buyButton.disabled=money<total||!total;
 }
 const refresh:(()=>void)[]=[];
 function setPart(key:keyof Kit,value:string){
  const kit={...draft.kit};
  if(value)Object.assign(kit,{[key]:value});else delete kit[key];
  draft.kit=Object.keys(kit).length?kit:undefined;
  sync();
 }
 function section(title:string){
  const group=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent=title;group.append(summary);panel.querySelector('.kits')!.append(group);
  return group;
 }
 function choice(group:HTMLElement,key:keyof Kit,title:string,options:Record<string,string>={on:'Instalado'}){
  const row=document.createElement('label'),select=document.createElement('select');
  row.append(title,select);group.append(row);
  select.add(new Option('Original',''));
  for(const [value,text] of Object.entries(options))select.add(new Option(text,value));
  priceOptions(select,key,gear.kit?.[key]);
  select.onchange=()=>setPart(key,select.value);
  refresh.push(()=>select.value=draft.kit?.[key]??'');
 }
 function tint(group:HTMLElement,key:keyof Kit,title:string,base:string){
  const row=document.createElement('label'),span=document.createElement('span');
  const enabled=document.createElement('input'),input=document.createElement('input');
  enabled.type='checkbox';input.type='color';input.setAttribute('aria-label',title);
  span.append(enabled,' '+title+' · '+cash(itemCents(key,base)/100));row.append(span,input);group.append(row);
  enabled.onchange=()=>setPart(key,enabled.checked?input.value:'');
  input.oninput=()=>setPart(key,input.value);
  refresh.push(()=>{
   enabled.checked=!!draft.kit?.[key];input.disabled=!enabled.checked;
   const selected=draft.kit?.[key]??base;
   if(input.value!==selected)input.value=selected;
  });
 }
 const panels=section('Pintura por peça');
 tint(panels,'tank','Tanque','#e74a35');tint(panels,'fairing','Carenagens','#244599');
 tint(panels,'frame','Quadro','#d23829');
 choice(panels,'carbon','Fibra de carbono',{tank:'Tanque',fairing:'Carenagens',both:'Conjunto'});
 const controls=section('Guidão, bolha e iluminação');
 choice(controls,'screen','Bolha',{clear:'Transparente',smoke:'Fumê',high:'Alta',sport:'Esportiva'});
 if(id==='tiger660')choice(controls,'guards','Protetores de mão',{none:'Remover originais'});
 else{
  choice(controls,'barEnds','Pesos de guidão',{pcx:'PCX cromados'});
  choice(controls,'guards','Protetores de mão');
 }
 choice(controls,'gps','Celular com GPS');
 if(preview.headlight)choice(controls,'lamp','Farol',{white:'Branco',yellow:'Amarelo',ice:'Azulado'});
 const running=section('Rodas e banco');
 choice(running,'wheels','Rodas',{spokes:'Raiadas',alloy:'Liga leve'});
 tint(running,'wheel','Cor das rodas','#e7b04d');
 tint(running,'seat','Banco','#653c29');tint(running,'thread','Costuras','#f9de98');
 const bags=section('Bagagem e viagem');
 if(gear.box)choice(bags,'topCase','Baú',{plastic:'Plástico',aluminium:'Alumínio'});
 if(id==='africaTwin')bags.append('Malas laterais de fábrica');
 else choice(bags,'saddles','Alforjes laterais');
 choice(bags,'tankBag','Bolsa de tanque');
 choice(bags,'baggage','Garupa',{pack:'Mochila',roll:'Bagagem amarrada'});
 choice(bags,'can','Galão de reserva');
 const note=document.createElement('small');
 note.textContent='Acessórios visuais. A bagagem na garupa é ocultada ao levar um passageiro ou o Caramelo.';
 bags.append(note);
 function sync(){
  for(const update of refresh)update();
  mirrors.value=draft.mirrors??'';
  body.value=draft.color;finish.value=draft.finish??'';
  toggle.checked=!!draft.rimColor;rims.value=draft.rimColor??draft.color;
  rims.disabled=!toggle.checked;box.value=draft.boxColor??'#293036';
  draw();
 }
 box.parentElement!.hidden=!gear.box;
 panel.querySelector('.hint')!.textContent='Remover ou voltar ao original custa '+cash(catalog.remove/100)+' por peça. A pintura da carroceria é cobrada à parte.'+
  (gear.box?'':' Instale um baú em Serviços para escolher o modelo e a cor.');
 const detail=panel.querySelector<HTMLButtonElement>('.detail')!;
 detail.onclick=()=>{closeUp=!closeUp;detail.textContent=closeUp?'Ver moto':'Ver guidão';draw()};
 const turns=panel.querySelectorAll<HTMLButtonElement>('.turn-bike button:not(.detail)');
 turns.forEach((b,i)=>b.onclick=()=>{closeUp=false;detail.textContent='Ver guidão';angle+=(i?1:-1)*Math.PI/4;draw()});
 body.oninput=()=>{draft.color=body.value;draw()};
 for(const hex of PALETTE){
  const button=document.createElement('button');button.style.background=hex;button.setAttribute('aria-label',hex);
  button.onclick=()=>{draft.color=hex;sync()};panel.querySelector('.paint-palette')!.append(button);
 }
 toggle.onchange=()=>{draft.rimColor=toggle.checked?rims.value:undefined;sync()};
 rims.oninput=()=>{draft.rimColor=rims.value;draw()};
 box.oninput=()=>{draft.boxColor=box.value;draw()};
 finish.onchange=()=>{draft.finish=(finish.value||undefined) as BikeStyle['finish'];draw()};
 panel.querySelector<HTMLButtonElement>('.factory')!.onclick=()=>{draft={color:DEFAULT_COLORS[id],rimColor:undefined,finish:undefined,boxColor:undefined,mirrors:undefined,kit:undefined};sync()};
 buyButton.onclick=()=>{
  const {total}=workshopQuote(initial,draft);
  // A factory colour may come from the model rather than saved equipment.
  const changed=draft.color.toLowerCase()!==initial.color.toLowerCase();
  if(total&&total<=money)buy({...draft,color:changed?draft.color:gear.color},total);
 };
 // Donor textures can start loading after the initial preview is ready.
 let timer:number|undefined;
 function watchTextures(){
  clearInterval(timer);
  const pending=new Set<T.Texture>();
  preview.root.traverseVisible(o=>{
   if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial){
    for(const texture of [o.material.map,o.material.roughnessMap])if(texture&&!texture.image)pending.add(texture);
   }
  });
  if(pending.size)timer=window.setInterval(()=>{
   const before=pending.size;
   for(const texture of pending)if(texture.image)pending.delete(texture);
   if(before!==pending.size)draw();
   if(!pending.size)clearInterval(timer);
  },125);
 }
 sync();
 watchTextures();
 return ()=>{clearInterval(timer);panel.remove();target.dispose();disposeBike(preview)};
}

// Read-only preview for the dealership: same clean bike, rotate buttons and
// optional factory-color palette. Never touches saved equipment.
export function bikePreview(dialog:HTMLElement,renderer:T.WebGLRenderer,id:VehicleId,color:string,onColor?:(color:string)=>void){
 let angle=1.18,current=color;
 const panel=document.createElement('div');panel.className='workshop bike-preview';
 panel.innerHTML='<canvas width="680" height="340" aria-label="Prévia da moto"></canvas><div class="turn-bike"><button type="button">↶ Girar</button><button type="button">Girar ↷</button></div>'+(onColor?'<label>Cor de fábrica<input type="color"></label><div class="paint-palette"></div>':'');
 dialog.append(panel);
 const canvas=panel.querySelector('canvas')!,ctx=canvas.getContext('2d')!;
 const preview=createBike(id,plate(localProgress().read().progressId,id));
 preview.rider.visible=false;preview.cargo.visible=false;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.57,1.57,.785,-.785,.05,12);
 scene.add(preview.root,new T.HemisphereLight(0xf4faff,0xe1d9c0,1.6));
 for(const [x,y,z] of [[3,4,2],[-3,2,-3]]){const sun=new T.DirectionalLight(0xffffff,2.2);sun.position.set(x,y,z);scene.add(sun)}
 const {width,height}=canvas;
 const target=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:2});
 const pixels=new Uint8Array(width*height*4),frame=ctx.createImageData(width,height);
 function draw(){
  applyBikeColor(preview,current);
  camera.zoom=id==="saveiro"?.56:.85;camera.updateProjectionMatrix();
  camera.position.set(4*Math.sin(angle),1.42,4*Math.cos(angle));camera.lookAt(0,.78,0);
  const old=renderer.getRenderTarget(),background=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  try{renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,width,height,pixels)}
  finally{renderer.setRenderTarget(old);renderer.setClearColor(background,alpha)}
  const row=width*4;
  for(let y=0;y<height;y++)frame.data.set(pixels.subarray(y*row,(y+1)*row),(height-y-1)*row);
  ctx.putImageData(frame,0,0);
 }
 const [left,right]=Array.from(panel.querySelectorAll<HTMLButtonElement>('.turn-bike button'));
 left.onclick=()=>{angle-=.5;draw()};right.onclick=()=>{angle+=.5;draw()};
 if(onColor){
  const input=panel.querySelector('input')!;input.value=current;
  input.oninput=()=>{current=input.value;onColor(current);draw()};
  const palette=panel.querySelector('.paint-palette')!;
  for(const option of PALETTE){const b=document.createElement('button');b.type='button';b.style.background=option;b.setAttribute('aria-label','Cor '+option);b.onclick=()=>{current=option;input.value=option;onColor(current);draw()};palette.append(b)}
 }
 const pending=new Set<T.Texture>();
 preview.root.traverse(o=>{if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial)for(const texture of [o.material.map,o.material.roughnessMap])if(texture&&!texture.image)pending.add(texture)});
 draw();
 const timer=pending.size?window.setInterval(()=>{const before=pending.size;for(const texture of pending)if(texture.image)pending.delete(texture);if(before!==pending.size)draw();if(!pending.size)clearInterval(timer)},125):undefined;
 panel.scrollIntoView({block:'nearest'});
 return ()=>{clearInterval(timer);target.dispose();disposeBike(preview)};
}
