import type {RoadNotice} from './road-events';
import {defaultTrafficDensity,isTrafficDensity,trafficDensities,type TrafficDensity} from './traffic-density.mjs';
import type {VehicleId} from './vehicles';
export const WORLD='vale-horizonte-v10';
export type WalkerPose={x:number;y:number;z:number;heading:number;blend:number;side:number;phase:number;stride:number;hold:number};
export type CrashPose={bike:{p:number[];q:number[]};rider:{p:number[];q:number[]}};
export interface RiderState {passengerOf?:string;crash?:CrashPose;pose?:import("./rider-posture").RiderPose;walker?:WalkerPose;frontCompression?:number;rearCompression?:number;frontWheelSpeed?:number;rearWheelSpeed?:number;airborne?:boolean;verticalVelocity?:number;landingImpact?:number;hornHeld?:boolean;cargo?:boolean;dirt?:number;fullFace?:boolean;vehicleId:VehicleId;color?:string;bodyLean?:number;wheelie?:number;fallen?:boolean;headlightOn?:boolean;highBeam?:boolean;braking?:boolean;drifting?:boolean;burnoutSpeed?:number;petUnlocked?:boolean;revMatchSequence?:number;gear?:number;rpm?:number;x:number;y:number;z:number;heading:number;speed:number;pitch:number;lean:number;steer:number;sequence:number}
export interface RemotePlayer {id:string;name:string;connected:boolean;state:RiderState}
export type TrafficImpact={id:number;playerId:string;carId:number;kind:'front'|'rear'|'side';fallen:boolean;intensity:number;x:number;z:number;nx:number;nz:number;vx:number;vz:number;speed:number};
interface Session {trafficEnabled:boolean;trafficDensity:TrafficDensity;code:string;id:string;token:string;name:string;vehicleId:VehicleId}
interface Events {carpool?:(driverId:string|undefined,walker?:WalkerPose)=>void;carpoolNotice?:(message:string)=>void;impact?:(event:TrafficImpact)=>void;traffic?:(packet:{at?:unknown;cars?:unknown})=>void;clearTraffic?:()=>void;roads?:(notices:RoadNotice[])=>void;horn:(id:string)=>void;status:(text:string)=>void;welcome:(state:RiderState,code:string,id:string)=>void;players:(players:RemotePlayer[])=>void;ended:()=>void}
export class RideNetwork {
 socket?:WebSocket;session?:Session;connecting=false;private wanted=false;private timer?:ReturnType<typeof setTimeout>;private attempt=0;private sequence=0;private lastSent=0;private lastBraking?:boolean;private generation=0;private name='';private vehicleId:VehicleId='pop';
 passengerOf?:string;
 hasPassenger=false;
 private clockOffset=0;
 private setCarpool(driverId?:string,walker?:WalkerPose){
  if(this.passengerOf===driverId)return;
  this.passengerOf=driverId;
  this.events.carpool?.(driverId,walker);
 }
 get clock(){return Date.now()+this.clockOffset}
 readonly url=import.meta.env.VITE_MULTIPLAYER_URL||(import.meta.env.DEV?'ws://127.0.0.1:8787/ws':'');
 constructor(private events:Events){}
 get active(){return !!this.session}
 get connected(){return this.socket?.readyState===WebSocket.OPEN&&!!this.session&&!this.connecting}
 private store(){try{if(this.session)sessionStorage.setItem('ride-room-v2',JSON.stringify(this.session));else sessionStorage.removeItem('ride-room-v2')}catch{}}
 restore(){try{const s=JSON.parse(sessionStorage.getItem('ride-room-v2')||'null');if(s?.token&&s?.code){this.session=s;this.name=s.name;this.vehicleId=s.vehicleId;this.wanted=true;this.open('resume',s.code)}}catch{}}
 connect(type:'create'|'join',name:string,vehicleId:VehicleId,code='',trafficEnabled=true,trafficDensity=defaultTrafficDensity){
  this.leave();if(!this.url){this.events.status('Online não configurado neste site. Consulte as instruções de publicação.');return}
  this.name=name.trim();this.vehicleId=vehicleId;this.wanted=true;this.attempt=0;this.open(type,code.trim().toUpperCase(),trafficEnabled,trafficDensity);
 }
 private open(type:'create'|'join'|'resume',code:string,trafficEnabled?:boolean,trafficDensity?:TrafficDensity){
  if(!this.wanted)return;this.connecting=true;const generation=++this.generation;this.events.status(type==='resume'?'Reconectando à sala…':'Conectando…');
  let ws:WebSocket;try{const url=new URL(this.url);if(!['ws:','wss:'].includes(url.protocol)||(location.protocol==='https:'&&url.protocol!=='wss:'))throw new Error();ws=new WebSocket(url)}catch{this.fail('Endereço do servidor inválido. HTTPS exige wss://.');return}this.socket=ws;
  const timeout=setTimeout(()=>ws.close(),60000);
  ws.onopen=()=>ws.send(JSON.stringify({type,trafficEnabled:type==='create'?trafficEnabled:undefined,trafficDensity:type==='create'?trafficDensity:undefined,world:WORLD,name:this.name,vehicleId:this.vehicleId,code,token:type==='resume'?this.session?.token:undefined}));
  let lastImpact=0;
  ws.onmessage=event=>{if(generation!==this.generation)return;let m;try{m=JSON.parse(event.data)}catch{return}
   if(m.type==='error'){this.events.status(m.message);if(m.fatal){this.wanted=false;this.session=undefined;this.store();this.events.clearTraffic?.();this.setCarpool();this.hasPassenger=false;this.events.players([]);this.events.ended();}return}
   if(m.type==='welcome'){
    clearTimeout(timeout);if(m.world!==WORLD){this.fail('Versão diferente do servidor. Recarregue o jogo.');return}
    const density=m.trafficDensity??'low';
    if(!isTrafficDensity(density)||typeof m.trafficEnabled!=='boolean'||(type==='create'&&(m.trafficEnabled!==trafficEnabled||(trafficEnabled&&density!==trafficDensity)))){
     this.fail('O servidor não confirmou a configuração de tráfego. Confira a versão do servidor.');return;
    }
    this.session={trafficEnabled:m.trafficEnabled,trafficDensity:density,code:m.code,id:m.id,token:m.token,name:this.name,vehicleId:this.vehicleId};this.connecting=false;this.attempt=0;this.sequence=0;this.lastBraking=undefined;this.store();this.events.welcome(m.state,m.code,m.id);this.events.status(`Sala ${m.code} · ${this.session.trafficEnabled?"Densidade "+trafficDensities[density].label.toLowerCase():"sem tráfego"}`);
   }
   if(m.type==='carpoolResult'&&typeof m.message==='string')this.events.carpoolNotice?.(m.message);
   if(m.type==='horn'&&typeof m.id==='string')this.events.horn(m.id);
   if(m.type==='traffic'&&this.session?.trafficEnabled){this.events.traffic?.(m);return}
   if((m.type==='trafficImpact'||m.type==='trafficCorrection') && this.session?.trafficEnabled && m.playerId===this.session.id && m.id>lastImpact){
    lastImpact=m.id;this.events.impact?.(m);return;
   }
   if(m.type==='snapshot'&&Array.isArray(m.players)&&m.world===WORLD){
    if(Number.isFinite(m.at))this.clockOffset=m.at-Date.now();
    const players:RemotePlayer[]=m.players;
    const local=players.find(p=>p.id===this.session?.id);
    this.hasPassenger=players.some(p=>p.state.passengerOf===local?.id&&!!local);
    this.events.roads?.(m.roadEvents??[]);
    this.events.players(players.filter(p=>p!==local));
    this.setCarpool(local?.state.passengerOf,local?.state.walker);
   }
  };
  ws.onerror=()=>{};
  ws.onclose=()=>{clearTimeout(timeout);if(generation!==this.generation)return;this.connecting=false;this.events.clearTraffic?.();this.setCarpool();this.hasPassenger=false;this.events.players([]);
   if(this.wanted&&this.session&&this.attempt<8){const delay=Math.min(1000*2**this.attempt++,12000);this.events.status(`Conexão perdida. Reconectando em ${Math.round(delay/1000)} s…`);this.timer=setTimeout(()=>this.open('resume',this.session!.code),delay)}
   else if(this.wanted)this.fail('Servidor indisponível ou sessão encerrada. Tente entrar novamente.');
  };
 }
 private fail(message:string){this.wanted=false;this.connecting=false;this.session=undefined;this.store();this.socket?.close();this.events.clearTraffic?.();this.setCarpool();this.hasPassenger=false;this.events.players([]);this.events.status(message);this.events.ended()}
 carpool(driverId?:string){
  if(this.connected)this.socket!.send(JSON.stringify({type:'carpool',action:driverId?'board':'leave',driverId}));
 }
 proposeRoad(e:RoadNotice){if(this.connected)this.socket!.send(JSON.stringify({type:'roadEvent',event:e}))}
 horn(active:boolean){if(this.connected)this.socket!.send(JSON.stringify({type:'horn',active}))}
 send(state:Omit<RiderState,'sequence'>,now:number,force=false){if(!this.connected||(!force&&now-this.lastSent<100)||this.socket!.bufferedAmount>16384)return;this.lastSent=now;const {braking,...rest}=state,update:{sequence:number;braking?:boolean}={sequence:this.sequence++};if(braking!==undefined&&braking!==this.lastBraking){update.braking=braking;this.lastBraking=braking}this.socket!.send(JSON.stringify({type:'state',at:this.session?.trafficEnabled?this.clock:undefined,state:{...rest,...update}}));}
 leave(){this.wanted=false;this.generation++;clearTimeout(this.timer);if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'leave'}));this.socket?.close();this.socket=undefined;this.session=undefined;this.connecting=false;this.lastBraking=undefined;this.store();this.events.clearTraffic?.();this.setCarpool();this.hasPassenger=false;this.events.players([]);this.events.ended()}
}
