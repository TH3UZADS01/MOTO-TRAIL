import type {Career} from './career';
import {ledger} from './finance';
import type {VehicleId} from './vehicles';
import {dayMs} from './world-clock';
import {penalty,type Ticket} from './fines';

export const tuition=800;
export type Driver={issued:number;points:number;until:number;passed?:true};
export const applicant=():Driver=>({issued:-1,points:0,until:0});
export function readDriver(value:unknown){
 const d=value as Driver;
 if(!d||!Number.isSafeInteger(d.issued)||d.issued< -1||d.issued>1e8||
  !Number.isSafeInteger(d.points)||d.points<0||d.points>49||
  !Number.isSafeInteger(d.until)||d.until<0||d.until>1e8)return;
 return {issued:d.issued,points:d.points,until:d.until,...(d.passed===true?{passed:true as const}:{})};
}
type Account=Pick<Career,'finance'>;
export function license(s:Account){
 const day=Math.floor((s.finance?.time??0)/dayMs);
 // Old documents stay byte-compatible until the first approval on the new track.
 const {issued,points,until}=s.finance?.driver?.passed?s.finance.driver:applicant();
 const status=issued<0?'Não habilitado':until>day?'Suspensa':'Válida';
 return {issued,points:until&&until<=day?0:points,until,status};
}
export function recordPoints(s:Account,t:Ticket){
 const current=license(s);
 if(current.status!=='Válida')return;
 const points=current.points+penalty(t)!.points;
 s.finance!.driver={issued:current.issued,points,until:points>=40?Math.floor(t.time/dayMs)+7:0,passed:true};
}
export type Exam='Primeira habilitação'|'Reciclagem'|'Treino';
export function passExam(s:Career,exam:Exam){
 if(exam==='Treino')return;
 const current=license(s),first=exam==='Primeira habilitação';
 if(current.status!==(first?'Não habilitado':'Suspensa'))throw Error('Confira a situação da CNH.');
 if(first&&s.money<tuition)throw Error('É preciso ter R$ 800 na carteira.');
 const f=ledger(s);
 if(first)s.money-=tuition;
 f.driver={issued:first?Math.floor(f.time/dayMs):current.issued,points:0,until:0,passed:true};
}
// Stable fictional identifiers per profile and model (one copy per garage).
export function plate(profile:string,id:VehicleId){
 let seed=0;
 for(const c of profile+id)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
 return 'LLLNLNN'.replace(/./g,k=>{
  const base=k==='L'?26:10,digit=seed%base;
  seed=Math.floor(seed/base);
  return String.fromCharCode((base===26?65:48)+digit);
 });
}
