import {equipment,editMaintenance,repairComponent,type Career,type Job} from './career';
import {impounded,dateOf,debit,ledger,today} from './finance';
import {capacities,CONSUMPTION_MULTIPLIER,fuelCents,kmPerLiter} from './fuel';
import {applyBattery} from './battery';
import {consumeOil,oilInterval} from './oil';
import {wearPlug} from './plug';
import {oilQuote} from './oil-services';
import {plugQuote} from './plug-services';
import {batteryQuote} from './battery-services';
import {vehicles,type VehicleId} from './vehicles';

export const candidates=[
 ['Bia',1,'Conheço cada atalho do bairro.'],
 ['Caio',2,'Já fiz muita entrega na serra.'],
 ['Luana',3,'Organizo a rota antes de sair.'],
 ['João',4,'Chuva e estrada de terra são minha rotina.'],
 ['Rosa',5,'Levo sua carga com dez anos de experiência.']
] as const;
export const costs=['Gasolina','Óleo','Junta','Vela','Bateria','Pneus','Freios','Motor','Suspensão'] as const;
export type Trip={id:string;due:number;realDue?:number;km:number;gross:number;event:'normal'|'gorjeta'|'pneu'|'chuva'};
export type Employee={who:number;bike:VehicleId;trip?:Trip};
type Expense={who:number;bike:VehicleId;day:number;item:typeof costs[number];amount:number};
type Account={month:string;expenses:Expense[];sales:number[];fees:number[];count:number[]};
export type Carrier={name:string;color:string;crew:Employee[];xp:number[];day:number;used:number[];auto:boolean;book:Account;closed?:Account;paid:boolean};
type State=Pick<Career,'owned'|'carrier'|'completedFreights'|'finance'|'sleepHours'>;
export const unlocked=(s:State)=>!!s.carrier||s.owned.length>=3&&(s.completedFreights??0)>=30;
export const lent=(s:Pick<State,'carrier'>,id:VehicleId)=>!!s.carrier?.crew.some(w=>w.bike===id);
export const level=(c:Carrier,i:number)=>Math.min(5,candidates[i][1]+Math.floor(c.xp[i]/8));
// The contract uses the candidate's starting level, including after rehiring.
export const commission=(who:number)=>30+candidates[who][1]*5;
export const total=(a:Account,who?:number)=>a.expenses.reduce((n,e)=>n+(who===undefined||e.who===who?e.amount:0),0);
export const outstanding=(c:Carrier)=>c.closed&&!c.paid?total(c.closed):0;
const zero=()=>candidates.map(()=>0);
const month=(s:State)=>dateOf(today(s)).toISOString().slice(0,7);
const book=(s:State):Account=>({month:month(s),expenses:[],sales:zero(),fees:zero(),count:zero()});
const validName=(name:string)=>typeof name==='string'&&/^[\p{L}\d .&'-]{1,24}$/u.test(name)&&!!name.trim();
const only=(v:object,fields:string[])=>typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k));
const integer=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<1e12;
const vector=(a:number[])=>Array.isArray(a)&&a.length===5&&a.every(integer);
function validBook(a:Account){
 return a&&only(a,['month','expenses','sales','fees','count'])&&typeof a.month==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(a.month)&&[a.count,a.sales,a.fees].every(vector)&&
  Array.isArray(a.expenses)&&a.expenses.length<=4000&&a.expenses.every(e=>e&&only(e,['who','bike','day','item','amount'])&&integer(e.day)&&integer(e.who)&&e.who<5&&
   vehicles.some(v=>v.id===e.bike)&&costs.includes(e.item)&&integer(e.amount)&&e.amount>0);
}
export function readCarrier(raw:unknown,s:State){
 const c=raw as Carrier;
 if(!c||!only(c,['name','color','crew','xp','used','day','auto','book','closed','paid'])||!validName(c.name)||typeof c.color!=='string'||!/^#[a-f\d]{6}$/i.test(c.color)||!s.finance||
  typeof c.auto!=='boolean'||typeof c.paid!=='boolean'||!integer(c.day)||!vector(c.used)||c.used.some(n=>n>3)||
  !vector(c.xp)||!validBook(c.book)||c.closed!==undefined&&!validBook(c.closed)||!Array.isArray(c.crew)||c.crew.length>2)return;
 for(const w of c.crew){
  if(!w||!only(w,['who','bike','trip'])||!integer(w.who)||w.who>=5||!s.owned.includes(w.bike)||c.crew.some(v=>v!==w&&(!v||v.bike===w.bike||v.who===w.who)))return;
  const t=w.trip;
  if(t!==undefined&&(!t||!only(t,['id','due','realDue','km','gross','event'])||typeof t.id!=='string'||!t.id||t.id.length>64||(!Number.isSafeInteger(t.due)||t.due<0||t.due>=1e15)||t.realDue!==undefined&&(!Number.isSafeInteger(t.realDue)||t.realDue<=0||t.realDue>=1e15)||!integer(t.gross)||!t.gross||t.gross>5000000||
    !Number.isFinite(t.km)||t.km<=0||t.km>200||!['normal','chuva','gorjeta','pneu'].includes(t.event)))return;
 }
 return c;
}
export function openCarrier(s:Career,name:string,color:string){
 if(!unlocked(s)||s.carrier||!validName(name)||!/^#[a-f\d]{6}$/i.test(color))throw Error('Confira o nome e a cor da empresa.');
 ledger(s);
 s.carrier={name:name.trim(),color,crew:[],xp:zero(),day:today(s),used:zero(),auto:false,book:book(s),paid:true};
}
export function available(s:Career,active:VehicleId){
 return s.owned.filter(id=>!impounded(s,id)&&id!==active&&id!==s.job?.vehicle&&!lent(s,id)&&!s.finance?.parking?.list.some(p=>p.id===id));
}
export function assign(s:Career,who:number,bike:VehicleId,active:VehicleId,previous?:VehicleId){
 const c=s.carrier!,w=c.crew.find(v=>v.who===who);
 if(!candidates[who]||w?.bike!==previous||w?.trip||!w&&c.crew.length>=2||!available(s,active).includes(bike))
  throw Error('Escolha uma moto guardada e um funcionário livre.');
 if(w)w.bike=bike;else c.crew.push({who,bike});
}
export function dismiss(s:Career,who:number){
 const c=s.carrier!,w=c.crew.find(v=>v.who===who);
 if(!w||w.trip)throw Error('Aguarde o fim da entrega.');
 c.crew=c.crew.filter(v=>v!==w);
}
export function quote(c:Carrier,who:number,j:Job,timing:1|2|3=3){
 const lv=level(c,who),percent=commission(who),km=j.referenceKm!;
 const gross=Math.round(j.pay*100),fee=Math.round(gross*percent/100);
 // 90 km/h over the road distance, plus 17/14/11/8/5% at levels 1–5.
 // Keep the previous minimum for cloud profiles still validated by migration 039.
 const seconds=timing===1?Math.ceil((90+km*180)*(1-.08*(lv-1))):
  Math.ceil(km*40*(120-3*lv)/100);
 return {lv,percent,km,gross,fee,net:gross-fee,seconds};
}
export function free(s:Career,w:Employee){
 const c=s.carrier!;
 return !outstanding(c)&&!w.trip&&(today(s)!==c.day||c.used[w.who]<3&&c.used.reduce((a,b)=>a+b,0)<6);
}
// A dispatch is identified by its departure tick, depot, destination and offer.
// Centimetre coordinates and the offer nonce fit the existing 64-character receipt ID.
function offerNonce(j:Job){return j.id.replaceAll('-','').slice(0,16)}
function dispatchId(j:Job,start:number){
 const coords=[j.from.x,j.from.z,j.to.x,j.to.z].map(v=>Math.round(v*100).toString(36));
 return ['r1',start.toString(36),...coords,offerNonce(j)].join(':');
}
export function tripRoute(t:Trip){
 const parts=t.id.split(':');
 if(parts.length!==7||parts[0]!=='r1'||!parts.slice(1,6).every(p=>/^-?[a-z0-9]+$/.test(p)))return;
 const start=parseInt(parts[1],36);
 const [x,z,tx,tz]=parts.slice(2,6).map(p=>parseInt(p,36)/100);
 if(!Number.isSafeInteger(start)||start<0||start>=t.due||[x,z,tx,tz].some(v=>Math.abs(v)>40000))return;
 return {start,from:{x,z},to:{x:tx,z:tz}};
}
export function delegate(s:Career,who:number,j:Job,roll=Math.random(),timing:1|2|3=3){
 const c=s.carrier!,w=c.crew.find(v=>v.who===who);
 const {km,lv,seconds,gross}=quote(c,who,j,timing);
 if(!w||!free(s,w)||!Number.isFinite(km)||km<=0||km>200||!Number.isSafeInteger(gross)||gross<=0||gross>5000000||
    j.profession||c.crew.some(v=>v.trip?.id===j.id||v.trip?.id.endsWith(':'+offerNonce(j)))||s.job?.id===j.id||s.job?.queued?.some(v=>v.id===j.id))
  throw Error('Frete ou funcionário indisponível.');
 if(c.day!==today(s)){c.day=today(s);c.used=zero()}
 if(c.used.reduce((a,b)=>a+b,0)>=6)throw Error('Agenda da empresa cheia hoje.');
 c.used[who]++;
 const bad=.15-.025*(lv-1);
 const event=roll<bad/2?'pneu':roll<bad?'chuva':roll>1-.04*lv?'gorjeta':'normal';
 const due=ledger(s).time+seconds*1000+(['pneu','chuva'].includes(event)?30000:0);
 const start=ledger(s).time;
 w.trip={id:dispatchId(j,start),due,km,gross,event};
 if(timing===3)w.trip.realDue=Date.now()+(due-start);
}
// Either clock can finish a trip. Riding advances both, so never add them.
export function remainingMs(t:Trip,gameTime:number,now=Date.now()){
 return Math.min(t.due-gameTime,(t.realDue??Infinity)-now);
}
export function resumeTrips(s:Career,savedAt:number){
 for(const {trip} of s.carrier?.crew??[]){
  if(trip&&trip.realDue===undefined)trip.realDue=savedAt+Math.max(0,trip.due-ledger(s).time);
 }
}
function service(s:Career,w:Employee,trip:Trip,lv:number){
 const {bike:id,who}=w,g=equipment(s,id),m=editMaintenance(s,id),km=trip.km*(1-.10*(lv-1));
 const charge=(item:Expense['item'],amount:number)=>{
  if(amount)s.carrier!.book.expenses.push({who,bike:id,day:today(s),item,amount});
 };
 let fuel=s.tanks?.[id]??capacities[id],use=km*CONSUMPTION_MULTIPLIER/kmPerLiter[id];
 while(fuel-use<capacities[id]*.15){
  const liters=capacities[id]-fuel;
  charge('Gasolina',fuelCents(liters));
  fuel=capacities[id];
  if(use<fuel*.85)break;
  use-=fuel*.85;fuel*=.15;
 }
 (s.tanks??={})[id]=Math.max(0,fuel-use);
 g.km=(g.km??0)+trip.km;
 wearPlug(id,m,km,0,0);
 consumeOil(id,m,km,0,g.motor);
 applyBattery(m,km*10,km);
 // Apply the workshop quotes against a temporary budget. The bill is paid only at month end.
 const workshop={...s,money:Number.MAX_SAFE_INTEGER};
 const apply=(item:Expense['item'],q:{price:number;apply:(state:Career)=>void})=>{
  q.apply(workshop);charge(item,Math.round(q.price*100));
 };
 if(m.leak)apply('Junta',oilQuote(s,id,{kind:'leak_repair'}));
 if(m.oilType!=='2t'&&m.oilKm>=oilInterval(id,m.oilType))apply('Óleo',oilQuote(s,id,{kind:'oil_change',type:m.oilType,workshop:true}));
 else if(m.oilLevel<35)apply('Óleo',oilQuote(s,id,{kind:'oil_topup',type:m.oilType,workshop:true}));
 if(m.plugWear>=70)apply('Vela',plugQuote(s,id,'plug_replace',true));
 if(m.batteryHealth<=40)apply('Bateria',batteryQuote(s,id,'battery_replace',true));
 for(const [part,label,rate] of [['pneus','Pneus',.22],['freios','Freios',.04],['motor','Motor',.12],['forkCondition','Suspensão',.086]] as const){
  g[part]=Math.max(1,(g[part]??100)-km*rate);
  if(g[part]<35||part==='pneus'&&trip.event==='pneu')charge(label,Math.round(repairComponent(workshop,id,part)*100));
 }
}
export function payBill(s:Career){
 const c=s.carrier!,amount=outstanding(c);
 if(!amount)throw Error('Sem fatura pendente.');
 debit(ledger(s),amount);c.paid=true;
}
export function needsSettlement(s:Career){
 const c=s.carrier;
 return c&&(month(s)!==c.book.month||c.auto&&outstanding(c)>0&&s.finance!.bank>=outstanding(c)||c.crew.some(w=>w.trip&&remainingMs(w.trip,s.finance!.time)<=0));
}
export function settle(s:Career){
 const c=s.carrier!;
 if(month(s)!==c.book.month){
  if(total(c.book)){
   if(outstanding(c))c.closed!.expenses.push(...c.book.expenses);
   else c.closed=c.book;
   c.paid=false;
  }
  c.book=book(s);
 }
 if(c.auto&&outstanding(c)&&ledger(s).bank>=outstanding(c))payBill(s);
 for(const w of c.crew){
  const t=w.trip,i=w.who;
  if(!t||remainingMs(t,ledger(s).time)>0)continue;
  const lv=level(c,i),fee=Math.round(t.gross*commission(i)/100),gross=t.gross+(t.event==='gorjeta'?Math.round(t.gross*.05):0);
  service(s,w,t,lv);
  c.book.sales[i]+=gross;c.book.fees[i]+=fee;c.book.count[i]++;c.xp[i]++;
  s.money+=(gross-fee)/100;
  delete w.trip;
 }
}
