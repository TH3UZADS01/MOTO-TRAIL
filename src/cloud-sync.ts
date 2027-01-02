import {decodeSave,profileKey,progressKey} from './save-store';
import {mergeExplored,type ProgressSave} from './save-schema';
import type {Job} from './career';
import type {Snapshot} from './cloud-progress';
import {preservesSunday} from './sunday';
import {maintenanceSnapshot,operationBetween,sameBalance,stable,type PendingOperation,type CloudAction} from './cloud-operations';
import {RejectedProgress,WriterConflict,ExpiredAccount} from './cloud-progress';
import workshopPrices from './workshop-prices.json';

type Disk=Pick<Storage,'getItem'|'setItem'|'removeItem'> & Partial<Pick<Storage,'key'|'length'>>;
type Branch={local:ProgressSave;ops:PendingOperation[];base?:Snapshot|null;request?:PendingOperation|null;overflow?:boolean;damagedJournal?:string|null};
type Resolution={local:ProgressSave;target:ProgressSave;revision:number;expected?:number}
 |{local:ProgressSave;expected:number;rejected:string};
export type PixRequest={mode:'open'}|{mode:'lookup'|'send';key:string;cents:number};
export type PixResult={key:string;name:string|null;limit:number;delta:number;
 history:{id:string;sent:string;amount:number;handle:string;received:boolean}[]};
