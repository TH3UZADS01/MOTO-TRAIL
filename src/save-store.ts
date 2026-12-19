import {initial as newFinance} from './finance';
import {applicant} from './license';
import {object,SAVE_VERSION,validateCooldowns,validateProgress,type ProgressData,type ProgressSave} from './save-schema';
import type {Job} from './career';

export const progressKey='moto-trail-progress';
export const legacyBackupKey=progressKey+'-legacy-backup';
export const previousSaveKey=progressKey+'-previous';
const corruptSaveKey=progressKey+'-corrupt';
const cooldownKey='moto-trail-freight-cooldowns';
const migratedFreightKey='moto-trail-migrated-freight';
const sessionFreightKey='moto-trail-freight-was-active';

type SaveStorage=Pick<Storage,'getItem'|'setItem'>;
const legacyKeys={
 career:['moto-trail-career-v2','moto-trail-career-v1'],
 settings:['pe-na-estrada'],
 colors:['bike-colors-v2','bike-colors-v1'],
 dirt:['bike-dirt-v2','bike-dirt-v1'],
 fuel:['ride-fuel-v2','ride-fuel-v1'],
 explored:['explored-places-v2','explored-places-v1'],
 caramelos:['caramelos-mission-v3','caramelos-mission-v2','caramelos-mission-v1'],
 soloPosition:['moto-trail-travel-v1'],
 nickname:['ride-nickname'],
};
const parse=(raw:string|null|undefined):unknown=>{
 if(raw===null||raw===undefined)return;
 try{return JSON.parse(raw)}catch{return undefined}
};

type SaveReference=Pick<ProgressSave,'progressId'|'revision'>;
type CommitObserver=(old:ProgressSave,next:ProgressSave,job?:Job|null)=>void;
export class SaveConflict extends Error {
 constructor(){super('O progresso foi alterado desde a última leitura.');this.name='SaveConflict'}
}

export function decodeSave(raw:string|null):ProgressSave|undefined {
 const saved=object(parse(raw));
 if(saved.version!==SAVE_VERSION||typeof saved.progressId!=='string'||!saved.progressId||
    typeof saved.updatedAt!=='string'||!Number.isFinite(Date.parse(saved.updatedAt))||
    typeof saved.revision!=='number'||!Number.isSafeInteger(saved.revision)||saved.revision<0||
    !Object.keys(object(object(saved.data).career)).length)return;
 return {version:SAVE_VERSION,progressId:saved.progressId,updatedAt:saved.updatedAt,
  revision:saved.revision,data:validateProgress(saved.data)};
}

export class LocalProgressStore {
 constructor(private readonly storage:SaveStorage,private readonly committed?:CommitObserver){}

 read():ProgressSave {
  const raw=this.storage.getItem(progressKey);
  const saved=decodeSave(raw);
  if(saved)return saved;
  const previous=decodeSave(this.storage.getItem(previousSaveKey));
  if(previous)return previous;
  const originals:Record<string,string>={};
  for(const key of Object.values(legacyKeys).flat()){
   const value=this.storage.getItem(key);
   if(value!==null)originals[key]=value;
  }
  const legacy=(name:keyof typeof legacyKeys)=>{
   for(const key of legacyKeys[name]){
    const entry=parse(originals[key]);
    if(Array.isArray(entry)){
     if(name==='explored'||name==='caramelos')return entry;
    }else if(entry&&typeof entry==='object')return entry;
   }
  };
  if(raw!==null && !this.newerVersion(raw) && !(Object.values(originals).includes(raw) && legacy('settings'))){
   this.backupCorrupt(raw);
   throw new Error('O save está danificado. O arquivo original foi preservado para recuperação.');
  }
  const career=object(legacy('career')),fuel=legacy('fuel');
  const initial:ProgressSave={
   version:SAVE_VERSION,progressId:crypto.randomUUID(),updatedAt:new Date().toISOString(),revision:0,
   data:validateProgress({
    career:{...career,...(fuel?{tanks:{...object(fuel),...object(career.tanks)}}:{})},
    settings:legacy('settings'),colors:legacy('colors'),dirt:legacy('dirt'),explored:legacy('explored'),
    caramelos:legacy('caramelos'),soloPosition:legacy('soloPosition'),nickname:originals['ride-nickname'],
   }),
  };
  if(!Object.keys(originals).length){
   const s=initial.data.career;
   s.finance={...newFinance(s),driver:applicant()};
  }
  // Leave a newer format untouched even if this version has to read the legacy copy.
  if(this.newerVersion(raw))return initial;
  try{
   if(Object.keys(originals).length&&!this.storage.getItem(legacyBackupKey))
    this.storage.setItem(legacyBackupKey,JSON.stringify(originals));
   if(career.job&&typeof career.job==='object')this.storage.setItem(migratedFreightKey,'1');
   if(Array.isArray(career.cooldowns)&&this.storage.getItem(cooldownKey)===null)
    this.storage.setItem(cooldownKey,JSON.stringify(validateCooldowns(career.cooldowns)));
   this.backupCorrupt(raw);
   this.storage.setItem(progressKey,JSON.stringify(initial));
  }catch{
   // A readable legacy save remains usable when storage is read-only or full.
  }
  return initial;
 }

