import './style.css';
import './title-menu.css';
import {mountInterface,roomDetails} from './interface';
import {Controller} from './input';
import {multiplayerUrl} from './network';

mountInterface();
const el=(id:string)=>document.getElementById(id)!;
const field=(id:string)=>el(id) as HTMLInputElement;
const screenLoader=document.getElementById('loading')!;
const loadingPhoto=new Image();
loadingPhoto.alt='';
loadingPhoto.fetchPriority='low';
loadingPhoto.src='/gsx-caramelo.png';
// Keep the existing artwork visible if the second photo is slow or unavailable.
void loadingPhoto.decode().then(()=>screenLoader.prepend(loadingPhoto)).catch(()=>{});
const bar=screenLoader.querySelector('progress')!;
const app=document.getElementById('app')!;
function progress(value:number){
 bar.value=Math.max(bar.value,value);
 screenLoader.style.setProperty('--loaded',bar.value+'%');
}

function failed(error:unknown){
 console.error(error);
 screenLoader.hidden=false;
 screenLoader.querySelector('strong')!.textContent=
  error instanceof Error && error.message==='WebGL unavailable'
   ? 'Não foi possível abrir o cenário 3D. Confira a aceleração gráfica.'
   : 'Não foi possível iniciar o jogo.';
 screenLoader.querySelector('.load-road')?.remove();
 const retry=screenLoader.querySelector('button')!;
 retry.hidden=false;
 retry.onclick=()=>location.reload();
}

type Room=NonNullable<ReturnType<typeof roomDetails>>;
let starting=false,checking=false;
let audio:AudioContext|undefined;
const events=new AbortController();
const query=new URLSearchParams(location.search);
const invite=query.get('room');
field('intro-traffic').disabled=true;
const profile=import('./title-settings').then(m=>m.prepareTitle()).then(menu=>{
 field('intro-traffic').disabled=false;
 return menu;
});
const controller=new Controller();

async function enter(mode:'solo'|'restore'|Room){
 if(starting||checking)return;
 if(typeof mode==='object'&&!multiplayerUrl){
  el('online-status').textContent='Online não configurado neste site. Consulte as instruções de publicação.';
  return;
 }
 checking=true;
 if(mode!=='restore'&&!audio&&window.AudioContext){
  try{audio=new AudioContext();void audio.resume().catch(()=>{})}catch{}
 }
 try{
  if(typeof mode==='object'){
   el('online-status').textContent='Verificando acesso…';
   const reason=await (await profile).cloud.roomAccess();
   if(el('online').classList.contains('hidden'))return;
   if(reason){el('online-status').textContent=reason;return}
  }
  starting=true;
  events.abort();
  app.inert=true;
  // Alternate the opening photo even when the map loads before the first fade.
  try{
   const startWithGSX=sessionStorage.getItem('loading-photo')!=='horizonte';
   screenLoader.classList.toggle('gsx-first',startWithGSX);
   sessionStorage.setItem('loading-photo',startWithGSX?'horizonte':'gsx');
  }catch{screenLoader.classList.add('gsx-first')}
  screenLoader.hidden=false;
  const [menu,{boot}]=await Promise.all([profile,import('./main')]);
  progress(15);
  const firstPerson=menu.firstPerson();
  menu.dispose();
  await boot(progress,audio,firstPerson,mode==='solo'?schoolResult:null);
  progress(100);
  await new Promise(resolve=>setTimeout(resolve,230));
  app.inert=false;
  screenLoader.remove();
  if(mode==='solo')el('start').click();
  else if(typeof mode==='object'){
   field('nickname').value=mode.name;
   field('room-code').value=mode.code;
   field('room-traffic').value=mode.choice;
   el('online-open').click();
   el('room-'+mode.type).click();
  }
 }catch(error){failed(error)}
 finally{checking=false}
}

el('start').onclick=()=>void enter('solo');
el('online-open').onclick=()=>el('online').classList.remove('hidden');
el('online-close').onclick=()=>el('online').classList.add('hidden');
for(const type of ['join','create'] as const)el('room-'+type).onclick=()=>{
 const room=roomDetails(type);
 if(room)void enter(room);
};
if(invite){
 field('room-code').value=invite.toUpperCase().slice(0,8);
 el('online-open').click();
}
el('credits-open').onclick=()=>el('credits').classList.remove('hidden');
el('credits-close').onclick=()=>el('credits').classList.add('hidden');
el('cloud-home').onclick=()=>void profile.then(menu=>menu.cloud.open());
for(const id of ['settings-open','helmet-open']){
 el(id).onclick=()=>void profile.then(menu=>{if(!starting)menu.open(id==='helmet-open')});
}
window.addEventListener('keydown',event=>{
 if(event.code!=='Escape'||document.querySelector('dialog[open]'))return;
 for(const id of ['credits','online','panel'])el(id).classList.add('hidden');
},{signal:events.signal});
function pad(){
 if(starting)return;
 requestAnimationFrame(pad);
 const input=controller.poll(.1,1);
 if(!input.connected)return;
 if(document.querySelector('dialog[open]')){
  void profile.then(menu=>menu.cloud.pad(input.next||input.shiftDown,input.previous||input.shiftUp,input.start,input.pause));
 }else if(input.pause&&!el('panel').classList.contains('hidden'))el('home').click();
 else if(['online','credits','panel'].every(id=>el(id).classList.contains('hidden'))){
  if(input.camera)el('cloud-home').click();
  else if(input.start||input.pause)el('start').click();
 }
}
requestAnimationFrame(pad);
// An interrupted room is already in progress. A fresh invitation only opens the lobby.
function resuming(){
 try{
  const room=JSON.parse(sessionStorage.getItem('ride-room-v2')||'null');
  return !!(room?.code&&room.token&&room.instance&&multiplayerUrl&&room.url===multiplayerUrl);
 }catch{return false}
}
let schoolResult:string|null=null;
try{
 schoolResult=sessionStorage.getItem('detran-return');
 sessionStorage.removeItem('detran-return');
}catch{}
if(resuming()||import.meta.env.DEV&&query.has('inspect'))void enter('restore');
else if(schoolResult&&!invite)void enter('solo');
else void profile.catch(failed);
