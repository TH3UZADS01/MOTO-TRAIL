import {createClient,type SupabaseClient,type User} from '@supabase/supabase-js';
import {isPublicCloudKey} from './cloud-key';
import type {PixRequest,PixResult} from './cloud-sync';
import {decodeSave} from './save-store';
import type {InitialProgressBackend,Snapshot} from './cloud-progress';
import type {Market} from './adventures';
import type {CloudAction,PendingOperation} from './cloud-operations';
import {RejectedProgress,WriterConflict,ExpiredAccount} from './cloud-progress';

export function cloudClient(url?:string,key?:string){
 if(!url||!key)return;
 try{
  const endpoint=new URL(url);
  if(endpoint.protocol!=='https:' && !['localhost','127.0.0.1'].includes(endpoint.hostname))return;
  if(!isPublicCloudKey(key))return;
  return createClient(url,key,{
   auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},
   global:{fetch:async(input,init)=>{
    const controller=new AbortController();
    const abort=()=>controller.abort();
    const source=init?.signal;
    if(source?.aborted)abort();else source?.addEventListener('abort',abort,{once:true});
    const timeout=setTimeout(abort,15000);
    try{return await fetch(input,{...init,signal:controller.signal})}
    finally{clearTimeout(timeout);source?.removeEventListener('abort',abort)}
   }},
  });
 }catch{return}
}

export function validCredentials(email:string,password?:string,confirmation?:string,name?:string){
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw new Error('Informe um e-mail válido.');
 if(password!==undefined && (!password || (confirmation!==undefined && password.length<8)))
  throw new Error('Use uma senha de pelo menos oito caracteres.');
 if(confirmation!==undefined && password!==confirmation)throw new Error('As senhas precisam ser iguais.');
 if(name!==undefined && !/^[\p{L}\p{N} _.-]{3,24}$/u.test(name.trim()))
  throw new Error('Use de 3 a 24 letras, números, espaços, pontos, hífens ou sublinhados no nome.');
}

function checked<R extends {data:unknown;error:{code?:string;message:string}|null}>({data,error}:R):R['data'] {
 if(error){
  if(['MT403','PGRST301','PGRST303','bad_jwt','session_expired','session_not_found','refresh_token_not_found'].includes(error.code??''))throw new ExpiredAccount('Sessão expirada. Entre novamente.');
  if(error.code==='MT401')throw new WriterConflict('Sua conta foi conectada em outro dispositivo.');
  const errors:Record<string,string>={
   MT429:'Muitas gravações. Aguarde um minuto para tentar novamente.',invalid_credentials:'E-mail ou senha incorretos.',email_not_confirmed:'Confirme o e-mail com o código de cadastro.',
   user_already_exists:'Confira seu e-mail. Se você já tem conta, use Entrar ou recupere a senha.',
   email_exists:'Esse e-mail já foi cadastrado. Entre na conta ou recupere a senha.',
   weak_password:'Escolha uma senha mais forte.',otp_expired:'Código inválido ou expirado. Solicite um novo código.',
   over_email_send_rate_limit:'Aguarde antes de solicitar outro e-mail.',over_request_rate_limit:'Aguarde um momento e tente novamente.',
   refresh_token_not_found:'Sua sessão expirou. Entre novamente.',session_not_found:'Sua sessão encerrou. Entre novamente.',
   session_expired:'Sua sessão expirou. Entre novamente.',bad_jwt:'Sua sessão é inválida. Entre novamente.',
   same_password:'Escolha uma senha diferente da anterior.',
   '23505':'Já existe uma vinculação para esta conta ou progresso. Consulte a nuvem novamente.',
   '42501':'A sessão não tem acesso a esse progresso. Entre novamente.',
   '23514':'O servidor não aceitou o formato do save. O original continua no dispositivo.',
  };
  throw new Error(errors[error.code??'']??'Não foi possível concluir a operação. Verifique a conexão e tente novamente.');
 }
 return data;
}