 update(edit:(data:ProgressData)=>void,expected?:SaveReference,job?:Job|null|(()=>Job|null)):ProgressSave {
  const current=this.read();
  if(expected&&(current.progressId!==expected.progressId||current.revision!==expected.revision))throw new SaveConflict();
  const data=structuredClone(current.data);
  edit(data);
  const validated=validateProgress(data);
  const raw=this.storage.getItem(progressKey);
  if(this.newerVersion(raw))throw new Error('Este progresso requer uma versão mais recente do jogo.');
  const latest=decodeSave(raw);
  if(latest&&(latest.progressId!==current.progressId||latest.revision!==current.revision))throw new SaveConflict();
  if(latest&&JSON.stringify(validated)===JSON.stringify(current.data))return current;
  const next:ProgressSave={...current,revision:current.revision+1,updatedAt:new Date().toISOString(),data:validated};
  if(latest)this.storage.setItem(previousSaveKey,raw!);
  else {
   // A failed initial migration must be retried before any write can replace it.
   if(!this.storage.getItem(legacyBackupKey)&&Object.values(legacyKeys).flat().some(key=>this.storage.getItem(key)!==null))
    throw new Error('Não foi possível guardar o backup do progresso anterior.');
   this.backupCorrupt(raw);
  }
  if(this.storage.getItem(progressKey)!==raw)throw new SaveConflict();
  this.storage.setItem(progressKey,JSON.stringify(next));
  // A notification failure must never turn an already committed purchase or payout into a failed transaction.
  try{this.committed?.(current,next,typeof job==='function'?job():job)}catch{console.warn('Progresso local salvo. Consulte o status da sincronização.')}
  return next;
 }

 private newerVersion(raw:string|null){
  const version=object(parse(raw)).version;
  return typeof version==='number'&&version>SAVE_VERSION;
 }

 private backupCorrupt(raw:string|null){
  if(raw!==null)this.storage.setItem(corruptSaveKey,raw);
 }
}

const memory=new Map<string,string>();
const memoryStorage:SaveStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>{memory.set(key,value)}};
// Fixed for the lifetime of the running game, including its final pagehide writes.
let gameOwner:string|null=null;
let observer:CommitObserver|undefined;
export function observeLocalCommits(listener?:typeof observer){observer=listener}
export function setBootOwner(owner:string|null){gameOwner=owner}
export function currentOwner(){return gameOwner}
export function profileKey(key:string,owner=gameOwner){return owner?`moto-trail-account:${owner}:${key}`:key}
export function profileStore(storage:SaveStorage,owner:string|null){
 return new LocalProgressStore({
  getItem:key=>storage.getItem(profileKey(key,owner)),
  setItem:(key,value)=>storage.setItem(profileKey(key,owner),value),
 },owner && owner===gameOwner?observer:undefined);
}
export function localProgress(){
 try{if(typeof localStorage!=='undefined')return profileStore(localStorage,gameOwner)}catch{}
 return profileStore(memoryStorage,gameOwner);
}

export function readFreightCooldowns(){
 try{return validateCooldowns(parse(localStorage.getItem(profileKey(cooldownKey))))}catch{return []}
}

export function saveFreightCooldowns(cooldowns:ReturnType<typeof readFreightCooldowns>){
 try{
  const value=JSON.stringify(cooldowns);
  if(localStorage.getItem(profileKey(cooldownKey))!==value)localStorage.setItem(profileKey(cooldownKey),value);
 }catch{}
}

export function consumeFreightNotice(){
 try{
  const canceled=sessionStorage.getItem(profileKey(sessionFreightKey))==='1'||localStorage.getItem(profileKey(migratedFreightKey))==='1';
  sessionStorage.removeItem(profileKey(sessionFreightKey));
  if(localStorage.getItem(profileKey(migratedFreightKey))==='1')localStorage.removeItem(profileKey(migratedFreightKey));
  return canceled;
 }catch{return false}
}
export function rememberActiveFreight(active:boolean){
 try{
  if(active)sessionStorage.setItem(profileKey(sessionFreightKey),'1');
  else sessionStorage.removeItem(profileKey(sessionFreightKey));
 }catch{}
}
