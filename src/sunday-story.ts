import {rejectPhoto,type Capture} from './sunday-photo';
import {Outing} from './sunday-ride';
import type {RoadNotice} from './road-events';
import type * as T from 'three';
import {distance,type Career,type Site} from './career';
import {PALETTE} from './paint';
import {original,sundayAction,stages,type Action} from './sunday';
import {script,memory,messages,goals} from './sunday-dialogue';
import {Conversation,storyPage,type Choice} from './sunday-ui';
import {SundayWorld,destination,type Places} from './sunday-world';

type Api={
 closures:readonly RoadNotice[];
 state:()=>Career;save:(fn:(s:Career)=>void)=>void;
 traffic:(x:number,z:number)=>boolean;blocked:(x:number,z:number)=>boolean;
 riding:()=>boolean;speed:()=>number;
 clear:()=>void;engine:()=>void;canTalk:()=>boolean;
 route:(site:Site|null)=>void;solo:()=>boolean;morning:()=>void;
};
export function createStory(scene:T.Scene,places:Places,api:Api){
 const world=new SundayWorld(scene,places);
 const ui=new Conversation(api.clear,interact);
 const current=()=>api.state().sunday;
 let index=0,outing:Outing|undefined;
 let lastLine=-Infinity,said=false,stopSoon=false,retryAt=0;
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
   said=stopSoon=false;retryAt=0;
  }
  if(!dt||!api.riding()){outing.speed=0;outing.lean=0;return}
  const now=performance.now();
  if(outing.tick(dt,player,api.traffic,api.blocked,api.closures)){
   if(now>=retryAt){
    retryAt=now+5000;
    const nextGoal=goals[s.step+1];
    if(act(stages[s.step])){ui.say(nextGoal);outing=undefined}
   }
   return;
  }
  if(now>=retryAt&&outing.metres-(s.metres??0)>=120){
   if(!act('checkpoint',Math.floor(outing.metres)))retryAt=now+3000;
  }
  if(now-lastLine<45000||distance(player,outing.position)>40)return;
  let line;
  if(outing.step===10&&outing.length-outing.metres<135&&!stopSoon){
   stopSoon=true;line=script.break;
  }else if(api.speed()>outing.limit+1&&distance(player,outing.position)<20)line=script.slow;
  else if(!said&&outing.metres>outing.length*.33){
   said=true;line=outing.step===10?script.vale:script.happy;
  }
  if(line){ui.say('Firmino · '+line[0].text,8000);lastLine=now}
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
   if(s.paused)ui.banner.hidden=true;
   if(old!==s.step&&messages.some(m=>m.step===s.step)&&s.step!==16)
    ui.say('Marina · Nova mensagem em Histórias\n'+goals[s.step]);
   return true;
  }catch{ui.say('Não foi possível salvar. Tente novamente.');return false}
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
     ui.show(script.accepted,nothing);ui.say('Monetra · R$ 180 reservados para a peça\n'+goals[2]);
    }}],['Deixar para depois',()=>act('pause')]
   ]);
   case 'part':return ui.show(script.part,()=>{if(act(stage))ui.say('Monetra · R$ 180 pagos a Zé. Peça guardada.\n'+goals[3])});
   case 'install':{
    const repair=(skip=false)=>{
     if(!act(stage))return;
     api.engine();transition();
     if(!skip)ui.show(script.started,nothing);
     ui.say('A Pop voltou a funcionar! + R$ 150 · Marina enviou mensagens.');
    };
    return ui.show(script.install,repair,[],()=>repair(true));
   }
   case 'papers':return ui.show(script.papers,()=>{
    if(act(stage))ui.say('Monetra · Marina reservou R$ 120.\n'+goals[5]);
   });
   case 'register':return ui.show(script.register,()=>{if(act(stage))ui.say(goals[6])});
   case 'officer':return ui.show(script.officer,()=>act(stage));
   case 'paint':{
    const paint=(hex:string)=>{
     if(!act(stage,hex))return;
     transition();
     ui.show([...(hex===original?script.original:script.custom),...script.clean],()=>ui.say(goals[8]));
    };
    return ui.show(script.paint,nothing,[
     ['Restaurar a cor original',()=>paint(original)],
     ['Escolher nova cor',()=>ui.show(script.paint.slice(-1),nothing,
      PALETTE.map((hex,i)=>[['Azul','Vermelho','Amarelo','Branco','Preto','Verde','Laranja','Roxo'][i],()=>paint(hex)]))]
    ]);
   }
   case 'invite':return ui.show(script.invite,()=>{
    if(act(stage))ui.say(goals[9]);
   });
   case 'coffee':return ui.show(script.coffee,()=>{if(act(stage))ui.say(goals[12])});
   case 'arrive':return ui.show(script.arrive,()=>{if(act(stage))ui.say(goals[14])});
   case 'thanks':return ui.show(script.thanks,()=>{
    if(act(stage)){
     ui.say('HISTÓRIAS DO VALE · Domingo de Manhã\nHistória concluída · + R$ 250\nLembrança desbloqueada · Feito para ir devagar\n'+memory,9000);
     window.setTimeout(()=>{if(current()?.step===16)ui.say('Marina · '+script.end[0].text)},9200);
    }
   });
   case 'ready':{
    const options:Choice[]=[['Partir agora',()=>act(stage)]];
    if(api.solo())options.push(['Amanhã às 7h · avançar calendário',()=>{
     if(!api.solo())return;
     try{api.morning();act(stage)}catch{ui.say('Não foi possível avançar o calendário.')}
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
   const label=(step===2?'Zé da Peça':step===6?'Policial':step===5?'Regularizar a Pop':'Seu Firmino')+' · U / A';
   if(ui.prompt.textContent!==label)ui.prompt.textContent=label;
  }
 }
 return {ui,page,capture,update,marker,interact};
}
