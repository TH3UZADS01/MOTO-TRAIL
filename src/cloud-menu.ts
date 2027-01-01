import {CloudAccount,cloudClient,validCredentials} from './cloud-account';
import {bootProfile,WriterConflict,InitialLink,preferredProfile,roomProfile} from './cloud-progress';
import {currentOwner,setBootOwner,observeLocalCommits,profileKey} from './save-store';
import {ProgressSync,syncText} from './cloud-sync';
import type {ProgressSave} from './save-schema';
import {motocrossTimingVersion} from './motocross-results.mjs';
import type {User} from '@supabase/supabase-js';

const client=cloudClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
const cloud=client?new CloudAccount(client):undefined;
let sync:ProgressSync|undefined;
let drawSync=()=>{};
let writerLost=(message:string)=>bootNotice(message);
let releaseProfile:(()=>void)|undefined;
function bootNotice(text:string){
 let notice=document.getElementById('cloud-boot-status');
 if(!notice){
  notice=document.createElement('p');notice.id='cloud-boot-status';notice.setAttribute('role','status');
  document.querySelector('.intro-actions')?.before(notice);
 }
 notice.textContent=text;notice.hidden=!text;
}
async function reserveProfile(owner:string){
 if(!navigator.locks)return true;
 return new Promise<boolean>((resolve,reject)=>{
  void navigator.locks.request(profileKey('game-writer',owner),{ifAvailable:true},async lock=>{
   resolve(!!lock);
   if(lock)await new Promise<void>(done=>{
    releaseProfile=done;window.addEventListener('pagehide',()=>done(),{once:true});
   });
  }).catch(reject);
 });
}

export async function prepareCloudProfile(){
 try{
  const owner=await bootProfile(localStorage,sessionStorage,async()=>{
   if(!client)return;
   bootNotice(syncText.loading);
   const preferred=localStorage.getItem(preferredProfile);
   if(!navigator.onLine && preferred && localStorage.getItem(profileKey('cloud-confirmed',preferred)))return preferred;
   const result=await client.auth.getSession();
   if(result.data.session)return result.data.session.user.id;

   return undefined;
  });
  if(!owner||!cloud){
   bootNotice(localStorage.getItem(preferredProfile)?'Perfil de visitante. Abra Moto Trail Cloud para entrar novamente.':'');return;
  }
  if(!await reserveProfile(owner)){bootNotice('Esta conta está aberta em outra aba. Aqui você pode jogar como visitante.');return}
  const reserved=!!sessionStorage.getItem('ride-room-v2');
  let announced=false;
  const service=new ProgressSync(owner,localStorage,cloud,()=>navigator.onLine,()=>{
   drawSync();
   if(service.state==='displaced' && !announced){announced=true;writerLost(syncText.displaced)}
   if(service.state==='clean')announced=false;
  });
  bootNotice(syncText.loading);
  await service.sync({boot:!reserved,inspect:true});
  if(!service.local){
   service.stop();bootNotice('O progresso da conta ainda não foi carregado. Abra Moto Trail Cloud para tentar novamente. O visitante continua disponível.');return;
  }
  setBootOwner(owner);sync=service;
  observeLocalCommits((old,next,job)=>service.record(old,next,job));
  service.start();
  window.addEventListener('online',()=>void service.sync({inspect:true}));
  window.addEventListener('offline',()=>service.offline());
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  window.addEventListener('pagehide',()=>service.stop(),{once:true});
  if(service.receivedTiger660)bootNotice('Feliz Ano Novo! A Triumph Tiger Sport 660 é seu presente e já está na garagem.');
  else bootNotice(['clean','pending'].includes(service.state)?'':syncText[service.state]+'. Abra Moto Trail Cloud para conferir.');
 }catch{bootNotice('O progresso da conta está indisponível. Você pode tentar novamente pelo Moto Trail Cloud.')}
 finally{
  if(!currentOwner())releaseProfile?.();
  try{if(!currentOwner()&&!sessionStorage.getItem('ride-room-v2'))sessionStorage.removeItem(roomProfile)}catch{}
 }
}

