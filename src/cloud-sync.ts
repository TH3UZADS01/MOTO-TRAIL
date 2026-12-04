import {decodeSave,profileKey,progressKey} from './save-store';
import type {ProgressSave} from './save-schema';
import type {Snapshot} from './cloud-progress';
import {RejectedProgress} from './cloud-progress';

type Disk=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export interface SyncBackend {
 read(owner:string):Promise<Snapshot|null>;
 commit(owner:string,expected:number,document:ProgressSave,preferencesOnly:boolean):Promise<Snapshot|null>;
}
export const syncText={
 loading:'Carregando seu progresso...',clean:'Progresso sincronizado',saving:'Salvando progresso...',
 pending:'Alterações pendentes',offline:'Sem conexão com a internet',failed:'Falha na sincronização',
 conflict:'Conflito de progresso',incoming:'Uma versão mais recente está disponível',unlinked:'Vinculação pendente',
};
type State=keyof typeof syncText;
// PostgreSQL jsonb and the browser do not necessarily enumerate object keys in the same order.
function stable(value:unknown):string{
 return JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
const same=(a:unknown,b:unknown)=>stable(a)===stable(b);
function economic(save:ProgressSave){
 const c=save.data.career;
 return [c.money,c.owned,c.completedFreights,c.completedTrips,c.cubUnlocked,save.data.explored,save.data.caramelos,c.expedition,
  Object.entries(c.garage).sort(([a],[b])=>a.localeCompare(b)).map(([id,g])=>[id,g?.box,g?.tyre,g?.color,g?.prep]),save.data.colors];
}
function economicChanged(a:ProgressSave,b:ProgressSave){return !same(economic(a),economic(b))}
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
 constructor(readonly owner:string,private disk:Disk,private db:SyncBackend,private online:()=>boolean,
  private changed:()=>void=()=>{}){}
 private key(name:string){return profileKey(name,this.owner)}
 get local(){return decodeSave(this.disk.getItem(this.key(progressKey)))}
 get confirmed(){return readJson<Snapshot>(this.disk,this.key('cloud-confirmed'))}
 get held(){return this.disk.getItem(this.key('cloud-offline-economy'))!==null}
 get canRestore(){
  const local=this.local,base=this.confirmed;
  if(!local||!this.remote)return false;
  return preferencesOnly(local,this.remote.document) || (!!base && preferencesOnly(local,base.document));
 }
 private status(state:State,message=''){this.state=state;this.message=message;this.changed()}
 private acknowledge(row:Snapshot){
  this.disk.setItem(this.key('cloud-confirmed'),JSON.stringify(row));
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
  if(local)this.archive(local);
  else if(this.disk.getItem(this.key(progressKey))!==null)throw Error('O save local precisa ser recuperado antes da substituição.');
  this.disk.setItem(this.key(progressKey),JSON.stringify(row.document));
  // Local recovery must not resurrect a discarded branch if the head becomes corrupt.
  this.disk.setItem(this.key(progressKey+'-previous'),JSON.stringify(row.document));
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
  const local=this.local,base=this.confirmed;
  const choice=readJson<{remote:number;local:ProgressSave}>(this.disk,this.key('cloud-restore'));
  if(allowInstall && (!local || (choice?.remote===row.cloudRevision && same(choice?.local,local) && this.canRestore))){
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
    if(!same(economic(local),economic(row.document)))this.disk.setItem(this.key('cloud-offline-economy'),'1');
    this.acknowledge(row);return;
   }
  }
  if(!base || base.cloudRevision!==row.cloudRevision || local.progressId!==row.document.progressId ||
     local.revision<=row.document.revision){this.status('conflict');return}
  if(economicChanged(local,base.document) && !same(economic(local),readJson(this.disk,this.key('cloud-online-changes'))))
   this.disk.setItem(this.key('cloud-offline-economy'),'1');
  this.pending=true;this.status('pending');
 }
 record(old:ProgressSave,next:ProgressSave){
  const important=economicChanged(old,next);
  if(important){
   try{
    if(!this.online()||!this.ready||this.state==='failed'||this.state==='offline')
     this.disk.setItem(this.key('cloud-offline-economy'),'1');
    else this.disk.setItem(this.key('cloud-online-changes'),JSON.stringify(economic(next)));
   }catch{
    this.journalUnavailable=true;
    this.status('failed','Sem espaço para registrar as alterações pendentes. O save local foi mantido.');return;
   }
  }
  this.pending=true;
  if(!this.online())this.status('offline','Alterações pendentes neste dispositivo.');
  else if(!['saving','conflict','incoming','unlinked'].includes(this.state))this.status('pending');
  if(important)this.requestSoon();
 }
 requestSoon(){
  if(!this.soon && !this.stopped)this.soon=setTimeout(()=>{this.soon=undefined;void this.automatic()},1800);
 }
 private automatic(){
  if(this.stopped||Date.now()<this.retryAt||['conflict','incoming','unlinked'].includes(this.state))return;
  if(this.pending||!this.ready)return this.sync();
 }
 start(){
  if(!this.tick)this.tick=setInterval(()=>void this.automatic(),60000);
 }
 stop(){
  this.stopped=true;clearTimeout(this.soon);clearTimeout(this.retryTimer);clearInterval(this.tick);
 }
 offline(){
  this.ready=false;
  const local=this.local;
  this.pending ||= !!local && !same(local,this.confirmed?.document);
  this.status('offline',this.pending?'Alterações pendentes neste dispositivo.':'');
 }
 sync(options:{boot?:boolean;inspect?:boolean;resolvePreferences?:boolean}={}):Promise<void>{
  if(this.flight)return this.flight;
  this.flight=this.perform(options).finally(()=>{this.flight=undefined});
  return this.flight;
 }
 private async perform(options:{boot?:boolean;inspect?:boolean;resolvePreferences?:boolean}){
  if(this.journalUnavailable)return;
  if(!this.online()){this.offline();return}
  try{
   if(!this.ready||options.inspect||options.boot){
    this.status('loading');await this.reconcile(!!options.boot);
   }
   const base=this.confirmed,row=this.remote,local=this.local;
   if(!local||!row||this.state==='incoming'||this.state==='unlinked')return;
   const choosing=!!options.resolvePreferences;
   if(this.state==='conflict'&&!choosing)return;
   if(choosing && !preferencesOnly(local,row.document)){this.status('conflict','Esta versão alteraria dados de jogo já confirmados.');return}
   if(!this.pending && !choosing)return;
   if(this.held && !preferencesOnly(local,row.document)){
    this.status('conflict','O progresso offline está neste dispositivo e aguarda validação econômica.');return;
   }
   if(!choosing && (!base||row.cloudRevision!==base.cloudRevision||local.progressId!==base.document.progressId||
      local.revision<=base.document.revision)){this.status('conflict');return}
   if(!row.cloudRevision)throw Error('O banco precisa da migração de sincronização.');
   if(choosing)this.archive(local);
   const doc=choosing?{...local,revision:Math.max(local.revision,row.document.revision)+1}:local;
   this.disk.setItem(this.key('cloud-outbox'),JSON.stringify(doc));
   this.status('saving');
   const saved=await this.db.commit(this.owner,row.cloudRevision,doc,choosing||this.held);
   if(!saved){await this.reconcile(false);return}
   if(!same(saved.document,doc))throw Error('O servidor não confirmou o documento enviado.');
   if(choosing){
    // Only the revision changes. Never overwrite edits made during the request.
    if(same(this.local,local))this.disk.setItem(this.key(progressKey),JSON.stringify(doc));
   }
   this.acknowledge(saved);this.retry=0;this.retryAt=0;clearTimeout(this.retryTimer);
  }catch(err){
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
