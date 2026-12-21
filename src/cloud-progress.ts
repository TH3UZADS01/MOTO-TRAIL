import {decodeSave, profileKey, profileStore, progressKey} from './save-store';
import {preservesSunday} from './sunday';
import type {ProgressSave} from './save-schema';

export const preferredProfile='moto-trail-cloud-profile';
export class WriterConflict extends Error {}
export class ExpiredAccount extends Error {}
export class RejectedProgress extends Error {}
export const roomProfile='moto-trail-room-profile';
export function accountChangeBlock(network:{active:boolean;connecting:boolean;recovery?:unknown},hasContract:boolean){
 if(network.active||network.connecting||network.recovery)return 'Saia da sala para gerenciar sua conta.';
 return hasContract?'Conclua ou encerre o frete antes de trocar de perfil.':'';
}
export type Snapshot={document:ProgressSave;linkedAt:string;cloudRevision?:number};
export interface InitialProgressBackend {
 read(owner:string):Promise<Snapshot|null>;
 insert(owner:string,document:ProgressSave):Promise<Snapshot>;
}
type Disk=Pick<Storage,'getItem'|'setItem'>;
type Candidate={owner:string|null;document:ProgressSave;raw:string};

export async function bootProfile(disk:Disk,tab:Pick<Storage,'getItem'|'setItem'|'removeItem'>,sessionOwner:()=>Promise<string|undefined>){
 if(tab.getItem('ride-room-v2'))return tab.getItem(roomProfile);
 const preferred=disk.getItem(preferredProfile);
 const owner=preferred && await sessionOwner()===preferred?preferred:null;
 if(owner)tab.setItem(roomProfile,owner);else tab.removeItem(roomProfile);
 return owner;
}

function candidate(disk:Disk,owner:string|null):Candidate {
 const key=profileKey(progressKey,owner);
 if(disk.getItem(key)===null)profileStore(disk,owner).read();
 const raw=disk.getItem(key),document=decodeSave(raw);
 if(!raw||!document)throw new Error('O save local precisa ser recuperado antes da vinculação.');
 return {owner,raw,document};
}

const claimKey=(id:string)=>'moto-trail-cloud-claim:'+id;
export class InitialLink {
 constructor(private disk:Disk,private backend:InitialProgressBackend){}

 async inspect(owner:string){
  const remote=await this.backend.read(owner);
  const accountExists=this.disk.getItem(profileKey(progressKey,owner))!==null;
  let local=candidate(this.disk,accountExists?owner:null);
  const claimed=this.disk.getItem(claimKey(local.document.progressId));
  if(!accountExists && claimed && claimed!==owner && !remote)local=candidate(this.disk,owner);
  return {remote,local};
 }

 private backup(local:Candidate){
  if(this.disk.getItem(profileKey(progressKey,local.owner))!==local.raw)
   throw new Error('O progresso mudou. Confira os dados novamente.');
  const key=profileKey(`moto-trail-cloud-backup:${local.document.progressId}:${local.document.revision}`,local.owner);
  const existing=this.disk.getItem(key);
  if(existing!==null && existing!==local.raw)throw new Error('O backup existente é diferente. Ambos os saves foram preservados.');
  if(existing===null)this.disk.setItem(key,local.raw);
 }

 async upload(owner:string,local:Candidate){
  this.backup(local);
  const document=structuredClone(local.document);
  if(!local.owner)delete document.data.batteryAssists;
  const remote=await this.backend.insert(owner,document);
  if(remote.document.progressId!==local.document.progressId || remote.document.revision!==local.document.revision)
   throw new Error('O servidor não confirmou essa revisão do progresso.');
  return remote;
 }

 // The account namespace is initialized once. Later logins never replace a newer local save.
 activate(owner:string,local:Candidate,remote:Snapshot,chooseRemote=false){
  this.backup(local);
  const accountKey=profileKey(progressKey,owner);
  if(local.owner && local.owner!==owner)throw new Error('Este progresso pertence a outra conta.');
  const existing=this.disk.getItem(accountKey);
  if(existing!==null && (local.owner!==owner || existing!==local.raw))
   throw new Error('O progresso da conta mudou em outra aba. Confira novamente.');
  if(existing!==null && local.document.progressId!==remote.document.progressId)
   throw new Error('Os identificadores de progresso são diferentes. As duas cópias foram preservadas. Abra o perfil da conta para comparar as versões.');
  if(existing===null){
   const same=local.document.progressId===remote.document.progressId;
   const save=structuredClone(!chooseRemote && same && local.document.revision>=remote.document.revision?local.document:remote.document);
   if(!local.owner&&!remote.document.data.batteryAssists)delete save.data.batteryAssists;
   if(same&&(!preservesSunday(local.document.data.career.sunday,save.data.career.sunday)||
     !preservesSunday(remote.document.data.career.sunday,save.data.career.sunday)))
    throw new RejectedProgress('Essa vinculação faria Domingo de Manhã retroceder. As cópias foram preservadas.');
   this.disk.setItem(accountKey,JSON.stringify(save));
  }
  this.disk.setItem(claimKey(remote.document.progressId),owner);
  if(remote.cloudRevision && (existing===null || local.raw===JSON.stringify(remote.document)))
   this.disk.setItem(profileKey('cloud-confirmed',owner),JSON.stringify(remote));
  this.disk.setItem(preferredProfile,owner);
 }
}
