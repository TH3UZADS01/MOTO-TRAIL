import {journal,type Sunday} from './sunday';
import {goals,memory,messages,titles,type Line} from './sunday-dialogue';
import './sunday.css';

function element<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text=''){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
}
export type Choice=[string,()=>void];
function button(parent:HTMLElement,[label,action]:Choice){
 const b=element(parent,'button',label);b.onclick=action;return b;
}
export function storyPage(parent:HTMLElement,s:Sunday|undefined,actions:Choice[]){
 const j=journal(s),step=s?.step??0;
 const page=element(parent,'section');page.className='sunday-page';
 element(page,'small','HISTÓRIAS DO VALE · '+j.status);
 element(page,'h2','Domingo de Manhã');
 element(page,'p','A antiga Pop de Seu Firmino está parada há anos. Ajude o mecânico aposentado a reencontrar a estrada.');
 titles.forEach((title,i)=>element(page,'div',([4,9,16][i]<=step?'✓ ':j.mission===i+1?'› ':'○ ')+(i+1)+' · '+title));
 element(page,'h3',goals[step]);
 for(const choice of actions)button(page,choice);
 if(j.keepsake){
  element(page,'p',memory);
  element(page,'h3','Histórico · Domingo de Manhã concluída');
 }
 if(step>=2){
  const pix=element(page,'article');pix.className='story-pix';
  element(pix,'strong','M  Monetra · Pix da história');
  element(pix,'div','Firmino · R$ 180 · '+(j.paidPart?'Pago a Zé':'Reservado para a peça'));
  if(step>=5)element(pix,'div','Marina · R$ 120 · '+(j.registered?'Pago ao DETRAN':'Reservado para documentos'));
  if(j.part)element(pix,'b','Peça guardada · sem peso de carga');
  if(j.reward1)element(pix,'div','Recebido na carteira · R$ 150'+(j.reward3?' + R$ 250':''));
 }
 if(s?.souvenir)element(page,'p','✓ Foto da restauração');
 if(j.finalPhoto)element(page,'p','✓ Foto do passeio');
 if(step)element(page,'h3','Mensagens de Marina');
 for(const group of [...messages].reverse())if(step>=group.step)
  for(const line of group.lines)element(page,'blockquote',line.text);
}
export class Conversation{
 dialog=element(document.body,'dialog');
 prompt=element(document.body,'button');
 banner=element(document.body,'aside');
 private timer=0;
 constructor(private clear:()=>void,open:()=>void){
  this.dialog.className='story-talk';this.dialog.setAttribute('aria-label','Histórias do Vale');
  this.prompt.className='story-prompt';this.prompt.onclick=open;this.prompt.hidden=true;
  this.banner.className='story-banner';this.banner.hidden=true;this.banner.setAttribute('role','status');
  this.dialog.addEventListener('close',clear);
  window.addEventListener('keydown',e=>{
   if(!this.dialog.open){
    if(e.code==='KeyU'&&!e.repeat&&!this.prompt.hidden&&!document.querySelector('dialog[open]'))open();
    else return;
   }else if(!e.repeat){
    if(e.key==='Escape')this.dialog.close();
    else if(e.key==='Enter'||e.key===' ')this.pad(false,false,true,false);
    else if(e.key.toLowerCase()==='p')this.dialog.querySelector<HTMLButtonElement>('[data-skip]')?.click();
    else if(e.key==='Tab'||e.key.startsWith('Arrow'))this.pad(!e.shiftKey&&!['ArrowLeft','ArrowUp'].includes(e.key),e.shiftKey||['ArrowLeft','ArrowUp'].includes(e.key),false,false);
   }
   e.preventDefault();e.stopImmediatePropagation();
  },true);
 }
 say(text:string,ms=6500){
  clearTimeout(this.timer);this.banner.hidden=false;this.banner.textContent=text;
  this.timer=window.setTimeout(()=>this.banner.hidden=true,ms);
 }
 pad(next:boolean,prev:boolean,ok:boolean,back:boolean){
  const buttons=Array.from(this.dialog.querySelectorAll('button'));
  if(back){this.dialog.close();return}
  if(!buttons.length)return;
  const index=Math.max(0,buttons.indexOf(document.activeElement as HTMLButtonElement));
  if(ok)buttons[index].click();
  else if(next||prev)buttons[(index+(next?1:-1)+buttons.length)%buttons.length].focus();
 }
 show(lines:Line[],finish:()=>void,choices:Choice[]=[],onSkip=finish){
  const d=this.dialog;
  this.clear();this.prompt.hidden=true;
  if(!d.open)d.showModal();
  const end=(fn:()=>void)=>{d.close();fn()};
  const draw=(i:number)=>{
   const line=lines[i];d.replaceChildren();
   element(d,'strong',line.speaker+'  ·  '+(i+1)+' / '+lines.length);
   element(d,'p',line.text);
   const row=element(d,'div');
   if(i===lines.length-1&&choices.length){
    for(const [label,fn] of choices)button(row,[label,()=>end(fn)]);
   }else{
    button(row,['Continuar',()=>i+1<lines.length?draw(i+1):end(finish)]);
    button(row,['Pular conversa · P',()=>choices.length?draw(lines.length-1):end(onSkip)]).dataset.skip='';
   }
   element(d,'small','Enter / A · Confirmar   —   Tab / Direcional · Escolher   —   Esc · Sair');
   row.querySelector('button')?.focus();
  };
  draw(0);
 }
}
