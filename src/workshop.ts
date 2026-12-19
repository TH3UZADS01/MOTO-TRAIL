import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {DEFAULT_COLORS,PALETTE,applyBikeColor} from './paint';
import {cash,prices,type Equipment} from './career';
import type {VehicleId} from './vehicles';
import type {BikeStyle} from './bike-style';
import {plate} from './license';
import {localProgress} from './save-store';

type Design=BikeStyle & {color:string};

// A separate clean bike lets the player try changes without mutating the
// parked bike, its dirt, or the saved equipment before payment.
export function workshop(dialog:HTMLElement,renderer:T.WebGLRenderer,id:VehicleId,gear:Equipment,color:string,money:number,buy:(v:Design)=>void){
 const initial:Design={color,finish:gear.finish,rimColor:gear.rimColor,boxColor:gear.boxColor,mirrors:gear.mirrors};
 let draft={...initial},angle=1.18,closeUp=false;
 const panel=document.createElement('div');
 panel.className='workshop';
 panel.innerHTML=`
 <canvas width="680" height="340" aria-label="Prévia da moto"></canvas>
 <div class="turn-bike"><button type="button">↶ Girar</button><button type="button" class="detail">Ver guidão</button><button type="button">Girar ↷</button></div>
 <label>Carroceria<input type="color"></label><div class="paint-palette"></div>
 <label>Acabamento<select><option value="">Original</option><option value="fosco">Fosco</option><option value="brilho">Brilhante</option><option value="metalico">Metálico</option></select></label>
 <label><span><input type="checkbox"> Frisos nas rodas</span><input type="color" aria-label="Cor dos frisos"></label>
 <label>Retrovisores<select class="mirrors"><option value="">${id==='r1200gs'?'R 1200 GS · de fábrica':'Originais'}</option>${id==='r1200gs'?'':'<option value="r1200gs">BMW R 1200 GS</option>'}</select></label>
 <label>Baú<input type="color"></label>
 <small></small><button class="factory">Cores de fábrica</button><button class="buy"></button>`;
 dialog.append(panel);
 const canvas=panel.querySelector('canvas')!,ctx=canvas.getContext('2d')!;
 const [body,toggle,rims,box]=Array.from(panel.querySelectorAll('input'));
 const finish=panel.querySelector('select')!,buyButton=panel.querySelector<HTMLButtonElement>('.buy')!;
 const preview=createBike(id,plate(localProgress().read().progressId,id));
 const mirrors=panel.querySelector<HTMLSelectElement>('.mirrors')!;
 mirrors.disabled=id==='r1200gs';
 mirrors.onchange=()=>{draft.mirrors=mirrors.value==='r1200gs'?'r1200gs':undefined;draw()};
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
  applyBikeColor(preview,draft.color);preview.applyStyle(draft);
  camera.zoom=closeUp?2.4:.9;
  camera.updateProjectionMatrix();
  if(closeUp){
   const y=({sahara:1.32,ktm450:1.29,africaTwin:1.26,r1200gs:1.28,gsx750:1.06,twister:1.07} as Partial<Record<VehicleId,number>>)[id]??1.16;
   camera.position.set(0,y+.78,-3);camera.lookAt(0,y,.27);
  }else{
   camera.position.set(4*Math.sin(angle),1.42,4*Math.cos(angle));camera.lookAt(0,.72,0);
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
  buyButton.disabled=money<prices.paint||Object.keys(initial).every(k=>draft[k as keyof Design]===initial[k as keyof Design]);
 }
 function sync(){
  mirrors.value=draft.mirrors??'';
  body.value=draft.color;finish.value=draft.finish??'';
  toggle.checked=!!draft.rimColor;rims.value=draft.rimColor??draft.color;
  rims.disabled=!toggle.checked;box.value=draft.boxColor??'#293036';
  draw();
 }
 box.parentElement!.hidden=!gear.box;
 panel.querySelector('small')!.textContent=money<prices.paint?'Saldo insuficiente':gear.box?'A pintura inclui o baú.':'Instale um baú em Serviços para pintar a tampa e a caixa.';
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
 panel.querySelector<HTMLButtonElement>('.factory')!.onclick=()=>{draft={color:DEFAULT_COLORS[id],rimColor:undefined,finish:undefined,boxColor:undefined,mirrors:draft.mirrors};sync()};
 buyButton.textContent='Aplicar visual · '+cash(prices.paint);
 buyButton.onclick=()=>buy({...draft});
 // TextureLoader finishes after the first render on uncached models.
 const pending=new Set<T.Texture>();
 preview.root.traverse(o=>{
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial){
   for(const texture of [o.material.map,o.material.roughnessMap])if(texture&&!texture.image)pending.add(texture);
  }
 });
 sync();
 const timer=pending.size?window.setInterval(()=>{
  const before=pending.size;
  for(const texture of pending)if(texture.image)pending.delete(texture);
  if(before!==pending.size)draw();
  if(!pending.size)clearInterval(timer);
 },125):undefined;
 return ()=>{clearInterval(timer);target.dispose();disposeBike(preview)};
}