export class CloudAccount implements InitialProgressBackend {
 private readonly device:string;
 private maintenanceReady=false;
 private async checkMaintenance(doc:Snapshot['document']){
  const c=doc.data.career;
  if(this.maintenanceReady||(!c.partsStock&&!c.owned.some(id=>c.garage[id]?.maintenance)))return;
  const result=await this.client.rpc('moto_maintenance_version');
  if(result.error?.code==='PGRST202'||(!result.error&&result.data!==31))
   throw new RejectedProgress('Manutenção salva neste dispositivo. A nuvem precisa da migração 031.');
  checked(result);
  this.maintenanceReady=true;
 }
 constructor(readonly client:SupabaseClient){
  // The DB also binds the device to the signed Auth session. Never put either value in a save.
  const key='moto-trail-cloud-device';
  let device:string=crypto.randomUUID();
  try{
   // Without Web Locks each running page must have its own server-side lease.
   const saved=globalThis.navigator?.locks?localStorage.getItem(key):null;
   if(saved && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(saved))device=saved;
   else localStorage.setItem(key,device);
  }catch{/* A restricted browser can hold a lease for this page's lifetime. */}
  this.device=device;
 }
 async claim(takeover=false,owner?:string){
  const current=checked(await this.client.auth.getSession());
  if(!current.session || owner && current.session.user.id!==owner)throw new ExpiredAccount('Sessão expirada. Entre novamente.');
  const result=await this.client.rpc('moto_claim_writer',{p_device:this.device,p_takeover:takeover});
  if(checked(result)!==true)throw new WriterConflict('Esta conta já está sendo utilizada em outro dispositivo.');
 }
 async usedMarket(){
  return checked(await this.client.rpc('moto_used_market',{p_device:this.device})) as Market;
 }
 async motocrossTiming(){
  const result=await this.client.rpc('moto_motocross_version');
  if(result.error)return 0;
  return result.data===1?1:result.data===2?2:0;
 }
 async pix(expected:number,id:string,request:PixRequest){
  const result=await this.client.rpc('moto_pix',{p_device:this.device,p_operation:id,p_expected:expected,
   p_mode:request.mode,p_key:request.mode==='open'?'':request.key,p_cents:request.mode==='open'?0:request.cents});
  if(result.error){
   const messages:Record<string,string>={
    PGRST202:'O servidor precisa da migração 019 para ativar o Pix.',
    MT404:'Chave inexistente ou pertencente a esta conta.',
    '23514':'Confira o saldo e o limite disponível para Pix.',
    '40001':'A conta mudou. Atualize o Pix e confira o extrato.',
    '23505':'Operação já registrada. Confira o extrato.',
   };
   if(messages[result.error.code])throw Error(messages[result.error.code]);
  }
  const info=checked(result) as PixResult & {document:unknown;saved_at:string;cloud_revision:number};
  return {row:this.snapshot(info),info};
 }
 async release(){checked(await this.client.rpc('moto_release_writer',{p_device:this.device}))}
 async user():Promise<User|null>{
  const cached=checked(await this.client.auth.getSession());
  if(!cached.session)return null;
  return checked(await this.client.auth.getUser()).user;
 }
 async signUp(email:string,password:string,confirmation:string,name:string){
  validCredentials(email,password,confirmation,name);
  return checked(await this.client.auth.signUp({email,password,options:{data:{username:name.trim()}}}));
 }
 async login(email:string,password:string){
  validCredentials(email,password);
  const {user}=checked(await this.client.auth.signInWithPassword({email,password}));
  if(!user)throw new Error('Não foi possível validar a conta.');
  return user;
 }
 async recover(email:string){
  validCredentials(email);
  checked(await this.client.auth.resetPasswordForEmail(email));
 }
 async resend(email:string){
  validCredentials(email);
  checked(await this.client.auth.resend({type:'signup',email}));
 }
 async verify(email:string,token:string,type:'email'|'recovery'){
  if(!/^\d{6,10}$/.test(token))throw new Error('Informe o código numérico recebido por e-mail.');
  return checked(await this.client.auth.verifyOtp({email,token,type})).user;
 }
 async reset(email:string,token:string,password:string,confirmation:string){
  validCredentials(email,password,confirmation);
  await this.verify(email,token,'recovery');
  return checked(await this.client.auth.updateUser({password})).user;
 }
 async logout(){checked({data:null,...await this.client.auth.signOut({scope:'local'})})}
 private snapshot(row:{document:unknown;saved_at:string;cloud_revision:number}):Snapshot {
  const document=decodeSave(JSON.stringify(row.document));
  if(!document||!Number.isFinite(Date.parse(row.saved_at))||!Number.isSafeInteger(row.cloud_revision)||row.cloud_revision<1)
   throw new Error('A cópia remota não pôde ser lida com segurança.');
  return {document,linkedAt:row.saved_at,cloudRevision:row.cloud_revision};
 }
 async claimTiger660(expected:number){
  const result=await this.client.rpc('moto_claim_tiger660',{p_device:this.device,p_expected:expected}).maybeSingle();
  if(result.error?.code==='PGRST202')return null; // Older servers have no campaign.
  const row=checked(result) as {document:unknown;saved_at:string;cloud_revision:number}|null;
  return row?this.snapshot(row):null;
 }
 async read(owner:string){
  const row=checked(await this.client.from('moto_progress').select('document,saved_at,cloud_revision').eq('owner_id',owner).maybeSingle());
  return row?this.snapshot(row):null;
 }
 async insert(owner:string,document:Snapshot['document']){
  await this.checkMaintenance(document);
  await this.claim(false,owner);
  const row=checked(await this.client.rpc('moto_link_progress',{p_owner:owner,p_device:this.device,p_document:document}).single()) as {document:unknown;saved_at:string;cloud_revision:number};
  return this.snapshot(row!);
 }
 async replace(owner:string,expected:number,document:Snapshot['document']){
  await this.checkMaintenance(document);
  const result=await this.client.rpc('moto_replace_progress',{
   p_device:this.device,p_owner:owner,p_expected:expected,p_document:document,
  }).single();
  if(result.error?.code==='40001')return null;
  if(result.error?.code==='PGRST202')throw new RejectedProgress('Para substituir o progresso, aplique a migração 023 no servidor.');
  if(result.error?.code==='23514')throw new RejectedProgress('Formato de progresso incompatível. As duas cópias foram preservadas.');
  return this.snapshot(checked(result) as {document:unknown;saved_at:string;cloud_revision:number});
 }
 async resolve(owner:string,expected:number,steps:PendingOperation[]){
  for(const step of steps)await this.checkMaintenance(step.document);
  const result=await this.client.rpc('moto_resolve_progress',{
   p_device:this.device,p_owner:owner,p_expected:expected,p_steps:steps,
  }).single();
  if(result.error?.code==='40001')return null;
  if(result.error?.code==='PGRST202')throw new RejectedProgress('A recuperação precisa da migração 018 no servidor.');
  if(result.error?.code==='23514')throw new RejectedProgress('O servidor não validou o histórico desta versão. Nenhuma operação foi aplicada. As cópias foram preservadas.');
  return this.snapshot(checked(result) as {document:unknown;saved_at:string;cloud_revision:number});
 }
 async commit(owner:string,expected:number,document:Snapshot['document'],preferencesOnly:boolean,operation:string,action:CloudAction){
  await this.checkMaintenance(document);
  const result=await this.client.rpc('moto_commit',{
   p_device:this.device,p_operation:operation,p_action:action,
   p_owner:owner,p_expected:expected,p_document:document,p_preferences_only:preferencesOnly,
  }).single();
  if(result.error?.code==='40001')return null;
  if(result.error?.code==='23514'){
   if(result.error.message?.includes('Manutenção'))throw new RejectedProgress(result.error.message);
   const labels:Record<string,string>={
    carrier:'Transportadora',
    maintenance_buy:'Compra de peça',oil_change:'Troca de óleo',oil_topup:'Completar óleo',leak_repair:'Junta',
    plug_clean:'Limpeza da vela',plug_replace:'Troca da vela',battery_charge:'Recarga',battery_replace:'Bateria',
    repossession:'Recolhimento por atraso',transfer:'Movimentação bancária',loans:'Parcela',insurance:'Seguro',leases:'Aluguel',parking:'Garagem',autopay:'Débito automático',
    home:'Compra de imóvel',supply:'Alimentação',blackout:'Descanso por exaustão',
    license:'Habilitação e reciclagem',
    speeding:'Registro de multa',finePayment:'Pagamento de multa',
    checkpoint:'Salvamento do passeio',fuel:'Abastecimento',rescue:'Resgate de combustível',repair:'Reparo',
    part:'Preparação',paint:'Pintura',tyre:'Troca de pneus',box:'Instalação de baú',buy:'Compra de moto',
    sell:'Venda de moto',used:'Compra de moto usada',freight:'Frete',expedition:'Expedição',discovery:'Descoberta',
   };
   const label=Object.hasOwn(labels,action.kind)?labels[action.kind]:'Progresso';
   const schemaError=result.error.message?.includes('valid_snapshot');
   const reason=schemaError?'O banco não reconheceu o formato do save. Confira as migrações até a 031.':'O servidor recusou esta alteração.';
   throw new RejectedProgress(label+' · revisão '+document.revision+'. '+reason+' Os dados pendentes foram preservados.');
  }
  const row=checked(result) as {document:unknown;saved_at:string;cloud_revision:number};
  return this.snapshot(row);
 }
}
