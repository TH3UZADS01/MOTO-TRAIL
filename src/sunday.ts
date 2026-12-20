// One monotonically increasing cursor is the receipt for every item and payment.
// Missing story = never started. Inventories and the journal are views of that cursor.
export const stages=['meet','offer','part','install','papers','register','officer','paint','invite','ready','ride','coffee','climb','arrive','photo','thanks','done'] as const;
export type Stage=typeof stages[number];
export type Sunday={step:number;paused:boolean;paint?:string;souvenir?:true;metres?:number};
type Account={sunday?:Sunday;money:number};
export const original='#b32b26';
export function readSunday(value:unknown):Sunday|undefined{
 const s=value as Sunday;
 if(!s||!Number.isInteger(s.step)||!stages[s.step])return;
 const saved:Sunday={step:s.step,paused:s.step<16&&s.paused===true};
 if(s.step>=8){
  saved.paint=typeof s.paint==='string'&&/^#[0-9a-f]{6}$/i.test(s.paint)?s.paint:original;
  if(s.souvenir===true)saved.souvenir=true;
 }
 if((s.step===10||s.step===12)&&Number.isSafeInteger(s.metres)&&s.metres!>0)saved.metres=s.metres;
 return saved;
}
export function preservesSunday(a?:Sunday,b?:Sunday){
 return !a||!!b&&b.step>=a.step&&(!a.paint||a.paint===b.paint)&&(!a.souvenir||b.souvenir)&&
  (a.step!==b.step||(b.metres??0)>=(a.metres??0));
}
export function journal(s?:Sunday){
 const step=s?.step??0;
 return {stage:stages[step],mission:step<4?1:step<9?2:3,
  status:!s?'Não iniciada':step===16?'Concluída':s.paused?'Pausada':'Ativa',
  reserve:step===2?180:step===5?120:0,part:step===3,paidPart:step>=3,registered:step>=6,
  reward1:step>=4,reward3:step===16,finalPhoto:step>=15,keepsake:step===16};
}
export type Action=Stage|'start'|'pause'|'resume'|'optional'|'checkpoint';
export function sundayAction(c:Account,action:Action,value?:string|number){
 const s=c.sunday;
 if(!s){
  if(action==='start')c.sunday={step:0,paused:false};
  return;
 }
 if(s.step===16)return;
 if(action==='resume'){s.paused=false;return}
 if(s.paused)return;
 if(action==='pause'){s.paused=true;return}
 const stage=stages[s.step];
 if(action==='optional'&&stage==='invite'){s.souvenir=true;return}
 if(action==='checkpoint'&&(stage==='ride'||stage==='climb')&&typeof value==='number'&&Number.isSafeInteger(value)&&value>(s.metres??0)){
  s.metres=value;return;
 }
 if(action!==stage)return;
 if(stage==='paint'){
  if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))return;
  s.paint=value;
 }
 delete s.metres;
 s.step++;
 if(stage==='install')c.money+=150;
 if(stage==='thanks')c.money+=250;
}
