import * as T from 'three';
import {createRider} from './rider';
import {isSneaker,jordanColors,airForceColors,backpacks,backpackCapacity,backpackFor,equipBackpack,type Backpack,skinTones,partKeys,sourceFor,type PieceId,choices,outfits,activeColors,helmetId,helmets,type RiderColors} from './outfits';
import type {Settings} from './settings';
import {hasExpeditionJacket,jacketUnlockHint} from './expedition-rewards';
import {localProgress} from './save-store';
import {countItems} from './needs';
import {clearJacketPrint,localJacketTexture,readJacketPrint,saveJacketPrint} from './jacket-print';

// Render a still only on opening the panel or changing the outfit. Reuse
// the game's WebGL context, with a separate rig so the ride stays untouched.
export function mountOutfitMenu(renderer:T.WebGLRenderer, settings:Settings, changed:()=>void, printChanged=()=>{},inventory=()=>localProgress().read().data.career.needs){
 const canvas=document.querySelector<HTMLCanvasElement>('#outfit-view')!;
 const scene=new T.Scene();
 const camera=new T.OrthographicCamera(-.64,.64,.96,-.96,.1,10);
 camera.position.set(0,.99,4);camera.lookAt(0,.83,0);
 const key=new T.DirectionalLight(0xffeccd,2.25);
 key.position.set(3,4,4);
 const edge=new T.DirectionalLight(0xc7eaff,2.4);
 edge.position.set(-3,2,-2);
 scene.add(new T.HemisphereLight(0xffffff,0xd3bd99,1.55),key,edge);
 const target=new T.WebGLRenderTarget(canvas.width,canvas.height,{colorSpace:T.SRGBColorSpace,samples:2});
 const ctx=canvas.getContext('2d')!;
 const pixels=new Uint8Array(canvas.width*canvas.height*4);
 const frame=ctx.createImageData(canvas.width,canvas.height);
 let rider:ReturnType<typeof createRider>|undefined;
 let disposed=false;
 let angle=-.49;
 const palette=document.getElementById('rider-colors')!;
 const mix=document.getElementById('mix-parts')!;
 const tones=document.createElement('fieldset');
 tones.id='skin-tones';
 const legend=document.createElement('legend');
 legend.textContent='Tom de pele';
 tones.append(legend);
 skinTones.forEach(({name,color},i)=>{
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='radio';input.name='skin-tone';input.value=String(i);
  input.checked=settings.skinTone===i;
  input.style.backgroundColor='#'+color.toString(16).padStart(6,'0');
  input.onchange=()=>{
   settings.skinTone=i;
   changed();draw();
  };
  label.append(input,name);
  tones.append(label);
 });
 mix.before(tones);
 const hairLabel=document.createElement('label'),hair=document.createElement('select');
 hairLabel.className='bike-choice';
 hair.id='wear-hair';
 hair.add(new Option('Preso (automático)','tied'));
 hair.add(new Option('Solto','loose'));
 hairLabel.append('Cabelo',hair);
 mix.append(hairLabel);
 hair.onchange=()=>{
  if(hair.value==='loose')settings.parts.hair='loose';
  else delete settings.parts.hair;
  angle=previewAngle();
  changed();draw();
 };
 const names={top:'Parte de cima',pants:'Parte de baixo',shoes:'Calçados',gloves:'Luvas'};
 const selectors=partKeys.map(slot=>{
  const label=document.createElement('label'),input=document.createElement('select');
  label.className='bike-choice';
  input.id='wear-'+slot;
  input.onchange=()=>{
   settings.parts[slot]=input.value as PieceId;
   if(slot==='top')angle=previewAngle();
   changed();draw();
  };
  label.append(names[slot],input);
  mix.append(label);
  return input;
 });
 const packLabel=document.createElement('label'),pack=document.createElement('select');
 packLabel.className='bike-choice';
 pack.id='wear-backpack';
 for(const id of Object.keys(backpacks))pack.add(new Option('',id));
 const packHint=document.createElement('small');
 function itemCount(){
  const n=inventory();
  return n?countItems(n):0;
 }
 function refreshPack(){
  const used=itemCount();
  pack.value=backpackFor(settings.parts);
  for(const option of Array.from(pack.options)){
   const id=option.value as Backpack,limit=backpackCapacity[id],excess=used-limit;
   option.disabled=excess>0;
   option.textContent=backpacks[id]+' · '+limit+' itens'+(excess>0?' · excede em '+excess:'');
  }
  packHint.textContent=used+(used===1?' item pessoal':' itens pessoais')+(used>backpackCapacity.none?' · Use ou descarte itens para liberar as opções menores.':'');
 }
 pack.onfocus=refreshPack;
 pack.onpointerdown=refreshPack;
 pack.onchange=()=>{
  if(!equipBackpack(settings.parts,pack.value as Backpack,itemCount())){
   refreshPack();
   return;
  }
  angle=settings.femaleRider&&settings.parts.hair==='loose'?previewAngle():Math.PI-.49;
  changed();draw();
 };
 packLabel.append('Mochila',pack,packHint);
 mix.append(packLabel);
 const printControls=document.createElement('div');
 const printLabel=document.createElement('label');
 const printFile=document.createElement('input');
 printFile.type='file';
 printFile.accept='image/jpeg,image/png,image/webp,image/avif,image/gif';
 printFile.id='jacket-print';
 printLabel.append('Imagem nas costas',printFile);
 const restore=document.createElement('button'),feedback=document.createElement('p');
 restore.type='button';
 restore.textContent='Usar estampa padrão';
 feedback.setAttribute('role','status');
 printControls.append(printLabel,restore,feedback);
 mix.after(printControls);
 const refreshPrint=()=>{
  if(disposed)return;
  angle=Math.PI-.49;
  draw();
  printChanged();
 };
 printFile.onchange=async()=>{
  const file=printFile.files?.[0];
  if(!file)return;
  printFile.disabled=restore.disabled=true;
  try {
   await saveJacketPrint(file);
   feedback.textContent='Estampa salva neste navegador.';
   refreshPrint();
  } catch { feedback.textContent='Não foi possível ler ou salvar esta imagem.' }
  finally {
   printFile.value='';
   printFile.disabled=false;
   restore.disabled=!readJacketPrint();
  }
 };
 restore.onclick=()=>{
  try {
   clearJacketPrint();
   feedback.textContent='';
   refreshPrint();
  } catch { feedback.textContent='Não foi possível apagar a imagem.' }
 };
 function previewAngle(){
  const packed=backpackFor(settings.parts)!=='none';
  if(settings.femaleRider&&settings.parts.hair==='loose')
   return packed||['moletom','redbull','bobojaco'].includes(settings.parts.top??'')?-.49:Math.PI-.49;
  return packed||settings.parts.top==='bobojaco'||settings.parts.top==='couro'?Math.PI-.49:-.49;
 }
 angle=previewAngle();
 let shown='';
 function controls(){
  hairLabel.style.display=settings.femaleRider?'':'none';
  hair.value=settings.parts.hair??'tied';
  refreshPack();
  const [id,pants,shoes,gloves]=partKeys.map(k=>sourceFor(settings,k));
  const jacketUnlocked=hasExpeditionJacket(localProgress().read().data.career);
  printControls.hidden=id!=='couro'||!jacketUnlocked;
  if(!printFile.disabled)restore.disabled=!readJacketPrint();
  const helmet=helmetId(settings),signature=[settings.femaleRider,id,pants,shoes,gloves,helmet,jacketUnlocked].join('/');
  if(shown===signature)return;
  shown=signature;
  partKeys.forEach((slot,i)=>{
   const select=selectors[i];
   select.replaceChildren();
   for(const [key,name] of Object.entries(choices[slot])){
    if(key==='curto'&&!settings.femaleRider)continue;
    const locked=key==='couro'&&!jacketUnlocked;
    const option=new Option(locked?name+' · '+jacketUnlockHint:slot==='pants'&&key==='cria'&&!settings.femaleRider?'Shorts':name,key);
    option.disabled=locked;
    select.add(option);
   }
   select.value=sourceFor(settings,slot);
  });
  palette.replaceChildren();
  const colors=activeColors(settings),p=outfits[id==='curto'||isSneaker(id)?'original':id];
  function group(title:string,isHelmet=false){
   const box=document.createElement('div'),header=document.createElement('div');
   header.className='dye-header';
   const reset=document.createElement('button');
   reset.type='button';
   reset.textContent='Restaurar';
   reset.setAttribute('aria-label','Restaurar '+title.toLowerCase());
   const fields:[PieceId|typeof helmet,keyof RiderColors][]=[];
   reset.disabled=true;
   reset.onclick=()=>{
    for(const [key,slot] of fields)delete settings.riderColors[key]?.[slot];
    shown='';
    changed();draw();
   };
   header.append(title,reset);
   palette.append(header,box);
   box.className='dye-list';
   return (slot:keyof RiderColors,label:string,base:number)=>{
    const key=isHelmet?helmet:sourceFor(settings,slot as keyof typeof names|'trim'|'shoeTrim');
    fields.push([key,slot]);
    if(colors[slot]!==undefined)reset.disabled=false;
    const item=document.createElement('label'),input=document.createElement('input');
    input.type='color';
    input.value='#'+(colors[slot]??base).toString(16).padStart(6,'0');
    const update=()=>{
     (settings.riderColors[key]??={})[slot]=parseInt(input.value.slice(1),16);
     reset.disabled=false;
     draw();
    };
    input.oninput=update;
    input.onchange=()=>{update();changed()};
    item.append(input,label);
    box.append(item);
   };
  }
  const clothing=group('Cores da roupa');
  clothing('top',id==='moletom'||id==='redbull'?'Moletom':['cria','esportivo','casual'].includes(id)?'Camisa':'Jaqueta',p.top);
  if(pants==='baggy')clothing('pants','Calça baggy',outfits.baggy.pants);
  else clothing('pants',pants==='original'?'Calça':'Shorts',pants==='original'?outfits.original.pants:outfits.cria.pants);
  if(shoes==='jordan'){
   clothing('shoes','Air Jordan · Base',jordanColors.shoes);
   clothing('shoeTrim','Air Jordan · Detalhes',jordanColors.shoeTrim);
  }else if(shoes==='airforce'){
   clothing('shoes','Air Force · Base',airForceColors.shoes);
   clothing('shoeTrim','Air Force · Detalhes',airForceColors.shoeTrim);
  }else clothing('shoes',shoes==='cria'?'Chinelo':shoes==='casual'?'Tênis':'Botas',outfits[shoes==='curto'?'original':shoes].shoes);
  if(gloves==='original')clothing('gloves','Luvas',0x684430);
  if(id!=='casual')clothing('trim',id==='cria'?'Gola':'Detalhes',p.trim);
  const paint=group('Cores do capacete',true);
  paint('shell','Casco',helmets[helmet].shell);
  paint('decal','Faixas',helmets[helmet].decal);
 }
 function draw(){
  if(disposed)return;
  controls();
  if(!canvas.clientWidth)return;
  if(!rider){
   rider=createRider(new T.Group());
   scene.add(rider.root);
  }
  rider.setFemale(settings.femaleRider);
  rider.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
  rider.setOutfit(settings.parts,activeColors(settings),settings.skinTone,
   settings.parts.top==='couro'?localJacketTexture(draw):undefined);
  rider.onFoot(0,0,0,angle,1,1,0,0,0);
  const oldTarget=renderer.getRenderTarget(),color=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  try{
   renderer.setRenderTarget(target);
   renderer.setClearColor(0x000000,0);
   renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,canvas.width,canvas.height,pixels);
  }finally{
   renderer.setRenderTarget(oldTarget);
   renderer.setClearColor(color,alpha);
  }
  const row=canvas.width*4;
  for(let y=0;y<canvas.height;y++)frame.data.set(pixels.subarray(y*row,(y+1)*row),(canvas.height-y-1)*row);
  ctx.putImageData(frame,0,0);
 }
 document.getElementById('outfit-turn')!.onclick=()=>{angle+=Math.PI/2;draw()};
 controls();
 const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))draw()});
 observer.observe(canvas);
 return Object.assign(draw,{dispose(){
  disposed=true;
  observer.disconnect();target.dispose();
  for(const control of [tones,hairLabel,packLabel,printControls,...selectors.map(s=>s.parentElement)])control?.remove();
  rider?.root.traverse(node=>{
   if(node instanceof T.Mesh&&node.name==='Estampa da jaqueta de couro'){
    node.geometry.dispose();
    node.material.dispose();
   }
  });
 }});
}
