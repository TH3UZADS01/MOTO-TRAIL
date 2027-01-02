import type {Camp,CampOp,CampResult} from './camp.mjs';
import {normalizeBed,type Fleet,type Request} from './parking.mjs';
import {reverseLimit,roomSpeedLimit,speedVersion} from './ride-limits.mjs';
import type {BikeStyle} from './bike-style';
import type {HandLevers} from './rider-hand';
import type {RoadNotice} from './road-events';
import {defaultTrafficDensity,isTrafficDensity,trafficDensities,type TrafficDensity} from './traffic-density.mjs';
import type {VehicleId} from './vehicles';
import {assistanceVersion,receiptId,type MechanicalSymptoms} from './assistance-rules.mjs';
import type {RaceEntry,RaceResult,RoomTimes} from './motocross';
import type {MotocrossTiming} from './motocross-results.mjs';
export const WORLD='vale-horizonte-v11';
export const multiplayerUrl=import.meta.env?.VITE_MULTIPLAYER_URL||(import.meta.env?.DEV?'ws://127.0.0.1:8787/ws':'');
export type WalkerPose={x:number;y:number;z:number;heading:number;blend:number;side:number;phase:number;stride:number;hold:number};
export type CrashPose={bike:{p:number[];q:number[]};rider:{p:number[];q:number[]}};
export interface RiderState extends BikeStyle,HandLevers {
 bed?:import("./parking.mjs").Bed;inBed?:boolean;
 canBorrow?:boolean;borrowed?:boolean;
 mechanical?:MechanicalSymptoms;
 stormHelmet?: boolean;
 gaze?: {yaw:number;pitch:number};
 registration?:string;homeKeys?:number;openHome?:number;stored?:boolean;clothingDirt?:number;passengerOf?:string;crash?:CrashPose;pose?:import("./rider-posture").RiderPose;walker?:WalkerPose;frontCompression?:number;rearCompression?:number;frontWheelSpeed?:number;rearWheelSpeed?:number;airborne?:boolean;verticalVelocity?:number;landingImpact?:number;hornHeld?:boolean;cargo?:boolean;dirt?:number;fullFace?:boolean;trailHelmet?:boolean;jetHelmet?:boolean;femaleRider?:boolean;skinTone?:number;outfit?:import('./outfits').Outfit;parts?:import("./outfits").Parts;riderColors?:import('./outfits').RiderColors;vehicleId:VehicleId;color?:string;bodyLean?:number;wheelie?:number;fallen?:boolean;headlightOn?:boolean;highBeam?:boolean;patrolId?:number;schoolBike?:boolean;braking?:boolean;drifting?:boolean;burnoutSpeed?:number;petUnlocked?:boolean;revMatchSequence?:number;gear?:number;rpm?:number;x:number;y:number;z:number;heading:number;speed:number;pitch:number;lean:number;steer:number;barAngle?:number;sequence:number}
export interface RemotePlayer {id:string;name:string;connected:boolean;state:RiderState;assistVersion?:number}
export type TrafficImpact={id:number;playerId:string;carId:number;kind:'front'|'rear'|'side';fallen:boolean;intensity:number;x:number;z:number;nx:number;nz:number;vx:number;vz:number;speed:number};
export interface RideCheckpoint {fuel:number;condition:Record<'motor'|'freios'|'pneus'|'forkCondition',number>;job:{id:string;pickup:boolean;kg:number}|null}
export interface Recovery {cause:'offline'|'timeout'|'interrupted';end?:'closed'|'expired'|'invalid';deadline:number;attemptFailed?:boolean;message?:string}
export type AssistanceKind='jump'|'push';
export type AssistanceFrame={battery:'low'|'donor'|'ok';forward:boolean;move:boolean;pushing:boolean};
export type AssistanceView={phase:'pending'|'active';id:string;kind:AssistanceKind;peer:string;name:string;requester:boolean;until?:number;power?:boolean;paused?:boolean};
export type AssistanceReceipt={id:string;bike:VehicleId;role:'receive'|'donate';account:boolean};

