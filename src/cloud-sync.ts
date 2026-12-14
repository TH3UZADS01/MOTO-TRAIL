import {decodeSave,profileKey,progressKey} from './save-store';
import type {ProgressSave} from './save-schema';
import type {Job} from './career';
import type {Snapshot} from './cloud-progress';
import {operationBetween,sameBalance,type PendingOperation,type CloudAction} from './cloud-operations';
import {RejectedProgress,WriterConflict,ExpiredAccount} from './cloud-progress';

type Disk=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export interface SyncBackend {
 read(owner:string):Promise<Snapshot|null>;
 claim?(takeover?:boolean,owner?:string):Promise<void>;
 commit(owner:string,expected:number,document:ProgressSave,preferencesOnly:boolean,operation:string,action:CloudAction):Promise<Snapshot|null>;
}
export const syncText={
 loading:'Carregando seu progresso...',clean:'Progresso sincronizado',saving:'Salvando progresso...',
 pending:'Alterações pendentes',offline:'Sem conexão com a internet',failed:'Falha na sincronização',
 occupied:'Esta conta já está sendo utilizada em outro dispositivo.',displaced:'Sua conta foi conectada em outro dispositivo.',expired:'Sessão expirada',
 conflict:'Conflito de progresso',incoming:'Uma versão mais recente está disponível',unlinked:'Vinculação pendente',
};
type State=keyof typeof syncText;
// PostgreSQL jsonb and the browser do not necessarily enumerate object keys in the same order.
function stable(value:unknown):string{
 return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
function same(a:unknown,b:unknown){
 const left=a as ProgressSave|undefined,right=b as ProgressSave|undefined;
 // PostgreSQL settles decimal currency. Browser subtraction can differ below a cent.
 if(left?.data?.career && right?.data?.career && left.data.career.money!==right.data.career.money &&
    sameBalance(left.data.career.money,right.data.career.money)){
  return stable({...left,data:{...left.data,career:{...left.data.career,money:right.data.career.money}}})===stable(right);
 }
 return stable(a)===stable(b);
}
export function preferencesOnly(a:ProgressSave,b:ProgressSave){
 const protectedData=({settings,nickname,...rest}:ProgressSave['data'])=>rest;
 return a.progressId===b.progressId && same(protectedData(a.data),protectedData(b.data));
}
function readJson<T>(disk:Disk,key:string):T|null{
 const raw=disk.getItem(key);
 if(raw===null)return null;
 try{return JSON.parse(raw) as T}catch{return null}
}

export class ProgressSync {
 state:State='loading';
 remote:Snapshot|null=null;
 message='';
 private ready=false;
 private flight?:Promise<void>;
 private retry=0;
 private retryAt=0;
 private retryTimer?:ReturnType<typeof setTimeout>;
 private soon?:ReturnType<typeof setTimeout>;
 private tick?:ReturnType<typeof setInterval>;
 private pending=false;
 private stopped=false;
 private journalUnavailable=false;
 private nextRenewal=0;
 private hadLease=false;
 private operations():PendingOperation[]{
  const raw=this.disk.getItem(this.key('cloud-operations'));
  if(raw===null)return [];
  let value:unknown;
  try{value=JSON.parse(raw)}catch{throw new RejectedProgress('O registro local precisa de recuperação.')}
  if(!Array.isArray(value)||value.some(v=>!v?.document||!v.id||!v.action))throw new RejectedProgress('O registro local precisa de recuperação.');
  return value;
 }
 private storeOperations(ops:PendingOperation[]){
  if(ops.length)this.disk.setItem(this.key('cloud-operations'),JSON.stringify(ops));
  else this.disk.removeItem(this.key('cloud-operations'));
 }
 async roomAccess(){
  if(this.flight)await this.flight;
  if(this.otherDevice)return syncText[this.state];
  this.nextRenewal=0;
  await this.sync({inspect:true});
  return this.state==='clean'?'':'Para entrar na sala, abra Moto Trail Cloud e use o progresso confirmado. '+syncText[this.state];
 }
 private async writer(force=false){
  if(!this.db.claim||(!force && this.nextRenewal>Date.now()))return;
  await this.db.claim(force,this.owner);
  this.hadLease=true;this.nextRenewal=Date.now()+60000;
 }
 async takeover(){
  if(this.flight)await this.flight;
  await this.writer(true);this.ready=false;
  await this.sync({inspect:true});
 }
 get otherDevice(){return this.state==='occupied'||this.state==='displaced'}
 recoveryCopy(){
  const key=this.disk.getItem(this.key('cloud-last-archive'));
  return key?.startsWith(this.key('cloud-before-restore:'))?this.disk.getItem(key):null;
 }
 get hasRecoveryCopy(){return this.disk.getItem(this.key('cloud-last-archive'))!==null}

 private archiveBranch(local:ProgressSave){
  // Keep the exact local branch and its operation journal together before accepting a remote version.
  const branch=JSON.stringify({local,ops:this.operations(),base:this.confirmed});
  const key=this.key('cloud-before-restore:'+local.progressId+':'+local.revision);
  const target=this.disk.getItem(key)!==null && this.disk.getItem(key)!==branch?key+':'+crypto.randomUUID():key;
  this.disk.setItem(target,branch);this.disk.setItem(this.key('cloud-last-archive'),target);
 }
 requestCloudBranch(){
  if(!this.remote?.cloudRevision||!this.local)throw Error('Atualize a cópia da conta primeiro.');
  this.disk.setItem(this.key('cloud-restore'),JSON.stringify({remote:this.remote.cloudRevision,local:this.local,archive:true}));
 }

 constructor(readonly owner:string,private disk:Disk,private db:SyncBackend,private online:()=>boolean,
  private changed:()=>void=()=>{}){}
 private key(name:string){return profileKey(name,this.owner)}
 get local(){return decodeSave(this.disk.getItem(this.key(progressKey)))}
 get confirmed(){return readJson<Snapshot>(this.disk,this.key('cloud-confirmed'))}
 get canRestore(){
  const local=this.local,base=this.confirmed;
  if(!local||!this.remote)return false;
  return preferencesOnly(local,this.remote.document) || (!!base && preferencesOnly(local,base.document));
 }
 private status(state:State,message=''){this.state=state;this.message=message;this.changed()}
 private acknowledge(row:Snapshot){
  const ops=this.operations(),index=ops.findIndex(op=>same(op.document,row.document));
  if(index>=0)this.storeOperations(ops.slice(index+1));
  this.disk.setItem(this.key('cloud-confirmed'),JSON.stringify(row));
  // A re-read can also acknowledge a request whose response never arrived.
  const request=readJson<PendingOperation>(this.disk,this.key('cloud-request'));
  if(request && same(request.document,row.document))this.disk.removeItem(this.key('cloud-request'));
  this.disk.removeItem(this.key('cloud-outbox'));
  this.remote=row;
  const current=this.local;
  this.pending=!same(current,row.document);
  if(!this.pending)this.disk.removeItem(this.key('cloud-offline-economy'));
  this.status(this.pending?'pending':'clean');
 }
 private archive(local:ProgressSave){
  // Distinct backups even for forks with the same document id and local revision.
  this.disk.setItem(this.key('cloud-before-restore:'+crypto.randomUUID()),JSON.stringify(local));
 }
 private install(row:Snapshot){
  const local=this.local;
  if(local && !same(local,this.confirmed?.document))this.archiveBranch(local);
  else if(local)this.disk.setItem(this.key('cloud-before-restore:last-confirmed'),JSON.stringify(local));
  else{
   const raw=this.disk.getItem(this.key(progressKey));
   if(raw!==null){
    let version:unknown;
    try{version=JSON.parse(raw)?.version}catch{/* Keep the exact unreadable source. */}
    if(typeof version==='number'&&version>row.document.version)throw new RejectedProgress('Atualize o jogo para abrir este save.');
    this.disk.setItem(this.key(progressKey+'-corrupt'),raw);
   }
  }
  this.disk.setItem(this.key(progressKey),JSON.stringify(row.document));
  // Local recovery must not resurrect a discarded branch if the head becomes corrupt.
  this.disk.setItem(this.key(progressKey+'-previous'),JSON.stringify(row.document));
  this.storeOperations([]);
  this.disk.removeItem(this.key('cloud-offline-economy'));
  this.disk.removeItem(this.key('cloud-restore'));
  this.acknowledge(row);
 }
 // A choice only takes effect on the next solo boot, before any simulation reads or writes.
 requestRestore(){
  if(!this.remote?.cloudRevision||!this.canRestore)throw Error('Esta escolha pode desfazer uma operação econômica. As duas versões foram preservadas.');
  this.disk.setItem(this.key('cloud-restore'),JSON.stringify({remote:this.remote.cloudRevision,local:this.local}));
 }
 private async reconcile(allowInstall:boolean){
  const row=await this.db.read(this.owner);
  this.remote=row;this.ready=true;
  if(!row){this.status('unlinked');return}
  if(allowInstall && !this.local){
   const key=this.key(progressKey),raw=this.disk.getItem(key);
   const previous=this.disk.getItem(this.key(progressKey+'-previous')),recoverable=decodeSave(previous);
   if(raw!==null && previous!==null && recoverable){
    let version:unknown;try{version=JSON.parse(raw)?.version}catch{/* A previous revision may still be usable. */}
    if(typeof version==='number' && version>row.document.version)throw new RejectedProgress('Atualize o jogo para abrir este save.');
    this.disk.setItem(this.key(progressKey+'-corrupt'),raw);
    this.disk.setItem(key,previous);
   }
  }
  const local=this.local,base=this.confirmed;
  const choice=readJson<{remote:number;local:ProgressSave;archive?:boolean}>(this.disk,this.key('cloud-restore'));
  if(allowInstall && (!local || (choice?.remote===row.cloudRevision && same(choice?.local,local) && (this.canRestore||choice?.archive)))){
   this.install(row);return;
  }
  if(choice)this.disk.removeItem(this.key('cloud-restore'));
  if(same(local,row.document)){this.acknowledge(row);return}
  if(!local){this.status('incoming');return}
  const sent=readJson<ProgressSave>(this.disk,this.key('cloud-outbox'));
  if(sent && same(sent,row.document)){this.acknowledge(row);return}
  if(base && same(base.document,local)){
   if(allowInstall)this.install(row);else this.status('incoming');
   return;
  }
  if(!base && row.cloudRevision===1 && local.progressId===row.document.progressId && local.revision>row.document.revision){
   const old='moto-trail-cloud-backup:'+local.progressId+':'+row.document.revision;
   if([this.key(old),old].some(key=>same(decodeSave(this.disk.getItem(key)),row.document))){

    this.acknowledge(row);return;
   }
  }
  if(!base || base.cloudRevision!==row.cloudRevision || local.progressId!==row.document.progressId ||
     local.revision<=row.document.revision){this.status('conflict');return}
  this.pending=true;this.status('pending');
 }
 record(old:ProgressSave,next:ProgressSave,job?:Job|null){
  if(old.revision===next.revision)return;
  const action=operationBetween(old,next);
  if(action.kind==='freight' && job?.referenceKm){
   const {id,vehicle,referenceKm,load}=job;
   action.delivery={id,vehicle,referenceKm,load,...(job.profession?{profession:job.profession}:{})};
   if(job.queued?.length)action.delivery.remaining=job.queued.map(({id,load,referenceKm})=>({id,load,referenceKm}));
  }
  const important=action.kind!=='checkpoint'||!sameBalance(old.data.career.money,next.data.career.money);
  if(important){
   try{
    const ops=this.operations(),base=this.confirmed;
    if(this.disk.getItem(this.key('cloud-offline-economy'))==='overflow'||ops.length>=96||JSON.stringify(ops).length+JSON.stringify(next).length*2>1200000){
     this.disk.setItem(this.key('cloud-offline-economy'),'overflow');
    }else{
     const append=(document:ProgressSave,action:CloudAction)=>ops.push({id:crypto.randomUUID(),origin:base?.cloudRevision??0,action,document});
     if(old.revision>(ops.at(-1)?.document.revision??base?.document.revision??-1))append(old,{kind:'checkpoint'});
     append(next,action);this.storeOperations(ops);
    }
   }catch{
    this.journalUnavailable=true;
    this.status('failed','Espaço insuficiente para o registro. O progresso continua neste dispositivo.');return;
   }
  }
  this.pending=true;
  if(!this.online())this.status('offline','Alterações pendentes neste dispositivo.');
  else if(!['saving','conflict','incoming','unlinked','occupied','displaced','expired'].includes(this.state))this.status('pending');
  this.requestSoon();
 }
 requestSoon(){
  if(!this.soon && !this.stopped)this.soon=setTimeout(()=>{this.soon=undefined;void this.automatic()},1800);
 }
 private automatic(){
  if(this.stopped||Date.now()<this.retryAt||this.otherDevice||this.state==='expired')return;
  if(this.db.claim && this.online() && Date.now()>=this.nextRenewal)return this.sync();
  if(['conflict','incoming','unlinked'].includes(this.state))return;
  if(this.pending||!this.ready)return this.sync();
 }
 start(){
  if(!this.tick)this.tick=setInterval(()=>void this.automatic(),60000);
 }
 stop(){
  this.stopped=true;clearTimeout(this.soon);clearTimeout(this.retryTimer);clearInterval(this.tick);
 }
 offline(){
  this.ready=false;this.nextRenewal=0;
  const local=this.local;
  this.pending ||= !!local && !same(local,this.confirmed?.document);
  this.status('offline',this.pending?'Alterações pendentes neste dispositivo.':'');
 }
 sync(options:{boot?:boolean;inspect?:boolean;resolvePreferences?:boolean}={}):Promise<void>{
  if(this.flight)return this.flight;
  this.flight=this.perform(options).finally(()=>{
   this.flight=undefined;
   if(this.pending && this.state==='pending')this.requestSoon();
  });
  return this.flight;
 }
 private async perform(options:{boot?:boolean;inspect?:boolean;resolvePreferences?:boolean}){
  if(this.journalUnavailable)return;
  if(!this.online()){this.offline();return}
  try{
   if(this.db.claim && this.nextRenewal<=Date.now())await this.writer();
   if(!this.ready||options.inspect||options.boot){
    this.status('loading');await this.reconcile(!!options.boot);
   }
   const base=this.confirmed,row=this.remote,local=this.local;
   if(!local||!row||this.state==='incoming'||this.state==='unlinked')return;
   const choosing=!!options.resolvePreferences;
   if(this.state==='conflict'&&!choosing)return;
   if(choosing && !preferencesOnly(local,row.document)){this.status('conflict','Esta versão alteraria dados de jogo já confirmados.');return}
   if(!this.pending && !choosing)return;
   if(this.disk.getItem(this.key('cloud-offline-economy'))==='overflow' && !preferencesOnly(local,row.document) && !this.operations().length){
    this.status('conflict','O progresso offline está neste dispositivo e aguarda validação econômica.');return;
   }
   if(!choosing && (!base||row.cloudRevision!==base.cloudRevision||local.progressId!==base.document.progressId||
      local.revision<=base.document.revision)){this.status('conflict');return}
   if(!row.cloudRevision)throw Error('O banco precisa da migração de sincronização.');
   if(choosing)this.archive(local);
   const last=choosing?{...local,revision:Math.max(local.revision,row.document.revision)+1}:local;
   let expected=row.cloudRevision;
   const batch=choosing?[]:this.operations();
   if(!batch.length||!same(batch.at(-1)?.document,last)){
    const retry=readJson<PendingOperation>(this.disk,this.key('cloud-request'));
    const prior=batch.at(-1)?.document??row.document;
    const action=choosing?{kind:'checkpoint'}:operationBetween(prior,last);
    batch.push(retry && same(retry.document,last)?retry:{id:crypto.randomUUID(),origin:expected,document:last,action});
   }
   let previous=row.document;
   for(const op of batch){
    if(op.origin>expected||op.document.revision<=previous.revision)throw new RejectedProgress('Esta operação pertence a uma revisão anterior. A cópia local foi preservada.');
    // Reclassify mislabelled local purchases without replacing their receipts or saves.
    if(op.action.kind==='fuel'||op.action.kind==='checkpoint'){
     const derived=operationBetween(previous,op.document);
     if(['home','supply','blackout','paint'].includes(derived.kind))op.action=derived;
    }
    // Old clients persisted a zero-litre invoice for ordinary saves. Keep the
    // original ID and document, including on retries after a lost response.
    if(op.action.kind==='fuel' && op.action.liters===0 && sameBalance(previous.data.career.money,op.document.data.career.money)){
     const action=operationBetween(previous,op.document);
     if(action.kind==='checkpoint'||action.kind==='rescue')op.action=action;
    }
    this.disk.setItem(this.key('cloud-request'),JSON.stringify(op));
    this.disk.setItem(this.key('cloud-outbox'),JSON.stringify(op.document));
    this.status('saving');
    const saved=await this.db.commit(this.owner,expected,op.document,choosing,op.id,op.action);
    if(!saved){await this.reconcile(false);return}
    if(!same(saved.document,op.document)||saved.cloudRevision!==expected+1)throw Error('O servidor não confirmou a revisão enviada.');
    if(choosing && same(this.local,local))this.disk.setItem(this.key(progressKey),JSON.stringify(last));
    this.acknowledge(saved);expected=saved.cloudRevision;previous=saved.document;
   }
   this.retry=0;this.retryAt=0;clearTimeout(this.retryTimer);
  }catch(err){
   if(err instanceof WriterConflict){
    this.nextRenewal=0;this.ready=false;this.status(this.hadLease?'displaced':'occupied');return;
   }
   if(err instanceof ExpiredAccount){this.nextRenewal=0;this.ready=false;this.status('expired');return}
   if(err instanceof RejectedProgress){this.status('conflict',err.message);return}
   this.ready=false;
   // The request may have reached the server. A read must settle the outbox
   // before reconsidering money or inventory produced across a network failure.
   this.status(this.online()?'failed':'offline',err instanceof Error?err.message:'Tente novamente.');
   const delay=Math.min(300000,5000*2**Math.min(6,this.retry++));
   this.retryAt=Date.now()+delay;clearTimeout(this.retryTimer);
   if(!this.stopped)this.retryTimer=setTimeout(()=>void this.automatic(),delay+1);
  }
 }
}
