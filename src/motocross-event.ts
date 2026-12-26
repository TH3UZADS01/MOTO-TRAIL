import * as T from 'three';
import {cash,type openCareer} from './career';
import {dateLabel,today} from './finance';
import {ground} from './terrain';
import {MotocrossLap,motocrossGates,motocrossStart} from './motocross-lap';
import {isMotocrossSunday,latestMotocrossSunday,leaderboard,motocrossTimingVersion,validLapTime,type MotocrossTiming} from './motocross-results.mjs';
import {enterMotocross,finishMotocross,raceFee,readRaceWinner,recordMotocrossLap,roomRaceDay,soloRaceResult,type RaceEntry} from './motocross';
import type {RideNetwork} from './network';

type Point={x:number;z:number};
type Store=ReturnType<typeof openCareer>;
const format=(ms:number)=>Math.floor(ms/60000)+':'+(ms/1000%60).toFixed(3).padStart(6,'0');

function trackSign(scene:T.Scene){
 const canvas=document.createElement('canvas');
 canvas.width=512;
 canvas.height=160;
 const ink=canvas.getContext('2d')!;
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 const board=new T.Mesh(new T.PlaneGeometry(5,1.56),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
 const x=motocrossStart.x+motocrossStart.dz*5,z=motocrossStart.z-motocrossStart.dx*5;
 const floor=ground(x,z);
 board.position.set(x,floor+2.6,z);
 board.rotation.y=Math.atan2(motocrossStart.dx,motocrossStart.dz);
 scene.add(board);
 const post=new T.Mesh(new T.BoxGeometry(.15,2.5,.15),new T.MeshStandardMaterial({color:0x352c24}));
 post.position.set(x,floor+1.25,z);
 scene.add(post);
 const positions:number[]=[],colors:number[]=[];
 for(let row=0;row<2;row++)for(let tile=0;tile<10;tile++){
  const shade=(row+tile)%2?.11:.86;
  for(const [column,line] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
   const side=(tile+column-5)*.52,along=(row+line-1)*.28;
   const x=motocrossStart.x+side*motocrossStart.dz+along*motocrossStart.dx;
   const z=motocrossStart.z-side*motocrossStart.dx+along*motocrossStart.dz;
   positions.push(x,ground(x,z)+.06,z);colors.push(shade,shade,shade);
  }
 }
 const line=new T.BufferGeometry();
 line.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 line.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 scene.add(new T.Mesh(line,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
 let displayed='';
 return (text:string)=>{
  if(text===displayed)return;
  displayed=text;
  ink.fillStyle='#192d27';
  ink.fillRect(0,0,512,160);
  ink.strokeStyle='#d3a765';ink.lineWidth=6;ink.strokeRect(7,7,498,146);
  ink.textAlign='center';ink.fillStyle='#fff2d2';ink.font='bold 38px sans-serif';
  ink.fillText('MOTOCROSS',256,68);
  ink.font='bold 25px sans-serif';
  ink.fillText(text,256,113,468);
  map.needsUpdate=true;
 };
}

function garageTrophy(scene:T.Scene,at:Point){
 const trophy=new T.Group();
 trophy.name='Troféu do Motocross de Domingo';
 trophy.position.set(at.x,ground(at.x,at.z)+.02,at.z);
 const wood=new T.MeshStandardMaterial({color:0x35251d,roughness:.65});
 const gold=new T.MeshStandardMaterial({color:0xe9b854,metalness:.72,roughness:.27});
 const stand=new T.Mesh(new T.BoxGeometry(.38,.82,.38),wood);
 stand.position.y=.41;
 const base=new T.Mesh(new T.BoxGeometry(.26,.08,.21),wood);
 base.position.y=.86;
 const stem=new T.Mesh(new T.CylinderGeometry(.038,.054,.15,10),gold);
 stem.position.y=.965;
 const cup=new T.Mesh(new T.LatheGeometry([
  new T.Vector2(0,0),new T.Vector2(.053,0),new T.Vector2(.087,.04),
  new T.Vector2(.12,.12),new T.Vector2(.12,.14),new T.Vector2(.106,.14),
  new T.Vector2(.08,.05),new T.Vector2(0,.025),
 ],16),gold);
 cup.position.y=1.025;
 trophy.add(stand,base,stem,cup);
 for(const side of [-1,1]){
  const handle=new T.Mesh(new T.TorusGeometry(.055,.011,8,14),gold);
  handle.scale.y=1.28;
  handle.position.set(side*.107,1.10,0);
  trophy.add(handle);
 }
 trophy.visible=false;
 scene.add(trophy);
 return trophy;
}

export function mountMotocross(scene:T.Scene,store:Store,network:RideNetwork,garage:Point,
 accountTiming:()=>Promise<MotocrossTiming|0>,onOpen:()=>void,onClose:()=>void){
 const lap=new MotocrossLap(),sign=trackSign(scene),trophy=garageTrophy(scene,garage);
 const button=document.createElement('button');
 button.className='primary motocross-open';
 button.textContent='Motocross';
 button.hidden=true;
 const stopwatch=document.createElement('output');
 stopwatch.className='motocross-clock';
 stopwatch.hidden=true;
 document.getElementById('hud')!.append(button,stopwatch);
 const dialog=document.createElement('dialog');
 dialog.className='career-dialog';
 dialog.setAttribute('aria-label','Motocross de Domingo');
 const title=document.createElement('h2');
 title.textContent='Motocross de Domingo';
 const status=document.createElement('p'),ranking=document.createElement('ol');
 const enter=document.createElement('button'),close=document.createElement('button');
 enter.className='motocross-enter';
 enter.type=close.type='button';close.textContent='Voltar para a pista';
 dialog.append(title,status,ranking,enter,close);
 document.body.append(dialog);
 close.onclick=()=>dialog.close();
 dialog.onclose=onClose;

 let day=-1,near=false,checked=false,busy=false,lastUi=0,nextResult=0;
 let access:MotocrossTiming|0=0;
 const currentTiming=()=>network.active&&network.motocrossVersion?network.motocrossTiming:access||motocrossTimingVersion;
 let practiceMs:number|undefined;
 const activeEntry=()=>{
  const entry=store.state.motocross?.entry;
  if(entry?.day===day&&entry.room===(network.active?network.session?.instance:undefined))return entry;
 };
 const currentBoard=()=>{
  const online=network.active&&network.motocross?.day===day?network.motocross.list:[];
  const entry=activeEntry(),localId='rider:'+(network.session?.id??'local');
  const others=online.filter(row=>row.id!==localId);
  const mine=entry?.ms?[{id:localId,name:'Você',ms:entry.ms}]:[];
  return leaderboard(day,[...others,...mine],currentTiming());
 };
 function render(error?:string){
  const sunday=isMotocrossSunday(day);
  const progress=store.state.motocross,active=activeEntry();
  const missingOnline=network.active&&(!network.connected||network.motocrossVersion!==1||network.assistAccount&&!network.cloudMotocross);
  const alreadyEntered=((network.active?progress?.onlineDay:progress?.soloDay)??-1)>=day;
  status.textContent=error??(!sunday?'Treino livre. A classificação abre no domingo.':
   active?'Inscrição confirmada. Atravesse a linha na direção da pista. Vale sua melhor volta.':
   progress?.entry?'Aguardando o resultado da inscrição anterior. Você pode treinar enquanto isso.':
   missingOnline?'A classificação online aguarda o servidor da sala.':
   !access?(checked?'Classificação da conta indisponível. Treino livre.':'Verificando a classificação da conta…'):
   'Domingo '+dateLabel(day)+' · Tentativas ilimitadas · Prêmio ao encerrar');
  ranking.replaceChildren();
  if(sunday){
   for(const row of currentBoard()){
    const item=document.createElement('li');
    item.textContent=row.name+' · '+format(row.ms);
    ranking.append(item);
   }
  }
  enter.hidden=!sunday||!!progress?.entry||alreadyEntered;
  enter.disabled=enter.hidden||busy||!near||!access||!!missingOnline;
  enter.textContent=raceFee(progress)?'Inscrever-se · '+cash(raceFee(progress)):'Primeira inscrição grátis';
 }
 button.onclick=()=>{
  if(document.querySelector('dialog[open]'))return;
  onOpen();dialog.showModal();render();
  if(!checked||access!==motocrossTimingVersion)void accountTiming().then(result=>{checked=true;access=result;if(dialog.open)render()}).catch(()=>{checked=true;access=0;render()});
 };
 enter.onclick=async()=>{
  if(enter.hidden||enter.disabled)return;
  const entry:RaceEntry={day};
  let errorMessage:string|undefined;
  busy=true;
  render();
  try{
   if(store.state.money<raceFee(store.state.motocross))throw Error('Saldo insuficiente.');
   if(network.active){
    const room=network.session?.instance;
    if(!room||!network.connected||!network.motocrossVersion)throw Error('Sala indisponível.');
    entry.room=room;
    entry.key=crypto.randomUUID();
    if(!await network.enterMotocross(entry.key))throw Error('O servidor não confirmou a inscrição.');
   }
   if(entry.day!==day)throw Error('O domingo terminou.');
   await store.change(s=>enterMotocross(s,entry));
   lap.reset();practiceMs=undefined;
  }catch(error){errorMessage=error instanceof Error?error.message:'Inscrição indisponível.'}
  finally{busy=false;render(errorMessage)}
 };

 async function settle(entry:RaceEntry,timing:MotocrossTiming){
  if(entry.room){
   const result=await network.motocrossResult(entry);
   if(!result||!readRaceWinner(result.winner)||!Number.isInteger(result.rank)||result.rank<0||result.rank>22)return;
   const best=result.ms;
   if(validLapTime(best)&&best<(store.state.motocross?.entry?.ms??Infinity))
    await store.change(s=>recordMotocrossLap(s,entry,best));
   await store.change(s=>finishMotocross(s,entry,result));
  }else await store.change(s=>finishMotocross(s,entry,soloRaceResult(entry,timing)));
 }
 return {
  update(now:number,position:Point,driving:boolean){
   const nextDay=network.active?roomRaceDay(network.clock):today(store.state);
   if(day!==nextDay){day=nextDay;lap.reset();practiceMs=undefined}
   const nearStart=Math.hypot(position.x-motocrossStart.x,position.z-motocrossStart.z)<54;
   if(near!==nearStart){near=nearStart;button.hidden=!near}
   if(!driving){if(lap.active||near)lap.reset()}
   else if(near||lap.active){
    const ms=lap.sample(position,now),entry=activeEntry();
    if(ms!==undefined){
     practiceMs=ms;
     if(entry&&ms<(entry.ms??Infinity)){
      try{
       if(entry.room)network.sendMotocrossLap(ms);
       else store.changeNow(s=>recordMotocrossLap(s,entry,ms));
      }catch{/* The player can make another attempt after a save conflict. */}
     }
    }
   }else lap.reset();
   if(now-lastUi<150)return;
   lastUi=now;
   const progress=store.state.motocross,entry=progress?.entry;
   const id=network.session?.id;
   const sharedBest=id&&entry?.room===network.session?.instance&&entry?.day===network.motocross?.day
    ?network.motocross?.list.find(row=>row.id==='rider:'+id)?.ms:undefined;
   if(entry&&validLapTime(sharedBest)&&sharedBest<(entry.ms??Infinity)){
    try{store.changeNow(s=>recordMotocrossLap(s,entry,sharedBest))}catch{/* Retry on the next snapshot. */}
   }
   const expired=entry&&entry.day<(entry.room?roomRaceDay(network.clock):today(store.state));
   if(expired&&now>=nextResult){
    nextResult=now+12000;
    void accountTiming().then(timing=>{if(timing)return settle(entry,timing)}).catch(()=>{});
   }
   const winner=network.active?network.motocross?.winner:progress?.winner;
   const latest=latestMotocrossSunday(day);
   const last=latest>=0&&latest<day?(winner?.day===latest?winner:leaderboard(latest,[],currentTiming())[0]):undefined;
   sign(last?last.name+' · '+format(last.ms):isMotocrossSunday(day)?'DOMINGO · CONTRA O RELÓGIO':'TREINO LIVRE');
   trophy.visible=progress?.trophy===true;
   stopwatch.hidden=!lap.active&&!(near&&practiceMs!==undefined);
   if(!stopwatch.hidden)stopwatch.textContent=lap.active
    ?format(lap.elapsed(now))+' · '+lap.checkpoint+'/'+motocrossGates.length
    :'Última volta · '+format(practiceMs!);
   if(dialog.open)render();
  },
 };
}