// Older rooms reject the entire frame for an unknown clothing slot or color.
// Adapt only the outgoing copy, keeping the player's saved selection intact.
function legacyAppearance(state:Omit<RiderState,'sequence'>){
 const {jetHelmet,parts,riderColors,...frame}=state;
 const {hair,...clothes}=parts??{};
 if(clothes.top==='moletom'||clothes.top==='redbull')clothes.top='original';
 if(clothes.pants==='baggy')clothes.pants='original';
 if(clothes.shoes==='airforce'||clothes.shoes==='jordan')clothes.shoes='casual';
 const {shoeTrim,...colors}=riderColors??{};
 return {...frame,parts:parts&&clothes,riderColors:riderColors&&colors};
}
interface Session {trafficEnabled:boolean;trafficDensity:TrafficDensity;code:string;instance:string;id:string;token:string;name:string;vehicleId:VehicleId;url:string;deadline?:number;serverDeadline?:number;reservationMs:number}
interface Events {bayBlocked?:(x:number,z:number)=>void;haul?:(r:{key:string;amount:number})=>boolean;recovery?:(value:Recovery|null)=>void;checkpoint?:()=>RideCheckpoint;sessionChanged?:(scope:string)=>void;roomPlayers?:(connectedCount:number|undefined)=>void;carpool?:(driverId:string|undefined,walker?:WalkerPose,delivered?:RiderState)=>void;carpoolNotice?:(message:string)=>void;impact?:(event:TrafficImpact)=>void;traffic?:(packet:{at?:unknown;cars?:unknown})=>void;clearTraffic?:()=>void;roads?:(notices:RoadNotice[])=>void;horn:(id:string)=>void;status:(text:string)=>void;welcome:(state:RiderState,code:string,id:string,checkpoint?:RideCheckpoint,resumed?:boolean)=>void;players:(players:RemotePlayer[])=>void;ended:()=>void}
export type BikeLoan =
 | {action:'start';key:string;owner:string;name:string;state:RiderState;fuel?:number}
 | {action:'lent';name:string}
 | {action:'end'|'returned';state?:RiderState;fuel?:number};