export interface SyncBackend {
 claimTiger660?(expected:number):Promise<Snapshot|null>;
 replace?(owner:string,expected:number,document:ProgressSave):Promise<Snapshot|null>;
 pix?(expected:number,id:string,request:PixRequest):Promise<{row:Snapshot;info:PixResult}>;
 read(owner:string):Promise<Snapshot|null>;
 resolve?(owner:string,expected:number,steps:PendingOperation[]):Promise<Snapshot|null>;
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
// Before migration 043 a mirror removal was journalled at the flat paint rate.
// Only repair the first unconfirmed receipt against the exact confirmed branch.
function mirrorRefund(head:Snapshot,branch:Branch){
 const first=branch.ops[0],bike=first?.action.bike;
 if(!bike||first.action.kind!=='paint'||branch.overflow||
    head.cloudRevision!==branch.base?.cloudRevision||!same(head.document,branch.base?.document))return 0;
 const before=head.document.data.career,after=first.document.data.career;
 const gear=before.garage[bike],next=after.garage[bike];
 if(!gear||gear.mirrors==='none'||next?.mirrors!=='none'||
    !sameBalance(before.money-after.money,53.10)||
    !same({...gear,mirrors:'none'},next))return 0;
 return (5310-workshopPrices.mirrors.none)/100;
}
// Two devices can ride independently after the last common checkpoint.
// Never turn an older reading into free repairs, fuel or extra delivery distance.
export function reconcileRide(previous:ProgressSave,local:ProgressSave,action:CloudAction,ancestor?:ProgressSave){
 const data=structuredClone(local.data);
 data.explored=mergeExplored(previous.data.explored,data.explored);
 const before=previous.data.career,after=data.career;
 if(ancestor&&stable(before.carrier)!==stable(ancestor.data.career.carrier)){
  if(stable(after.carrier)!==stable(ancestor.data.career.carrier)&&stable(after.carrier)!==stable(before.carrier))
   throw new RejectedProgress('Transportadora divergente entre dispositivos. Cópias preservadas.');
  after.carrier=structuredClone(before.carrier);
 }
 if(ancestor&&maintenanceSnapshot(previous)!==maintenanceSnapshot(ancestor)){
  // Do not replay a stale service against another bike state or recreate spent stock.
  if(maintenanceSnapshot(local)!==maintenanceSnapshot(ancestor)&&maintenanceSnapshot(local)!==maintenanceSnapshot(previous))
   throw new RejectedProgress('Manutenção divergente entre dispositivos. Cópias preservadas.');
  after.partsStock=structuredClone(before.partsStock);
  for(const id of before.owned){
   const saved=before.garage[id]?.maintenance;
   if(!saved)continue;
   if(!after.garage[id]||!after.owned.includes(id))throw new RejectedProgress('Moto alterada em outro dispositivo.');
   after.garage[id]!.maintenance=structuredClone(saved);
  }
 }
 if(before.finance&&after.finance)after.finance.time=Math.max(before.finance.time,after.finance.time);
 for(const id of before.owned){
  if(!after.owned.includes(id))continue;
  if(action.kind==='carrier'&&before.carrier?.crew.some(w=>w.bike===id&&w.trip))continue;
  const old=before.garage[id],bike=after.garage[id];
  if(old&&bike){
   if((old.km??0)>(bike.km??0))bike.km=old.km;
   for(const field of ['motor','freios','pneus','forkCondition'] as const){
    if(action.kind==='repair'&&action.bike===id&&action.field===field)continue;
    const condition=old[field]??100;
    if(condition<(bike[field]??100))bike[field]=condition;
   }
  }
  const fuel=before.tanks?.[id];
  if(fuel===undefined||action.kind==='rescue'&&action.bike===id)continue;
  const bought=action.kind==='fuel'&&action.bike===id?action.liters??0:0;
  if((after.tanks?.[id]??Infinity)>fuel+bought)(after.tanks??={})[id]=fuel+bought;
 }
 return data;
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
 async pix(request:PixRequest):Promise<PixResult>{
  if(this.flight)await this.flight;
  if(!this.db.pix||this.stopped||this.otherDevice||!this.online())throw Error('Conecte sua conta do Moto Trail Cloud para usar o Pix.');
  await this.sync({inspect:true});
  const base=this.confirmed;
  if(this.state!=='clean'||!base?.cloudRevision||this.flight||!same(this.local,base.document))
   throw Error('Sincronize o progresso no Moto Trail Cloud antes de usar o Pix.');
  const task=this.db.pix(base.cloudRevision,crypto.randomUUID(),request);
  this.flight=task.then(()=>{},()=>{});
  try{
   const {row,info}=await task;
   if(info.delta===0&&request.mode!=='send'&&row.cloudRevision===base.cloudRevision&&same(row.document,base.document))return info;
   const expected=structuredClone(base.document);
   const finance=expected.data.career.finance;
   if(!finance||!Number.isSafeInteger(info.delta)||(request.mode==='send'?info.delta!==-request.cents:request.mode!=='open'||info.delta<=0))
    throw Error('Confirmação Pix inválida. Confira o extrato.');
   finance.bank+=info.delta;
   expected.updatedAt=row.document.updatedAt;expected.revision++;
   if(row.cloudRevision!==base.cloudRevision+1||!same(expected,row.document)||!same(this.local,base.document)){
    this.remote=row;this.status('conflict');
    throw Error('O progresso mudou durante o Pix. Confira o Cloud antes de continuar.');
   }
   this.disk.setItem(this.key(progressKey+'-previous'),JSON.stringify(base.document));
   this.disk.setItem(this.key(progressKey),JSON.stringify(row.document));
   this.acknowledge(row);
   return info;
  }catch(error){
   this.ready=false;
   throw error;
  }finally{this.flight=undefined}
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
 exportBranch(){
  const local=this.local;
  if(!local)throw Error('Progresso local indisponível.');
  return JSON.stringify(this.branch(local));
 }
 get hasRecoveryCopy(){return this.disk.getItem(this.key('cloud-last-archive'))!==null}

 private branch(local:ProgressSave):Branch{
  let ops:PendingOperation[];
  try{ops=this.operations()}catch(error){
   if(!(error instanceof RejectedProgress))throw error;
   return {local,ops:[],base:this.confirmed,overflow:true,damagedJournal:this.disk.getItem(this.key('cloud-operations')),
    request:readJson(this.disk,this.key('cloud-request'))};
  }
  return {local,ops,base:this.confirmed,
   request:readJson(this.disk,this.key('cloud-request')),
   overflow:this.disk.getItem(this.key('cloud-offline-economy'))==='overflow'};
 }
 private archiveBranch(local:ProgressSave,source=this.branch(local),latest=true){
  const branch=JSON.stringify(source);
  if(latest&&this.recoveryCopy()===branch)return;
  const key=this.key('cloud-before-restore:'+local.progressId+':'+local.revision);
  const target=this.disk.getItem(key)!==null && this.disk.getItem(key)!==branch?key+':'+crypto.randomUUID():key;
  this.disk.setItem(target,branch);
  if(latest)this.disk.setItem(this.key('cloud-last-archive'),target);
 }
 private backupKey(key:string){
  return key.startsWith(this.key('cloud-before-restore:'))||key.startsWith(this.key('moto-trail-cloud-backup:'));
 }
 private backup(key:string):Branch{
  if(!this.backupKey(key))throw Error('Backup de outra conta.');
  return this.decodeBranch(this.disk.getItem(key));
 }
 private decodeBranch(raw:string|null):Branch{
  const value=raw&&JSON.parse(raw);
  const local=decodeSave(value?.local?JSON.stringify(value.local):raw);
  if(!local||local.progressId!==this.remote?.document.progressId)throw Error('Backup incompatível com esta conta.');
  const valid=(op:PendingOperation)=>typeof op?.id==='string'&&
   /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(op.id)&&Number.isSafeInteger(op.origin)&&op.origin>=0&&
   typeof op.action?.kind==='string'&&decodeSave(JSON.stringify(op.document))?.progressId===local.progressId;
  if((value.request!=null&&!valid(value.request))||
     (value.ops!==undefined&&(!Array.isArray(value.ops)||value.ops.length>98||!value.ops.every(valid))))
   throw Error('Registro de recuperação inválido.');
  return {local,ops:value.ops??[],base:value.base,request:value.request,overflow:value.overflow,damagedJournal:value.damagedJournal};
 }
 importBackup(raw:string){
  if(raw.length>4194304)throw Error('Arquivo de recuperação muito grande.');
  const branch=this.decodeBranch(raw);
  this.archiveBranch(branch.local,branch,false);
  this.changed();
 }
 backups(){
  const keys=new Set<string>();
  const last=this.disk.getItem(this.key('cloud-last-archive'));
  if(last)keys.add(last);
  for(let i=0;i<(this.disk.length??0);i++){
   const key=this.disk.key?.(i);
   if(key&&this.backupKey(key))keys.add(key);
  }
  return [...keys].flatMap(key=>{
   try{return [{key,document:this.backup(key).local}]}catch{return []}
  }).sort((a,b)=>Date.parse(b.document.updatedAt)-Date.parse(a.document.updatedAt));
 }
 requestCloudBranch(){
  if(!this.remote?.cloudRevision||!this.local)throw Error('Atualize a cópia da conta primeiro.');
  if(!preservesSunday(this.local.data.career.sunday,this.remote.document.data.career.sunday))throw new RejectedProgress('Essa cópia faria Domingo de Manhã retroceder.');
  this.disk.setItem(this.key('cloud-restore'),JSON.stringify({remote:this.remote.cloudRevision,local:this.local,archive:true}));
  this.disk.removeItem(this.key('cloud-resolution'));
 }

 constructor(readonly owner:string,private disk:Disk,private db:SyncBackend,private online:()=>boolean,
  private changed:()=>void=()=>{}){}
 private key(name:string){return profileKey(name,this.owner)}
 get local(){return decodeSave(this.disk.getItem(this.key(progressKey)))}
 get confirmed(){return readJson<Snapshot>(this.disk,this.key('cloud-confirmed'))}
 get pendingMirrorRefund(){
  const local=this.local;
  return local&&this.remote?mirrorRefund(this.remote,this.branch(local)):0;
 }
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
  if(!this.pending){
   this.disk.removeItem(this.key('cloud-offline-economy'));
   this.disk.removeItem(this.key('cloud-request'));
   this.storeOperations([]);
   this.retry=0;this.retryAt=0;clearTimeout(this.retryTimer);
   this.journalUnavailable=false;
  }
  this.status(this.pending?'pending':'clean');
 }
 private archive(local:ProgressSave){
  // Distinct backups even for forks with the same document id and local revision.
  this.disk.setItem(this.key('cloud-before-restore:'+crypto.randomUUID()),JSON.stringify(local));
 }
 private preserveCorrupt(raw:string){
  const key=this.key(progressKey+'-corrupt');
  const old=this.disk.getItem(key);
  this.disk.setItem(old!==null&&old!==raw?key+':'+crypto.randomUUID():key,raw);
 }
 private install(row:Snapshot){
  const local=this.local;
  if(!preservesSunday(local?.data.career.sunday,row.document.data.career.sunday))throw new RejectedProgress('Essa cópia faria Domingo de Manhã retroceder.');
  if(local && !same(local,row.document))this.archiveBranch(local);
  if(!local){
   const raw=this.disk.getItem(this.key(progressKey));
   if(raw!==null){
    let version:unknown;
    try{version=JSON.parse(raw)?.version}catch{/* Keep the exact unreadable source. */}
    if(typeof version==='number'&&version>row.document.version)throw new RejectedProgress('Atualize o jogo para abrir este save.');
    this.preserveCorrupt(raw);
   }
  }
  this.disk.setItem(this.key(progressKey),JSON.stringify(row.document));
  // Local recovery must not resurrect a discarded branch if the head becomes corrupt.
  this.disk.setItem(this.key(progressKey+'-previous'),JSON.stringify(row.document));
  this.storeOperations([]);
  this.disk.removeItem(this.key('cloud-offline-economy'));
  this.disk.removeItem(this.key('cloud-restore'));
  this.disk.removeItem(this.key('cloud-resolution'));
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
    this.preserveCorrupt(raw);
    this.disk.setItem(key,previous);
   }
  }
  const local=this.local,base=this.confirmed;
  const intent=readJson<Resolution>(this.disk,this.key('cloud-resolution'));
  if(intent){
   const unchanged=same(local,intent.local);
   if('rejected' in intent){
    if(unchanged&&row.cloudRevision===intent.expected&&!same(local,row.document)){
     this.status('conflict',intent.rejected);return;
    }
   }else if(row.cloudRevision===intent.revision&&same(row.document,intent.target)&&unchanged){
    if(allowInstall){this.install(row);return}
    if(!same(local,row.document)){
     this.status('incoming','Envio confirmado. Carregue o progresso da nuvem para finalizar.');return;
    }
   }
   this.disk.removeItem(this.key('cloud-resolution'));
   if(!same(local,row.document)){
    const message=!unchanged?'O progresso local mudou durante o envio. Compare as cópias antes de escolher.':
     row.cloudRevision===intent.expected?'O envio não foi confirmado. A nuvem continua na versão anterior. Confira as cópias e tente novamente.':
     'A versão da nuvem difere do envio. Compare as cópias antes de escolher.';
    this.status('conflict',message);return;
   }
  }
  const choice=readJson<{remote:number;local:ProgressSave;archive?:boolean}>(this.disk,this.key('cloud-restore'));
  if(allowInstall && (!local || (choice?.remote===row.cloudRevision && same(choice?.local,local) && (this.canRestore||choice?.archive)))){
   this.install(row);return;
  }
  if(choice){
   this.disk.removeItem(this.key('cloud-restore'));
   if(!same(local,row.document)){this.status('conflict','Uma das versões mudou. Confira os dados novamente.');return}
  }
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
  // Each locker transfer needs its own receipt, even if no money changed hands.
  const important=!!action.assist||action.kind!=='checkpoint'||!sameBalance(old.data.career.money,next.data.career.money)
   ||!same(old.data.career.needs?.lockers,next.data.career.needs?.lockers);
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
 // Pin both versions displayed by the UI. A second click, another tab or a stale
 // comparison must never authorize a different local document or cloud revision.
 async resolve(choice:'local'|'cloud'|'backup',local:ProgressSave,remote:Snapshot,backup?:{key:string;document:ProgressSave}){
  if(this.flight||this.otherDevice||this.stopped)throw Error('Aguarde a sincronização ou recupere o acesso a esta conta.');
  if(!this.online()){this.offline();throw Error(syncText.offline)}
  const task=this.applyChoice(choice,local,remote,backup);
  this.flight=task.then(()=>{},()=>{});
  try{return await task}finally{this.flight=undefined}
 }
 private async applyChoice(choice:'local'|'cloud'|'backup',local:ProgressSave,remote:Snapshot,backup?:{key:string;document:ProgressSave}){
  try{
   this.status('saving','Conferindo as revisões…');
   this.nextRenewal=0;
   await this.writer();
   const head=await this.db.read(this.owner);
   this.remote=head;
   if(!head?.cloudRevision||head.cloudRevision!==remote.cloudRevision||!same(head.document,remote.document)||!same(local,this.local))
    throw new RejectedProgress('Uma das versões mudou. Compare novamente antes de confirmar.');
   const branch=this.branch(local);
   this.archiveBranch(local,branch);
   if(choice==='cloud'){
    this.requestCloudBranch();
    return true;
   }
   const source=choice==='backup'&&backup?this.backup(backup.key):branch;
   if(choice==='backup'&&!same(source.local,backup?.document))throw new RejectedProgress('Confira o backup novamente.');
   if(source.local.progressId!==head.document.progressId)
    throw new RejectedProgress('A cópia pertence a outro progresso. As duas versões foram preservadas.');
   if(!preservesSunday(head.document.data.career.sunday,source.local.data.career.sunday)||!preservesSunday(local.data.career.sunday,source.local.data.career.sunday))throw new RejectedProgress('Essa cópia faria Domingo de Manhã retroceder.');
   const expected=head.cloudRevision;
   let target:ProgressSave,revision:number,send:()=>Promise<Snapshot|null>;
   // New story receipts must go through the validated operation chain, even on recovery.
   if(this.db.replace&&!mirrorRefund(head,source)&&maintenanceSnapshot(head.document)===maintenanceSnapshot(source.local)&&head.document.data.career.sunday?.step===source.local.data.career.sunday?.step){
    target={...source.local,revision:Math.max(head.document.revision+1,source.local.revision)};
    revision=expected+1;
    send=()=>this.db.replace!(this.owner,expected,target);
   }else{
    if(!this.db.resolve||source.overflow)throw new RejectedProgress('O servidor não oferece substituição completa.');
    const steps=this.recoverySteps(head,source);
    if(steps.length>89)throw new RejectedProgress('O histórico excede o limite de recuperação em uma transação. Guarde a cópia pendente para suporte.');
    target=steps.at(-1)!.document;
    revision=expected+steps.length;
    send=()=>this.db.resolve!(this.owner,expected,steps);
   }
   // Retain both sides even if the connection drops after PostgreSQL commits.
   this.archiveBranch(head.document,{local:head.document,ops:[],base:head},false);
   const key=this.key('cloud-resolution');
   const pending=JSON.stringify({local,target,revision,expected});
   this.disk.setItem(key,pending);
   this.disk.removeItem(this.key('cloud-restore'));
   // A validation failure is definitive. Only an ambiguous reply needs
   // the target document for recovery after a lost connection.
   let saved:Snapshot|null;
   try{saved=await send()}catch(error){
    if(error instanceof RejectedProgress&&this.disk.getItem(key)===pending)
     this.disk.setItem(key,JSON.stringify({local,expected,rejected:error.message}));
    throw error;
   }
   if(!saved){
    this.remote=await this.db.read(this.owner);
    throw new RejectedProgress('A revisão da conta mudou. Compare as cópias novamente.');
   }
   if(saved.cloudRevision!==revision||!same(saved.document,target))throw Error('A confirmação do servidor não corresponde ao envio.');
   this.remote=saved;this.ready=true;
   if(!same(local,this.local))throw new RejectedProgress('O dispositivo mudou durante a confirmação. As cópias estão preservadas.');
   if(!same(local,saved.document)||branch.damagedJournal!=null)return true; // Install only at boot.
   this.disk.removeItem(this.key('cloud-resolution'));
   this.acknowledge(saved);
   return false;
  }catch(error){
   this.ready=error instanceof RejectedProgress;
   if(error instanceof WriterConflict)this.status(this.hadLease?'displaced':'occupied');
   else if(error instanceof ExpiredAccount)this.status('expired');
   else if(error instanceof RejectedProgress)this.status('conflict',error.message);
   else this.status(this.online()?'failed':'offline','Não foi possível confirmar. Confira a conexão e o espaço para backup.');
   throw error;
  }
 }
 private recoverySteps(head:Snapshot,branch:Branch){
  const {local,request}=branch;
  const refund=mirrorRefund(head,branch);
  const fork=branch.base?.cloudRevision!==head.cloudRevision&&branch.base?.document?.progressId===head.document.progressId;
  let ops=[...branch.ops];
  const seen=ops.findIndex(op=>same(op.document,head.document));
  if(seen>=0)ops=ops.slice(seen+1);
  if(!same(ops.at(-1)?.document,local)){
   const from=ops.at(-1)?.document??head.document;
   ops.push(request&&same(request.document,local)?request:{
    id:crypto.randomUUID(),origin:head.cloudRevision!,document:local,action:operationBetween(from,local)
   });
  }
  let previous=head.document;
  return ops.map((op,i)=>{
   if(op.document.progressId!==previous.progressId||op.origin>head.cloudRevision!||
      (i>0&&op.document.revision<=ops[i-1].document.revision))
    throw new RejectedProgress('Sequência de revisões inválida. O backup foi preservado.');
   const document={...op.document,revision:Math.max(previous.revision+1,op.document.revision)};
   // Preserve subsequent deltas and the original backup. The server validates
   // every step atomically before the corrected save can be installed.
   if(refund)document.data={...document.data,career:{...document.data.career,money:document.data.career.money+refund}};
   if(fork)document.data=reconcileRide(previous,op.document,op.action,i?ops[i-1].document:branch.base?.document);
   // Pre-022 clients added radar points to the old license. Keep the server's
   // inactive record through the replay, including checkpoints after a ticket.
   const prior=previous.data.career.finance?.driver;
   const {career}=document.data,finance=career.finance,driver=finance?.driver;
   if(prior&&!prior.passed&&prior.issued>=0&&finance&&driver&&!driver.passed&&
      prior.issued===driver.issued&&!same(prior,driver)){
    document.data={...document.data,career:{...career,finance:{...finance,driver:prior}}};
   }
   const action=['checkpoint','speeding','license','parking'].includes(op.action.kind)||op.action.kind==='fuel'&&op.action.liters===0
    ?operationBetween(previous,document):op.action;
   previous=document;
   return {...op,document,action};
  });
 }
 sync(options:{boot?:boolean;inspect?:boolean;resolvePreferences?:boolean}={}):Promise<void>{
  if(this.flight)return this.flight;
  this.flight=this.perform(options).finally(()=>{
   this.flight=undefined;
   if(this.pending && this.state==='pending')this.requestSoon();
  });
  return this.flight;
 }
 receivedTiger660=false;
 private async newYearGift(){
  // Only at solo boot, after the offline journal has been accepted.
  const base=this.confirmed;
  if(!this.db.claimTiger660||this.state!=='clean'||this.pending||!base?.cloudRevision||!same(this.local,base.document))return;
  const gift=await this.db.claimTiger660(base.cloudRevision);
  if(!gift)return;
  if(gift.cloudRevision!==base.cloudRevision+1||gift.document.progressId!==base.document.progressId||
     !gift.document.data.career.owned.includes('tiger660')||!same(this.local,base.document)){
   this.remote=gift;this.status('conflict');return;
  }
  this.install(gift);
  this.receivedTiger660=true;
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
   if(!this.pending && !choosing){
    if(options.boot)await this.newYearGift();
    return;
   }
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
   if(options.boot)await this.newYearGift();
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