function describe(save:ProgressSave){
 const {money,owned,garage}=save.data.career;
 const km=Object.values(garage).reduce((sum,bike)=>sum+(bike?.km??0),0);
 const currency=(amount:number)=>amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 return ['Revisão '+save.revision,new Date(save.updatedAt).toLocaleString('pt-BR'),
  'Carteira '+currency(money),'Banco '+currency((save.data.career.finance?.bank??0)/100),owned.length+' moto(s)',
  km.toLocaleString('pt-BR',{maximumFractionDigits:1})+' km',
  save.data.career.completedFreights===undefined?'Sem histórico de fretes':save.data.career.completedFreights+' fretes registrados',
  (1+(save.data.career.homes?.length??0))+' casa(s)',save.data.caramelos.found.length+' caramelos'].join(' · ');
}

// Match migration 052. Supabase checks the registration date when granting the bike.
const giftDeadline=Date.parse('2027-01-02T00:00:00-03:00');
function watchTigerGift(signup:()=>void){
 const notice=document.getElementById('tiger-gift');
 if(!notice||!client||currentOwner()||Date.now()>=giftDeadline)return;
 let guest=false,timer:number|undefined;
 const refresh=()=>{
  window.clearTimeout(timer);
  const remaining=giftDeadline-Date.now();
  notice.hidden=!guest||remaining<=0;
  if(!notice.hidden)timer=window.setTimeout(refresh,Math.min(remaining,2147483647));
 };
 const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
  guest=!session;
  refresh();
 });
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener('pageshow',refresh);
 notice.onclick=()=>{refresh();if(!notice.hidden)signup()};
 return ()=>{
  window.clearTimeout(timer);
  subscription.unsubscribe();
  document.removeEventListener('visibilitychange',refresh);
  window.removeEventListener('pageshow',refresh);
  notice.onclick=null;
 };
}