export class RideNetwork {
 loanChanged?:(event:BikeLoan)=>void;
 loanStatus?:()=>{loanReady?:boolean;loanDone?:boolean;loanFuel?:number};
 private loanKey?:string;
 borrow(owner:string){
  if(this.connected)this.socket!.send(JSON.stringify({type:'bikeLoan',action:'take',owner}));
 }
 returnLoan(){
  if(this.connected&&this.loanKey)this.socket!.send(JSON.stringify({type:'bikeLoan',action:'return'}));
 }
 private acknowledged=-1;
 private wireVersion=1;
 private retryIndex=0;
 private retryTimer?:ReturnType<typeof setTimeout>;
 motocrossVersion=0;
 motocrossTiming:MotocrossTiming=1;
 cloudMotocross=false;
 motocross?:RoomTimes;
 private replyToRaceEntry?: (accepted:boolean)=>void;
 assistance?:AssistanceView;
 private carrierEnabled=false;
 private sentCouriers='[]';
 couriers(list:import('./couriers.mjs').Delivery[]){
  if(!this.connected||!this.carrierEnabled||!this.session?.trafficEnabled)return;
  const key=JSON.stringify(list);
  if(key===this.sentCouriers)return;
  this.sentCouriers=key;
  this.socket!.send(JSON.stringify({type:'couriers',list}));
 }
 supportsAssistance=false;
 cloudAssistance=false;
 assistAccount=false;
 assistToken?:()=>Promise<string|undefined>;
 assistNotice?:(text:string)=>void;
 assistReceipt?:(receipt:AssistanceReceipt)=>boolean;
 socket?:WebSocket;session?:Session;connecting=false;recovery?:Recovery;private wanted=false;private timer?:ReturnType<typeof setTimeout>;private expiry?:ReturnType<typeof setTimeout>;private sequence=0;private lastSent=0;private lastBraking?:boolean;private generation=0;private name='';private vehicleId:VehicleId='pop';
 parking:Fleet[]=[];
 private pendingParking?:{id:string;finish:(error?:string)=>void};
 impound(ids:VehicleId[]){
  if(ids.length&&this.connected)this.socket!.send(JSON.stringify({type:'impound',ids}));
 }
 async garage(request:Request){
  if(!this.connected||this.pendingParking)throw Error('Aguarde a sincronização da garagem.');
  return new Promise<void>((resolve,reject)=>{
   const id=crypto.randomUUID();
   if(request.action==='transport')sessionStorage.setItem('garage-quote',JSON.stringify({key:id,amount:request.fee}));
   const timer=setTimeout(()=>this.pendingParking?.finish('Confira a garagem após reconectar.'),8000);
   this.pendingParking={id,finish:error=>{
    clearTimeout(timer);this.pendingParking=undefined;
    if(error)reject(Error(error));else resolve();
   }};
   const style=request.style&&this.roomStyle({...request.style});
   this.socket!.send(JSON.stringify({...request,style,type:'parking',request:id}));
  });
 }
 private lastMessage=0;
 private endsAt=0;
 get remaining(){return Math.max(0,this.endsAt-performance.now())}
 passengerOf?:string;
 hasPassenger=false;
 camps:Camp[]=[];
 campEnabled=false;
 private campSeq=0;
 campResult?:(result:CampResult&{error?:string})=>void;
 private campKey(){return 'camp:'+this.session!.instance+':'+this.session!.id}
 camp(op:CampOp){
  if(!this.connected||!this.campEnabled)throw Error('Acampamento indisponível neste servidor.');
  if(sessionStorage.getItem(this.campKey()))throw Error('Aguarde a grelha sincronizar.');
  const seq=this.campSeq+1;
  sessionStorage.setItem(this.campKey(),String(seq));
  this.socket!.send(JSON.stringify({type:'camp',seq,op}));
 }
 private receiveCamp(m:{seq:number;error?:string}&CampResult){
  if(!this.session||sessionStorage.getItem(this.campKey())!==String(m.seq))return;
  this.campSeq=m.seq;
  this.campResult?.(m);
  sessionStorage.removeItem(this.campKey());
 }
 private clockOffset=0;
 inBed=false;
 private setCarpool(driverId?:string,walker?:WalkerPose,state?:RiderState){
  if(this.passengerOf===driverId)return;
  this.passengerOf=driverId;
  const delivered=this.inBed&&!driverId?state:undefined;
  this.inBed=!!state?.inBed;
  this.events.carpool?.(driverId,walker,delivered);
 }
 get clock(){return Date.now()+this.clockOffset}
 constructor(private events:Events,readonly url=multiplayerUrl){
  window.addEventListener('offline',()=>{if(this.session&&!this.recovery)this.interrupt('offline')});
  window.addEventListener('online',()=>{if(this.recovery&&!this.recovery.end&&!this.connecting)this.retry()});
 }
 get active(){return !!this.session}
 get retryScheduled(){return this.retryTimer!==undefined}
 get connected(){return this.socket?.readyState===WebSocket.OPEN&&!!this.session&&!this.connecting&&!this.recovery}
 private store(){try{if(this.session)sessionStorage.setItem('ride-room-v2',JSON.stringify(this.session));else sessionStorage.removeItem('ride-room-v2')}catch{}}
 restore(){try{const s=JSON.parse(sessionStorage.getItem('ride-room-v2')||'null');if(s?.token&&s?.code&&s.instance&&s.url===this.url){const pending=!!s.deadline;this.session=s;this.name=s.name;this.vehicleId=s.vehicleId;this.wanted=true;this.interrupt('interrupted');if(!pending)this.retry()}}catch{}}
 connect(type:'create'|'join',name:string,vehicleId:VehicleId,code='',trafficEnabled=true,trafficDensity=defaultTrafficDensity){
  this.leave();if(!this.url){this.events.status('Online não configurado neste site. Consulte as instruções de publicação.');return}
  this.name=name.trim();this.vehicleId=vehicleId;this.wanted=true;this.open(type,code.trim().toUpperCase(),trafficEnabled,trafficDensity);
 }
 private detach(){
  this.camps=[];this.campEnabled=false;
  this.loanKey=undefined;
  this.loanChanged?.({action:'end'});
  clearTimeout(this.retryTimer);this.retryTimer=undefined;
  this.assistance=undefined;this.supportsAssistance=this.cloudAssistance=false;
  this.pendingParking?.finish('Conexão interrompida.');this.parking=[];
  ++this.generation;clearTimeout(this.timer);this.connecting=false;
  const ws=this.socket;this.socket=undefined;ws?.close();
 }
 private interrupt(cause:Recovery['cause'],message?:string,automatic=true){
  if(!this.session)return;
  this.detach();
  if(!this.recovery){
   const duration=this.session.reservationMs;
   const deadline=this.session.deadline??Date.now()+duration;
   this.session.deadline=deadline;this.store();
   this.recovery={cause,deadline};
   this.endsAt=performance.now()+Math.max(0,Math.min(duration,deadline-Date.now()));
   this.expiry=setTimeout(()=>this.finishRecovery('expired'),this.remaining);
   this.events.clearTraffic?.();this.events.roomPlayers?.(undefined);this.events.players([]);
  }
  else this.recovery.attemptFailed=true;
  this.recovery.message=message;
  if(automatic&&navigator.onLine!==false&&this.wanted){
   // A half-open socket may occupy the seat longer than the initial backoff.
   const delay=[600,2000,5000,10000][this.retryIndex]??15000;
   if(delay<this.remaining){
    this.retryIndex++;
    this.retryTimer=setTimeout(()=>{this.retryTimer=undefined;if(navigator.onLine!==false&&this.remaining>0)this.retry()},delay);
   }
  }
  this.events.recovery?.(this.recovery);
 }
 private finishRecovery(end:NonNullable<Recovery['end']>){
  if(!this.session||this.recovery?.end)return;
  if(!this.recovery)this.interrupt('interrupted');
  this.detach();clearTimeout(this.expiry);
  this.recovery!.end=end;this.wanted=false;
  this.session.token='';this.store();this.events.sessionChanged?.('unavailable');
  this.events.recovery?.(this.recovery!);
 }
 retry(){
  if(!this.session||!this.recovery||this.recovery.end||this.connecting)return;
  clearTimeout(this.retryTimer);this.retryTimer=undefined;
  if(this.remaining<=0){this.finishRecovery('expired');return}
  this.open('resume',this.session.code);
 }
 private watch(due?:number){
  clearTimeout(this.timer);
  const now=performance.now();
  const remaining=15000-(now-this.lastMessage);
  // After a suspended tab or long frame the timer can run before queued
  // WebSocket events. Give them one short turn before tearing down the room.
  if(remaining<=0&&due!==undefined&&now-due>500){
   this.timer=setTimeout(()=>this.watch(),750);
   return;
  }
  if(remaining<=0)this.interrupt('timeout');
  else this.timer=setTimeout(()=>this.watch(now+remaining),remaining);
 }
 private open(type:'create'|'join'|'resume',code:string,trafficEnabled?:boolean,trafficDensity?:TrafficDensity){
  if(!this.wanted)return;this.connecting=true;const generation=++this.generation;this.events.status(type==='resume'?'Reconectando à sala…':'Conectando…');
  if(this.recovery){this.recovery.attemptFailed=false;this.events.recovery?.(this.recovery)}
  let ws:WebSocket;try{const url=new URL(this.url);if(!['ws:','wss:'].includes(url.protocol)||(location.protocol==='https:'&&url.protocol!=='wss:'))throw new Error();ws=new WebSocket(url)}catch{this.fail('Endereço do servidor inválido. HTTPS exige wss://.');return}this.socket=ws;
  this.timer=setTimeout(()=>{if(type==='resume')this.interrupt('timeout');else this.fail('O servidor não respondeu a tempo.')},type==='resume'?10000:60000);
  ws.onopen=()=>{if(generation===this.generation)ws.send(JSON.stringify({type,expeditionJacket:true,assistVersion:assistanceVersion,assistAccount:this.assistAccount,trafficEnabled:type==='create'?trafficEnabled:undefined,trafficDensity:type==='create'?trafficDensity:undefined,world:WORLD,name:this.name,vehicleId:this.vehicleId,code,token:type==='resume'?this.session?.token:undefined,instance:this.session?.instance,id:this.session?.id}))};
  let lastImpact=0;
  let welcomeAfterConfirm:Record<string,any>|undefined;
  ws.onmessage=event=>{if(generation!==this.generation)return;let m;try{m=JSON.parse(event.data)}catch{return}
   this.lastMessage=performance.now();
   if(m.type==='reservation' && type==='resume' && this.connecting && this.session && this.recovery){
    if(m.instance!==this.session.instance||m.id!==this.session.id||typeof m.token!=='string'||
       !/^[a-f0-9]{64}$/.test(m.token)||!Number.isFinite(m.expiresAt)||!Number.isFinite(m.at))return;
    const reported=Math.min(this.session.reservationMs,Math.max(0,m.expiresAt-m.at));
    const remaining=this.session.serverDeadline===undefined?reported:Math.min(this.remaining,reported);
    this.session.serverDeadline=m.expiresAt;
    this.endsAt=performance.now()+remaining;
    this.recovery.deadline=this.session.deadline=Date.now()+remaining;
    this.session.token=m.token;this.store();
    clearTimeout(this.expiry);this.expiry=setTimeout(()=>this.finishRecovery('expired'),remaining);
    ws.send(JSON.stringify({type:'resumeConfirm'}));return;
   }
   if(m.type==='error'){
    if(m.fatal&&this.session){
     if(['expired','closed','invalid'].includes(m.reason))this.finishRecovery(m.reason);
     else this.interrupt('interrupted',m.message,m.reason==='busy'||m.reason==='rate');
    }else if(m.fatal)this.fail(m.message);else this.events.status(m.message);
    return;
   }
   if(type==='resume' && m.type==='welcome'){
    if(!this.connecting||welcomeAfterConfirm)return;
    if(this.session?.instance!==m.instance||this.session?.id!==m.id||this.session?.code!==m.code){
     this.finishRecovery('closed');return;
    }
    welcomeAfterConfirm=m;ws.send(JSON.stringify({type:'resumeReady'}));return;
   }
   if(m.type==='resumed' && welcomeAfterConfirm){m={...welcomeAfterConfirm,parking:m.parking,state:m.state??welcomeAfterConfirm.state,haul:m.haul};welcomeAfterConfirm=undefined}
   if(this.connecting&&m.type!=='welcome')return;
   if(Array.isArray(m.parking)){
    this.parking=m.parking;
    for(const p of this.parking)p.bed=normalizeBed(p.bed);
   }
   if(m.haul){
    const approved=JSON.parse(sessionStorage.getItem('garage-quote')||'null');
    if(approved?.key===m.haul.key&&approved.amount===m.haul.amount&&this.events.haul?.(approved))
     ws.send(JSON.stringify({type:'parkingAck',key:approved.key}));
    else m.error='Não foi possível confirmar o frete. Reconecte para conferir a garagem.';
   }
   if(m.type==='bayBlocked'){
    if(Number.isFinite(m.x)&&Number.isFinite(m.z))this.events.bayBlocked?.(m.x,m.z);
    return;
   }
   if(m.type==='campResult'&&this.campEnabled){this.receiveCamp(m);return}
   if(m.type==='parkingResult'){
    if(this.pendingParking&&m.request===this.pendingParking.id)this.pendingParking.finish(m.error);
    return;
   }
   if(m.type==='welcome'){
    if(!this.connecting)return;
    clearTimeout(this.timer);if(m.world!==WORLD||!m.instance||m.reservationMs!==300000){this.fail('Versão diferente do servidor. Recarregue o jogo.');return}
    if(type==='resume'&&(this.session?.instance!==m.instance||this.session?.id!==m.id||this.session?.code!==m.code)){this.finishRecovery('closed');return}
    this.modernAppearance=m.appearanceVersion>=2;
    this.wireVersion=m.speedVersion===speedVersion?speedVersion:m.speedVersion===2?2:1;
    this.acknowledged=-1;this.retryIndex=0;this.lastSent=-Infinity;
    this.customMirrors=m.customMirrors===true;
    this.expeditionJacket=m.expeditionJacket===true;
    this.motocrossVersion=m.motocrossVersion===1?1:0;
    this.motocrossTiming=m.motocrossTiming===2?2:1;
    this.cloudMotocross=m.cloudMotocross===true;
    this.carrierEnabled=m.carrierVersion===2;
    this.sentCouriers='';
    this.supportsAssistance=m.assistanceVersion===assistanceVersion;
    this.cloudAssistance=this.supportsAssistance&&m.cloudAssistance===true;
    const density=m.trafficDensity??'low';
    if(!isTrafficDensity(density)||typeof m.trafficEnabled!=='boolean'||(type==='create'&&(m.trafficEnabled!==trafficEnabled||(trafficEnabled&&density!==trafficDensity)))){
     this.fail('O servidor não confirmou a configuração de tráfego. Confira a versão do servidor.');return;
    }
    this.session={trafficEnabled:m.trafficEnabled,trafficDensity:density,code:m.code,instance:m.instance,id:m.id,token:m.token,name:this.name,vehicleId:m.state.vehicleId??this.vehicleId,url:this.url,reservationMs:m.reservationMs};this.connecting=false;this.sequence=0;this.lastBraking=undefined;this.store();
    this.campEnabled=m.campVersion===1;
    this.campSeq=m.campReceipt?.seq??0;
    if(this.campEnabled&&type==='resume'){
     if(m.campReceipt)this.receiveCamp(m.campReceipt);
     sessionStorage.removeItem(this.campKey());
    }
    this.events.roomPlayers?.(undefined);
    clearTimeout(this.expiry);this.recovery=undefined;this.events.recovery?.(null);this.watch();
    this.events.sessionChanged?.(JSON.stringify([ws.url,m.instance,m.id]));
    this.events.welcome(m.state,m.code,m.id,m.checkpoint,type==='resume');this.events.status(`Sala ${m.code} · ${this.session.trafficEnabled?"Densidade "+trafficDensities[density].label.toLowerCase():"sem tráfego"}`);
    if(this.cloudAssistance&&this.assistAccount)void this.assistToken?.().then(token=>{
     if(token&&this.socket===ws&&this.connected)this.assistSend({action:'identity',token});
    }).catch(()=>{});
   }
   if(m.type==='assist'&&this.supportsAssistance){this.readAssistance(m);return}
   if(m.type==='bikeLoan'){
    const ended=m.action==='returned'||m.action==='end';
    if(ended){this.loanKey=undefined;ws.send(JSON.stringify({type:'bikeLoan',action:'ack'}))}
    if(m.action==='start')this.loanKey=m.key;
    this.loanChanged?.(m);
    return;
   }
   if(m.type==='carpoolResult'&&typeof m.message==='string')this.events.carpoolNotice?.(m.message);
   if(m.type==='horn'&&typeof m.id==='string')this.events.horn(m.id);
   if(m.type==='traffic'&&this.session?.trafficEnabled){this.events.traffic?.(m);return}
   if((m.type==='trafficImpact'||m.type==='trafficCorrection') && this.session?.trafficEnabled && m.playerId===this.session.id && m.id>lastImpact){
    lastImpact=m.id;this.events.impact?.(m);return;
   }
   if(m.type==='motocrossEntered'){
    this.replyToRaceEntry?.(m.accepted===true);
    return;
   }
   if(m.type==='snapshot'&&Array.isArray(m.players)&&m.world===WORLD){
    if(this.campEnabled&&Array.isArray(m.camps))this.camps=m.camps;
    if(this.motocrossVersion===1)this.motocross=m.motocross;
    if(Number.isFinite(m.at))this.clockOffset=m.at-Date.now();
    const players:RemotePlayer[]=m.players;
    for(const p of players)p.state.bed=normalizeBed(p.state.bed);
    const local=players.find(p=>p.id===this.session?.id);
    const ack=local?.state.sequence;
    if(ack!==undefined&&Number.isSafeInteger(ack)&&ack>this.acknowledged&&ack<this.sequence)this.acknowledged=ack;
    this.events.roomPlayers?.(local?.connected===true?players.filter(p=>p.connected===true).length:undefined);
    this.hasPassenger=players.some(p=>p.state.passengerOf===local?.id&&!!local);
    this.events.roads?.(m.roadEvents??[]);
    this.events.players(players.filter(p=>p!==local));
    this.setCarpool(local?.state.passengerOf,local?.state.walker,local?.state);
   }
  };
  ws.onerror=()=>{};
  ws.onclose=event=>{if(generation!==this.generation)return;
   if(this.session&&event?.code)console.warn('[Moto Trail] WebSocket encerrado',event.code,'silêncio (ms)',Math.round(performance.now()-this.lastMessage));
   if(this.session)this.interrupt(navigator.onLine===false?'offline':'interrupted');
   else if(this.wanted)this.fail('Servidor indisponível. Tente entrar novamente.');
  };
 }
 private fail(message:string){
  if(this.session){this.interrupt('interrupted');this.events.status(message);return}
  this.leave();this.events.status(message);
 }
 carpool(driverId?:string,carry=false){
  if(this.connected)this.socket!.send(JSON.stringify({type:'carpool',action:driverId?'board':'leave',driverId,carry}));
 }
 private assistSend(fields:Record<string,unknown>){
  if(this.connected&&this.supportsAssistance)this.socket!.send(JSON.stringify({type:'assist',...fields}));
 }
 requestAssistance(peer:string,kind:AssistanceKind){this.assistSend({action:'request',peer,kind})}
 answerAssistance(action:'accept'|'decline'|'cancel'){
  if(this.assistance)this.assistSend({action,id:this.assistance.id});
 }
 private readAssistance(m:{phase?:unknown;id?:unknown;kind?:unknown;peer?:unknown;name?:unknown;message?:unknown;requester?:unknown;until?:unknown;power?:unknown;paused?:unknown;bike?:unknown;role?:unknown;account?:unknown}){
  if(m.phase==='notice'||m.phase==='end'){
   if(m.phase==='end'&&this.assistance?.id===m.id)this.assistance=undefined;
   if(typeof m.message==='string')this.assistNotice?.(m.message);
   return;
  }
  if(!receiptId(m.id))return;
  if(m.phase==='receipt'){
   if(typeof m.bike==='string'&&(m.role==='receive'||m.role==='donate')&&m.account===this.assistAccount&&
      this.assistReceipt?.({id:m.id,bike:m.bike as VehicleId,role:m.role,account:this.assistAccount}))
    this.assistSend({action:'ack',id:m.id});
   return;
  }
  if((m.phase==='pending'||m.phase==='active')&&(m.kind==='jump'||m.kind==='push')&&
     typeof m.peer==='string'&&typeof m.name==='string'&&typeof m.requester==='boolean')
   this.assistance={phase:m.phase,id:m.id,kind:m.kind,peer:m.peer,name:m.name,requester:m.requester,
    until:typeof m.until==='number'&&Number.isFinite(m.until)?m.until:undefined,power:m.power===true,paused:m.paused===true};
 }
 proposeRoad(e:RoadNotice){if(this.connected)this.socket!.send(JSON.stringify({type:'roadEvent',event:e}))}
 syncCheckpoint(){if(this.connected)this.socket!.send(JSON.stringify({type:'rideCheckpoint',checkpoint:this.events.checkpoint?.()}))}
 async enterMotocross(key:string){
  if(!this.connected||!this.motocrossVersion||this.replyToRaceEntry)return Promise.resolve(false);
  if(this.assistAccount&&!this.cloudMotocross)return false;
  const token=this.assistAccount?await this.assistToken?.():undefined;
  if(this.assistAccount&&!token||!this.connected||this.replyToRaceEntry)return false;
  return new Promise<boolean>(resolve=>{
   const timer=setTimeout(()=>this.replyToRaceEntry?.(false),4500);
   this.replyToRaceEntry=accepted=>{
    clearTimeout(timer);
    this.replyToRaceEntry=undefined;
    resolve(accepted);
   };
   this.socket!.send(JSON.stringify({type:'motocrossEnter',key,account:this.assistAccount,token}));
  });
 }
 sendMotocrossLap(ms:number){
  if(this.connected&&this.motocrossVersion)this.socket!.send(JSON.stringify({type:'motocrossLap',ms}));
 }
 async motocrossResult(entry:RaceEntry){
  if(!this.url||!entry.room||!entry.key||!navigator.onLine)return;
  return new Promise<(RaceResult&{ms?:number})|undefined>(resolve=>{
   let socket:WebSocket;
   try{socket=new WebSocket(this.url)}catch{resolve(undefined);return}
   const timer=setTimeout(finish,5000);
   function finish(value?:RaceResult&{ms?:number}){
    clearTimeout(timer);
    resolve(value);
    if(socket.readyState<WebSocket.CLOSING)socket.close();
   }
   socket.onopen=()=>socket.send(JSON.stringify({type:'motocrossResult',room:entry.room,key:entry.key,day:entry.day}));
   socket.onmessage=event=>{
    try{const message=JSON.parse(event.data);if(message.type==='motocrossResult')finish(message.result)}
    catch{finish()}
   };
   socket.onclose=()=>finish();
   socket.onerror=()=>finish();
  });
 }
 horn(active:boolean){if(this.connected)this.socket!.send(JSON.stringify({type:'horn',active}))}
 private modernAppearance=false;
 private customMirrors=false;
 // Older servers close the socket for any mirror option except the BMW pair.
 // Only adapt outgoing copies, including the style sent with garage requests.
 private roomStyle<S extends BikeStyle>(copy:S){
  if(!this.customMirrors&&copy.mirrors!=='r1200gs')delete copy.mirrors;
  return copy;
 }
 private expeditionJacket=false;
 canSendState(now:number,force=false){
  // bufferedAmount can be zero while a proxy queues upstream frames. The
  // echoed sequence lets us drop obsolete poses until the server catches up.
  const outstanding=this.sequence-this.acknowledged-1;
  const interval=outstanding>=8?2000:100;
  return this.connected && (force||now-this.lastSent>=interval) && (this.socket!.bufferedAmount??0)<=16384;
 }
 send(state:Omit<RiderState,'sequence'>,now:number,force=false,assistance?:AssistanceFrame){
  if(!this.canSendState(now,force))return;
  this.lastSent=now;
  const appearance=this.modernAppearance?state:legacyAppearance(state);
  const {braking,mechanical,...rest}=appearance;
  if(this.wireVersion<3&&rest.gear===-1)rest.gear=0;
  rest.speed=Math.max(-reverseLimit(rest.vehicleId,this.wireVersion),Math.min(roomSpeedLimit(rest.vehicleId,this.wireVersion),rest.speed));
  if(rest.burnoutSpeed!==undefined)rest.burnoutSpeed=Math.min(rest.burnoutSpeed,50);
  // Trail suspension and slow counterweight can exceed the room's visual
  // limits. Clamp only the transmitted copy, never the local simulation.
  if(rest.frontCompression!==undefined)rest.frontCompression=Math.max(-.16,Math.min(.16,rest.frontCompression));
  if(rest.rearCompression!==undefined)rest.rearCompression=Math.max(-.16,Math.min(.16,rest.rearCompression));
  if(rest.pose&&Math.abs(rest.pose.sideLean)>.55)
   rest.pose={...rest.pose,sideLean:Math.sign(rest.pose.sideLean)*.55};
  if(!this.expeditionJacket&&rest.parts?.top==='couro')rest.parts={...rest.parts,top:'original'};
  const update:{sequence:number;braking?:boolean}={sequence:this.sequence++};
  if(braking!==undefined&&braking!==this.lastBraking){update.braking=braking;this.lastBraking=braking}
  this.socket!.send(JSON.stringify({type:'state',loanKey:this.loanKey,...this.loanStatus?.(),at:this.session?.trafficEnabled?this.clock:undefined,checkpoint:this.events.checkpoint?.(),
   assistance:this.supportsAssistance?assistance:undefined,state:{...this.roomStyle(rest),...update,mechanical:this.supportsAssistance?mechanical:undefined}}));
 }
 leave(){
  this.replyToRaceEntry?.(false);
  this.motocross=undefined;
  this.motocrossVersion=0;
  this.motocrossTiming=1;
  this.cloudMotocross=false;
  const reservation=this.session;
  if(this.connected)this.socket!.send(JSON.stringify({type:'leave'}));
  else if(reservation?.token&&navigator.onLine!==false){
   // Best effort if the old transport is gone. Offline reservations also expire server-side.
   try{
    const ws=new WebSocket(this.url),timer=setTimeout(()=>ws.close(),5000);
    ws.onopen=()=>ws.send(JSON.stringify({type:'abandon',world:WORLD,name:this.name,vehicleId:this.vehicleId,
      code:reservation.code,instance:reservation.instance,id:reservation.id,token:reservation.token}));
    ws.onclose=()=>clearTimeout(timer);ws.onerror=()=>{};
   }catch{}
  }
  this.wanted=false;this.retryIndex=0;this.detach();clearTimeout(this.expiry);this.recovery=undefined;
  this.session=undefined;this.lastBraking=undefined;this.store();this.events.sessionChanged?.('solo');
  this.events.recovery?.(null);this.events.clearTraffic?.();this.setCarpool();this.hasPassenger=false;
  this.events.roomPlayers?.(undefined);this.events.players([]);this.events.ended();
 }
}
