import {rejectPhoto,type Capture} from './sunday-photo';
import {Outing} from './sunday-ride';
import type {RoadNotice} from './road-events';
import type * as T from 'three';
import {distance,type Career,type Site} from './career';
import {PALETTE} from './paint';
import {original,sundayAction,stages,type Action} from './sunday';
import {script} from './sunday-dialogue';
import {Conversation,storyPage,type Choice} from './sunday-ui';
import {SundayWorld,destination,type Places} from './sunday-world';

type Api={
 closures:readonly RoadNotice[];
 state:()=>Career;save:(fn:(s:Career)=>void)=>void;
 traffic:(x:number,z:number)=>boolean;blocked:(x:number,z:number)=>boolean;
 riding:()=>boolean;
 clear:()=>void;engine:()=>void;canTalk:()=>boolean;
 route:(site:Site|null)=>void;solo:()=>boolean;morning:()=>void;
};
export function createStory(scene:T.Scene,places:Places,api:Api){
 const world=new SundayWorld(scene,places);
 const ui=new Conversation(api.clear,interact);
 const current=()=>api.state().sunday;
 let index=0,outing:Outing|undefined;
 let retryAt=0;
 function capture(c:Capture){
  const s=current();
  if(!s||s.paused||s.step!==14&&(s.step!==8||s.souvenir))return;
  const both=s.step===14;
  const reason=rejectPhoto(c,world.pop?.root,both);
  if(reason)return reason;
  if(!act(both?'photo':'optional'))return 'Não foi possível registrar a foto.';
  return 'Foto registrada! Fale com Firmino. Baixe para guardar a imagem.';
 }
 function ride(player:{x:number;z:number},dt:number){
  const s=current();
  if(!s||s.step!==10&&s.step!==12){outing=undefined;return}
  if(s.paused)return;
  if(!outing||outing.step!==s.step){
   outing=s.step===10?new Outing(10,places.workshop,places.coffee,s.metres):
     new Outing(12,places.coffee,places.lookout,s.metres);
   retryAt=0;
  }
  if(!dt||!api.riding()){outing.speed=0;outing.lean=0;return}
  const now=performance.now();
  if(outing.tick(dt,player,api.traffic,api.blocked,api.closures)){
   if(now>=retryAt){
    retryAt=now+5000;
    if(act(stages[s.step]))outing=undefined;
   }
   return;
  }
  if(now>=retryAt&&outing.metres-(s.metres??0)>=120){
   if(!act('checkpoint',Math.floor(outing.metres)))retryAt=now+3000;
  }
 }
 function goal():Site{
  if(outing&&outing.step===current()?.step)return outing.position;
  return destination(places,current()?.step??0);
 }
 function marker(){
  const s=current();
  return s&&!s.paused&&s.step<16?goal():null;
 }
 function act(action:Action,value?:number|string){
  try{
   const old=current()?.step;
   api.save(c=>sundayAction(c,action,value));
   const s=current()!;
   if(old!==s.step||s.paused)api.route(null);
   return true;
  }catch{return false}
 }
 function page(parent:HTMLDialogElement){
  const s=current();
  const actions:Choice[]=[];
  if(s?.step!==16){
   actions.push([!s?'Iniciar história':s.paused?'Retomar história':'Pausar história',()=>{
    act(!s?'start':s.paused?'resume':'pause');parent.close();
   }]);
   if(marker())actions.push(['GPS · '+goal().name,()=>{api.route(goal());parent.close()}]);
  }
  storyPage(parent,s,actions);
 }
 const nothing=()=>{};
 function interact(){
  if(!api.canTalk()||ui.prompt.hidden)return;
  if(!current()&&!act('start'))return;
  const stage=stages[current()!.step];
  switch(stage){
   case 'meet':return ui.show(script.meet,()=>act(stage));
   case 'offer':return ui.show(script.offer,nothing,[
    ['Ajudar Seu Firmino',()=>{if(act(stage)){
     ui.show(script.accepted,nothing);
    }}],['Deixar para depois',()=>act('pause')]
   ]);
   case 'part':return ui.show(script.part,()=>act(stage));
   case 'install':{
    const repair=(skip=false)=>{
     if(!act(stage))return;
     api.engine();transition();
     if(!skip)ui.show(script.started,nothing);
    };
    return ui.show(script.install,repair,[],()=>repair(true));
   }
   case 'papers':return ui.show(script.papers,()=>act(stage));
   case 'register':return ui.show(script.register,()=>act(stage));
   case 'officer':return ui.show(script.officer,()=>act(stage));
   case 'paint':{
    const paint=(hex:string)=>{
     if(!act(stage,hex))return;
     transition();
     ui.show([...(hex===original?script.original:script.custom),...script.clean],nothing);
    };
    return ui.show(script.paint,nothing,[
     ['Restaurar a cor original',()=>paint(original)],
     ['Escolher nova cor',()=>ui.show(script.paint.slice(-1),nothing,
      PALETTE.map((hex,i)=>[['Azul','Vermelho','Amarelo','Branco','Preto','Verde','Laranja','Roxo'][i],()=>paint(hex)]))]
    ]);
   }
   case 'invite':return ui.show(script.invite,()=>act(stage));
   case 'coffee':return ui.show(script.coffee,()=>act(stage));
   case 'arrive':return ui.show(script.arrive,()=>act(stage));
   case 'thanks':return ui.show(script.thanks,()=>act(stage));
   case 'ready':{
    const options:Choice[]=[['Partir agora',()=>act(stage)]];
    if(api.solo())options.push(['Amanhã às 7h · avançar calendário',()=>{
     if(!api.solo())return;
     try{api.morning()}catch{return}
     act(stage);
    }]);
    return ui.show(script.ready,nothing,options);
   }
   case 'done':return ui.show([script.done[index++%script.done.length]],nothing);
  }
 }
 function transition(){
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   document.querySelector('#scene canvas')?.animate([{opacity:1},{opacity:.15},{opacity:1}],600);
 }
 function update(player:{x:number;z:number},dt:number){
  ride(player,dt);
  const s=current(),step=s?.step??0;
  const target=goal();
  world.draw(s,player,target,outing?.yaw??0,outing?.speed??0,dt,outing?.lean??0);
  const show=!s?.paused&&![10,12,14].includes(step)&&distance(player,target)<5&&api.canTalk()&&!ui.dialog.open;
  ui.prompt.hidden=!show;
  if(show){
   const label=(step===2?'Zé da Peça':step===6?'Policial':step===5?'Regularizar a Pop':'Seu Firmino')+' · F / A / ✕';
   if(ui.prompt.textContent!==label)ui.prompt.textContent=label;
  }
 }
 return {ui,page,capture,update,marker,interact};
}