export function mountCloudMenu(blocked:()=>string,flush:()=>void,onWriterLost?:(text:string)=>void){
 if(onWriterLost)writerLost=onWriterLost;
 const dialog=document.createElement('dialog');
 dialog.className='career-dialog cloud-dialog';
 dialog.setAttribute('aria-labelledby','cloud-title');
 dialog.innerHTML='<h2 id="cloud-title">Moto Trail Cloud</h2><div class="cloud-body"></div><p role="status" aria-live="polite"></p><button type="button" data-close>Voltar</button>';
 document.body.append(dialog);
 const body=dialog.querySelector<HTMLElement>('.cloud-body')!,status=dialog.querySelector<HTMLElement>('[role=status]')!;
 let busy=false;
 const close=()=>{if(!busy)dialog.close()};
 dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close;
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=()=>{drawSync=()=>{};body.replaceChildren();status.textContent=''};

 function requireSolo(){
  const reason=blocked();if(reason)throw new Error(reason);
 }
 async function run(task:()=>void|Promise<void>,needsSolo=true){
  if(busy)return;
  busy=true;dialog.setAttribute('aria-busy','true');status.textContent='';
  try{if(needsSolo)requireSolo();await task()}
  catch(error){
   if(error instanceof WriterConflict){
    clear();line(syncText.occupied);
    button('Continuar neste dispositivo',async()=>{requireSolo();await cloud!.claim(true);await openProfileAfterClaim()});
    button('Cancelar',closeAfterAction);
   }else status.textContent=error instanceof Error?error.message:'Falha de conexão. Tente de novo.';
  }
  finally{busy=false;dialog.removeAttribute('aria-busy')}
 }
 function closeAfterAction(){dialog.close()}
 async function openProfileAfterClaim(){const user=await cloud!.user();if(user)await profile(user)}
 function clear(){drawSync=()=>{};body.replaceChildren();status.textContent=''}
 function line(value:string,tag:'p'|'h3'='p'){
  const element=document.createElement(tag);element.textContent=value;body.append(element);
 }
 function button(text:string,action:()=>void|Promise<void>,parent:HTMLElement=body,needsSolo=true){
  const el=document.createElement('button');el.type='button';el.textContent=text;
  el.onclick=()=>void run(action,needsSolo);parent.append(el);return el;
 }
 function guest(){
  clear();
  line('Entre para salvar e recuperar seu progresso. Você também pode jogar como visitante.');
  for(const [label,mode] of [['Entrar','login'],['Criar conta','signup'],['Esqueci minha senha','recover']] as const)
   button(label,()=>form(mode)).disabled=!cloud;
  button('Continuar como visitante',()=>dialog.close());
  if(!cloud)status.textContent='O serviço de contas ainda não foi configurado nesta versão.';
 }
 async function verifyOwner(owner:string){
  requireSolo();
  if((await cloud!.user())?.id!==owner)throw new Error('A sessão mudou. Abra o painel novamente.');
  requireSolo();
 }
 async function profile(user:User){
  clear();
  line(typeof user.user_metadata.username==='string'?user.user_metadata.username:'Minha conta','h3');
  line(user.email??'');
  button('Sair da conta',async()=>{
   if(sync?.owner===user.id){
    flush();await sync.sync();
    if(sync.state==='pending')await sync.sync();
   }
   try{await cloud!.release()}catch{ /* The server lease expires even if release is interrupted. */ }
   await cloud!.logout();localStorage.removeItem(preferredProfile);
   if(currentOwner())location.reload();else guest();
  });
  const active=sync?.owner===user.id?sync:undefined;
  if(active && active.state!=='unlinked'){
   const details=document.createElement('div');details.setAttribute('aria-live','polite');body.append(details);
   const manual=button('Sincronizar agora',async()=>{
    flush();await active.sync({inspect:true});
    if(active.state==='unlinked')await profile(user);
   },body,false);
   drawSync=()=>{
    details.replaceChildren();
    const p=document.createElement('p'),last=active.confirmed;
    p.textContent=[navigator.onLine?'Online':'Offline',syncText[active.state],active.message,
     last?'Último salvamento confirmado em '+new Date(last.linkedAt).toLocaleString('pt-BR'):''].filter(Boolean).join(' · ');
    details.append(p);manual.disabled=active.state==='saving'||active.state==='loading';
    if(active.hasRecoveryCopy)button('Baixar backup de recuperação',()=>{
     const raw=active.recoveryCopy();if(!raw)return;
     const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
     const link=document.createElement('a');link.href=url;link.download='moto-trail-copia-solo.json';link.click();
     setTimeout(()=>URL.revokeObjectURL(url),1000);
    },details,false);
    if(active.otherDevice){
     manual.disabled=true;
     button('Continuar neste dispositivo',async()=>{await verifyOwner(user.id);await active.takeover()},details);
     button('Cancelar',closeAfterAction,details,false);return;
    }
    if(active.state==='expired'){button('Entrar novamente',()=>form('login',user.email),details);return}
    const local=active.local,remote=active.remote;
    if(!remote||!local||!['clean','conflict','incoming','pending'].includes(active.state))return;
    const card=(name:string,doc:ProgressSave,parent:HTMLElement)=>{
     const box=document.createElement('section'),title=document.createElement('strong'),summary=document.createElement('p');
     box.className='cloud-save';title.textContent=name;summary.textContent=describe(doc);
     box.append(title,summary);parent.append(box);
    };
    const compare=(parent:HTMLElement)=>{
     card('Neste dispositivo',local,parent);
     card('Na nuvem · versão '+remote.cloudRevision+' · recebida em '+new Date(remote.linkedAt).toLocaleString('pt-BR'),remote.document,parent);
    };
    const choose=async(kind:'local'|'cloud'|'backup',copy?:{key:string;document:ProgressSave})=>{
     const question=kind==='cloud'?'Carregar a versão da nuvem neste dispositivo?':
      kind==='backup'?'Substituir o progresso local e da nuvem pelo backup de '+new Date(copy!.document.updatedAt).toLocaleString('pt-BR')+'?':
      active.pendingMirrorRefund?'Manter o progresso deste dispositivo e corrigir o valor da remoção dos retrovisores?':
      'Substituir todo o progresso da nuvem pelo deste dispositivo?';
     if(!window.confirm(question+' Só a versão escolhida ficará ativa, incluindo saldos, motos e fretes. Um backup será guardado antes da troca.'))return;
     await verifyOwner(user.id);flush();
     if(await active.resolve(kind,local,remote,copy))location.reload();
     else status.textContent='Progresso confirmado. Salvamento automático ativo.';
    };
    if(active.state==='conflict'||active.state==='incoming'){
     compare(details);
     const refund=active.pendingMirrorRefund;
     if(refund){
      const notice=document.createElement('p');
      notice.textContent='A remoção dos retrovisores foi cobrada pela tabela antiga. Mantenha o progresso deste dispositivo para recuperar '+refund.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+' e sincronizar as alterações pendentes.';
      details.append(notice);
     }
     button('Manter progresso deste dispositivo',()=>choose('local'),details);
     button('Carregar progresso da nuvem',()=>choose('cloud'),details);
     const download=(name:string,json:string)=>{
      const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='moto-trail-'+name+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
     };
     button('Baixar cópia do progresso pendente',()=>download('revisao-'+local.revision,active.exportBranch()),details,false);
     button('Baixar cópia da nuvem',()=>download('nuvem-'+remote.cloudRevision,JSON.stringify(remote.document)),details,false);
    }
    const recovery=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Restaurar backup de recuperação';recovery.append(summary);details.append(recovery);
    recovery.ontoggle=()=>{
     if(!recovery.open||recovery.childElementCount>1)return;
     compare(recovery);
     for(const copy of active.backups()){
      card('Backup',copy.document,recovery);
      button('Restaurar este backup',()=>choose('backup',copy),recovery);
     }
     const picker=document.createElement('input');
     picker.type='file';picker.accept='.json,application/json';
     picker.onchange=()=>void run(async()=>{
      const file=picker.files?.[0];if(!file)return;
      if(file.size>4194304)throw Error('Arquivo de recuperação muito grande.');
      await verifyOwner(user.id);
      active.importBackup(await file.text());
      status.textContent='Backup importado. Abra a recuperação e confira os dados antes de restaurar.';
     });
     recovery.append('Importar uma cópia JSON desta conta',picker);
    };
   };
   drawSync();return;
  }
  line(syncText.loading);
  button('Tentar novamente',()=>profile(user));
  const link=new InitialLink(localStorage,cloud!);
  await cloud!.claim(false,user.id);
  const {local,remote}=await link.inspect(user.id);
  Array.from(body.querySelectorAll('p')).find(p=>p.textContent===syncText.loading)?.remove();
  async function activate(snapshot:NonNullable<typeof remote>,chooseRemote=false){
   await verifyOwner(user.id);
   link.activate(user.id,local,snapshot,chooseRemote);
   if(currentOwner()!==user.id){location.reload();return}
   await active?.sync({inspect:true});
   await profile(user);
  }
  if(!remote){
   line('Salvando o progresso na conta…');
   await verifyOwner(user.id);
   const bag=local.document.data.career.needs?.bag;
   if(bag&&Object.keys(bag).some(k=>!['water','coffee','meal'].includes(k))&&!await supportsCamp())
    throw Error('A nuvem ainda não aceita itens de acampamento. Seu progresso permanece neste dispositivo.');
   if(local.document.data.career.carrier&&!await supportsCarrier())throw Error('A nuvem ainda não aceita transportadoras. Seu progresso permanece neste dispositivo.');
   const snapshot=await link.upload(user.id,local);
   await activate(snapshot);
   return;
  }
  const same=local.document.progressId===remote.document.progressId;
  line('Último salvamento confirmado em '+new Date(remote.linkedAt).toLocaleString('pt-BR')+'.');
  if(local.owner===user.id && !active){
   await verifyOwner(user.id);localStorage.setItem(preferredProfile,user.id);location.reload();
   return;
  }
  if(local.owner===null){
   await activate(remote,true);return;
  }
  if(currentOwner()===user.id && same){
   line('Revisão na nuvem '+remote.document.revision+' · revisão local '+local.document.revision);
   return;
  }
  line('Neste dispositivo','h3');line(describe(local.document));
  line('Na conta','h3');line(describe(remote.document));
  if(same)button('Sincronizar progresso da conta',()=>activate(remote));
  else line('As duas versões estão preservadas. Abra o progresso da conta para comparar.');
 }

 type Mode='login'|'signup'|'recover'|'confirm'|'reset';
 function form(mode:Mode,address=''){
  clear();
  const titles={login:'Entrar',signup:'Criar conta',recover:'Esqueci minha senha',confirm:'Confirmar cadastro',reset:'Redefinir senha'};
  line(titles[mode],'h3');
  const fields=document.createElement('form');body.append(fields);
  function input(label:string,type:string,autocomplete:string){
   const wrap=document.createElement('label'),el=document.createElement('input');
   wrap.textContent=label;el.type=type;el.setAttribute('autocomplete',autocomplete);el.required=true;
   wrap.append(el);fields.append(wrap);return el;
  }
  const name=mode==='signup'?input('Nome de usuário','text','nickname'):null;
  if(name){name.minLength=3;name.maxLength=24}
  const email=input('E-mail','email','email');email.value=address;email.maxLength=254;
  const token=mode==='confirm'||mode==='reset'?input('Código recebido por e-mail','text','one-time-code'):null;
  if(token){token.inputMode='numeric';token.pattern='[0-9]{6,10}'}
  const password=['login','signup','reset'].includes(mode)?input(mode==='reset'?'Nova senha':'Senha','password',mode==='login'?'current-password':'new-password'):null;
  const confirmation=mode==='signup'||mode==='reset'?input('Confirmar senha','password','new-password'):null;
  if(password){
   const show=button('Mostrar senha',()=>{
    const visible=password.type==='password';
    password.type=visible?'text':'password';if(confirmation)confirmation.type=password.type;
    show.textContent=visible?'Ocultar senha':'Mostrar senha';
   },fields);
  }
  const submit=document.createElement('button');submit.type='submit';submit.className='primary';
  submit.textContent=mode==='recover'?'Enviar código':titles[mode];fields.append(submit);
  fields.onsubmit=e=>{e.preventDefault();void run(async()=>{
   const mail=email.value.trim();
   if(mode==='signup'){
    const data=await cloud!.signUp(mail,password!.value,confirmation!.value,name!.value);
    if(data.session && data.user?.email_confirmed_at)await profile(data.user);
    else{form('confirm',mail);status.textContent='Confira seu e-mail. Se já tem uma conta, entre ou recupere sua senha.'}
   }else if(mode==='login'){await profile(await cloud!.login(mail,password!.value))}
   else if(mode==='recover'){
    await cloud!.recover(mail);form('reset',mail);status.textContent='Se o e-mail estiver cadastrado, você receberá um código.';
   }else if(mode==='confirm'){
    const user=await cloud!.verify(mail,token!.value,'email');
    if(user)await profile(user);
   }else{
    const user=await cloud!.reset(mail,token!.value,password!.value,confirmation!.value);
    if(user)await profile(user);
   }
  })};
  if(mode==='login')button('Já recebi um código de cadastro',()=>form('confirm',email.value.trim()));
  if(mode==='recover')button('Já recebi um código de recuperação',()=>form('reset',email.value.trim()));
  if(mode==='confirm'||mode==='reset')button('Reenviar código',async()=>{
   validCredentials(email.value.trim());
   if(mode==='confirm')await cloud!.resend(email.value.trim());else await cloud!.recover(email.value.trim());
   status.textContent='Confira seu e-mail.';
  });
  button('Voltar às opções',guest);
  (name??(address&&token?token:email)).focus();
 }
 function open(){
  if(dialog.open)return;
  dialog.showModal();const reason=blocked();
  if(reason && !sync){clear();line(reason);return}
  guest();
  if(sync && !navigator.onLine){
   clear();line(syncText.offline);line('A conta será sincronizada automaticamente quando a conexão voltar.');
   const last=sync.confirmed;if(last)line('Último salvamento confirmado em '+new Date(last.linkedAt).toLocaleString('pt-BR'));return;
  }
  if(cloud)void run(async()=>{
   flush();status.textContent=syncText.loading;
   const cached=(await client!.auth.getSession()).data.session?.user;
   if(reason && (!cached||cached.id!==sync?.owner)){clear();line(reason);return}
   const user=cached && cached.id===sync?.owner?cached:await cloud.user();if(user)await profile(user);
   else if(currentOwner())status.textContent='Sua sessão expirou. Entre novamente ou continue como visitante.';
   else status.textContent='';
  },!sync);
 }
 const stopGift=watchTigerGift(()=>{
  if(dialog.open)return;
  if(blocked()){open();return}
  dialog.showModal();
  form('signup');
 });
 for(const id of ['cloud-home','cloud-pause'])document.getElementById(id)!.onclick=open;
 function pad(next:boolean,prev:boolean,confirm:boolean,back:boolean){
  if(busy)return;
  if(back){close();return}
  const fields=Array.from(dialog.querySelectorAll<HTMLElement>('button:enabled,input,summary')).filter(el=>el.getClientRects().length);
  const index=fields.indexOf(document.activeElement as HTMLElement);
  if(next||prev)fields[(index+fields.length+(next?1:-1))%fields.length]?.focus();
  else if(confirm)fields[index]?.click();
 }
 const timingKey=profileKey('carrier-timing');
 let currentTiming:1|2|3=currentOwner()?1:3;
 try{if(localStorage.getItem(timingKey)==='3')currentTiming=3}catch{/* Storage unavailable. */}
 let campSupported=false;
 async function supportsCamp(){
  if(!client)return false;
  if(!campSupported)campSupported=(await client.rpc('moto_camp_version')).data===1;
  return campSupported;
 }
 async function supportsCarrier(){
  if(!client)return false;
  const {data}=await client.rpc('moto_carrier_version');
  if(data!==1&&data!==2&&data!==3)return false;
  currentTiming=data;
  try{localStorage.setItem(timingKey,String(data))}catch{/* Use the negotiated version for this session. */}
  return true;
 }
 if(currentOwner())void supportsCarrier().catch(()=>{ /* Offline accounts retain the original minimum. */ });
 return {dialog,open,pad,stopGift,campReady:async()=>!currentOwner()||await supportsCamp(),carrierTiming:()=>currentTiming,carrierReady:async()=>!currentOwner()||await supportsCarrier(),pix:async(request:import('./cloud-sync').PixRequest)=>{
  if(!sync)throw Error('Entre no Moto Trail Cloud para ter uma chave Pix.');
  flush();
  return sync.pix(request);
 },saveNow:()=>sync?.sync(),assistReady:async()=>{
  if(!currentOwner())return true;
  if(!sync)return false;
  await sync.sync();
  return sync.state==='clean';
 },assistToken:async()=>{
  if(!client||!currentOwner())return;
  const {data}=await client.auth.getSession();
  if(data.session?.user.id===currentOwner())return data.session?.access_token;
 },usedMarket:async()=>{
  if(!sync)return;
  if(cloud && navigator.onLine && ['pending','clean'].includes(sync.state)){
   await sync.sync();if(sync.state==='clean')return await cloud.usedMarket();
  }
  throw new Error('Sincronize a conta para consultar as motos usadas.');
 },motocrossTiming:async()=>currentOwner()?(await cloud?.motocrossTiming())??0:motocrossTimingVersion,
 roomAccess:async()=>{flush();return await sync?.roomAccess()??''},saveSoon:()=>sync?.requestSoon()};
}
