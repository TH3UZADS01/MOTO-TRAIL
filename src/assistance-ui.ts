import * as T from 'three';
import {jumpDuration} from './assistance-rules.mjs';
import type {AssistanceKind,AssistanceView} from './network';

type Point={x:number;y:number;z:number};
export function assistanceUi(scene:T.Scene,act:()=>void,dismiss:()=>void){
 const panel=document.createElement('aside');
 panel.hidden=true;panel.className='assist-panel';panel.setAttribute('aria-live','polite');
 const label=document.createElement('span'),confirm=document.createElement('button'),
  refuse=document.createElement('button'),bar=document.createElement('progress');
 for(const button of [confirm,refuse])button.type='button';
 confirm.onclick=act;refuse.onclick=dismiss;bar.max=1;
 panel.append(label,bar,confirm,refuse);document.querySelector('#hud')!.append(panel);
 const cables=[0x22292e,0xe84638].map(color=>{
  const points=new T.BufferAttribute(new Float32Array(21),3);
  const line=new T.Line(new T.BufferGeometry().setAttribute('position',points),new T.LineBasicMaterial({color}));
  line.frustumCulled=false;line.visible=false;scene.add(line);return {line,points};
 });
 function update(active:AssistanceView|undefined,candidate:{kind:AssistanceKind;name:string}|undefined,clock:number,from:Point,to?:Point){
  panel.hidden=!active&&!candidate;
  const pending=active?.phase==='pending',charging=active?.phase==='active'&&active.kind==='jump';
  const pendingReceiver=pending&&!active?.requester;
  const jump=(active?.kind??candidate?.kind)==='jump';
  label.textContent=active?(pending?(active.requester?'Aguardando '+active.name:active.name+(jump?' pediu uma chupeta.':' ofereceu ajuda no tranco.')):
   charging?(active.paused?'Cabos conectados · aguardando a sala':'Cabos conectados'):active.power?'Empurrando juntos':
   active.requester?'Vá para o outro lado da moto e segure o avanço':'Pegue a moto · P / toque · Segure a embreagem e avance'):
   candidate?.name??'';
  confirm.hidden=!!active&&!pendingReceiver;
  confirm.textContent=pendingReceiver?'Aceitar · F / A / ✕':jump?'Pedir chupeta · F / A / ✕':'Oferecer empurrão · F / A / ✕';
  refuse.hidden=!active;refuse.textContent=pendingReceiver?'Recusar · Esc':'Cancelar · Esc';
  bar.hidden=!charging;
  if(charging&&!active.paused)bar.value=T.MathUtils.clamp(1-((active.until??clock)-clock)/jumpDuration,0,1);
  cables.forEach(({line,points},wire)=>{
   line.visible=!!charging&&!!to;
   if(!line.visible||!to)return;
   for(let i=0;i<7;i++){
    const t=i/6,drop=Math.sin(Math.PI*t)*.29;
    points.setXYZ(i,T.MathUtils.lerp(from.x,to.x,t)+(wire-.5)*.085,
     T.MathUtils.lerp(from.y,to.y,t)+.61-drop,T.MathUtils.lerp(from.z,to.z,t));
   }
   points.needsUpdate=true;
  });
 }
 return {update};
}
