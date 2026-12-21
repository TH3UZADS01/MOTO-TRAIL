import {randomUUID} from 'node:crypto';
import {assistanceRequestExpiry,assistanceRequestLimit,jumpDuration,jumpCooldown,manualClutchModels} from '../src/assistance-rules.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const freshFor=1500;
const pushReadyFor=6000;
const still=state=>Math.abs(state.speed)<=.12&&!state.airborne&&(state.burnoutSpeed??0)<=.15;

export function roomAssistance(send,{authorize,register,persist=()=>{}}={}){
 const channels=new WeakMap(), queues=new WeakMap(), activity=new WeakMap(), cooldowns=new Map();
 const queue=room=>{let list=queues.get(room);if(!list){list=new Map();queues.set(room,list)}return list};
 const reply=(player,message)=>send(player.socket,{type:'assist',...message});
 const inRoom=(room,p)=>room.members.get(p.id)===p&&!!p.socket&&!p.offlineAt;
 function channel(room,p,now,limit=freshFor){
  const c=channels.get(p);
  if(!inRoom(room,p)||!c||now-c.at>limit||p.stored||p.passengerOf||p.state.fallen||p.state.schoolBike||
     [...room.members.values()].some(x=>x.passengerOf===p.id))return;
  return c;
 }
 const userKey=(p,c)=>c.user??p.id;
 function pairState(room,h,now,during=false){
  const limit=during&&h.kind==='jump'?6000:freshFor;
  const a=channel(room,h.from,now,limit),b=channel(room,h.to,now,limit);
  const source=h.from.state,target=h.to.state;
  if(!a||!b||h.vehicles[0]!==source.vehicleId||h.vehicles[1]!==target.vehicleId)return 'A assistência perdeu a conexão com uma das motos.';
  if(h.kind==='jump'){
   if(a.battery!=='low'||b.battery!=='donor'||!(target.rpm>0)||source.rpm>0)
    return 'A bateria ou o motor deixaram de atender aos requisitos da chupeta.';
   if(a.account&&!a.user||b.account&&!b.user||a.user&&a.user===b.user)return 'Chupeta indisponível para estas contas.';
   if(!still(source)||!still(target)||a.move||b.move||distance(source,target)>4||
     during&&(distance(source,h.anchors[0])>.22||distance(target,h.anchors[1])>.22))
    return 'As duas motos precisam ficar paradas a até 4 m.';
  }else{
   if(!source.walker||source.walker.blend<.9||a.pushing||!target.walker||target.walker.blend<.9||
      !manualClutchModels.has(target.vehicleId)||target.rpm>0)
    return 'Os dois precisam estar a pé, junto da moto compatível com tranco.';
   if(distance(source.walker,target)>(during?4:3))return 'O ajudante se afastou da moto.';
   if(distance(target.walker,target)>1.65)return 'O dono precisa ficar junto da própria moto.';
  }
 }
 function relay(h,phase,details={}){
  for(const [player,peer] of [[h.from,h.to],[h.to,h.from]])reply(player,{
   phase,id:h.id,kind:h.kind,peer:peer.id,name:peer.name,requester:player===h.from,...details,
  });
 }
 function finish(room,h,message){
  queue(room).delete(h.id);relay(h,'end',{message});
 }
 function init(player,hello){
  if(hello.assistVersion!==1){channels.delete(player);return}
  channels.set(player,{account:hello.assistAccount===true,at:-Infinity});
 }
 function frame(player,value,now){
  const c=channels.get(player);
  if(!c||!value||!['low','donor','ok'].includes(value.battery)||
     !['forward','move','pushing'].every(k=>typeof value[k]==='boolean'))return;
  Object.assign(c,{at:now,battery:value.battery,forward:value.forward,move:value.move,pushing:value.pushing});
 }
 function command(room,player,message,now){
  const c=channels.get(player);
  if(!c)return;
  if(message.action==='identity'){
   if(!c.account||!authorize||c.identifying||c.user||c.authAt>now-5000||typeof message.token!=='string'||message.token.length>3072)return;
   c.authAt=now;c.identifying=true;
   void Promise.resolve(authorize(message.token)).then(id=>{if(channels.get(player)===c&&inRoom(room,player))c.user=id})
    .catch(()=>{}).finally(()=>{c.identifying=false});
   return;
  }
  if(message.action==='ack'){
   if(player.batteryReceipt?.id===message.id){delete player.batteryReceipt;persist()}
   return;
  }
  const list=queue(room);
  if(message.action==='request'){
   const recent=(activity.get(player)??[]).filter(at=>at>now-60000);
   if(recent.length>=assistanceRequestLimit)return reply(player,{phase:'notice',message:'Limite de três pedidos por minuto.'});
   recent.push(now);activity.set(player,recent);
   const to=room.members.get(message.peer),kind=message.kind;
   if(!to||to===player||!['jump','push'].includes(kind))return;
   if([...list.values()].some(h=>[h.from,h.to].some(p=>p===player||p===to))||player.batteryReceipt||to.batteryReceipt)
    return reply(player,{phase:'notice',message:'Já existe uma assistência pendente.'});
   const h={id:randomUUID(),kind,from:player,to,vehicles:[player.state.vehicleId,to.state.vehicleId],expires:now+assistanceRequestExpiry};
   const error=pairState(room,h,now);
   if(error)return reply(player,{phase:'notice',message:error});
   if(kind==='jump'&&Math.max(player.jumpUntil??0,cooldowns.get(userKey(player,c))??0)>now)
    return reply(player,{phase:'notice',message:'Espere dois minutos entre chupetas.'});
   list.set(h.id,h);relay(h,'pending',{until:h.expires});
   return;
  }
  const h=list.get(message.id);
  if(!h||h.committing||![h.from,h.to].includes(player))return;
  if(message.action==='cancel'||message.action==='decline'&&player===h.to&&!h.start){
   finish(room,h,message.action==='decline'?'Pedido recusado.':'Assistência cancelada.');return;
  }
  if(message.action!=='accept'||player!==h.to||h.start)return;
  if(h.expires<=now)return finish(room,h,'O pedido expirou.');
  const error=pairState(room,h,now);
  if(error)return finish(room,h,error);
  h.start=now;h.lastPush=now;
  h.anchors=[{...h.from.state},{...h.to.state}];
  relay(h,'active',{until:h.kind==='jump'?now+jumpDuration:undefined,power:false});
 }
 function complete(room,h,now){
  const a=channels.get(h.from),b=channels.get(h.to);
  h.committing=true;
  const recipients=[h.from,h.to],moves=[
   {user:a.user,bike:h.vehicles[0],role:'receive'},
   {user:b.user,bike:h.vehicles[1],role:'donate'},
  ];
  const settle=()=>{
   h.from.jumpUntil=now+jumpCooldown;
   cooldowns.set(userKey(h.from,a),h.from.jumpUntil);
   for(const [index,player] of recipients.entries()){
    const {bike,role}=moves[index];player.batteryReceipt={id:h.id,bike,role,account:!!moves[index].user};
   }
   persist();
   finish(room,h,'Chupeta concluída. A moto já pode tentar partir.');
   for(const player of recipients)redeliver(player);
  };
  if(moves.some(move=>move.user)){
   if(!register)return finish(room,h,'A chupeta da conta está indisponível neste servidor.');
   void Promise.resolve(register(h.id,moves)).then(settle).catch(()=>finish(room,h,'A nuvem não confirmou a chupeta. Nenhuma carga foi aplicada.'));
  }else settle();
 }
 function tick(room,now){
  for(const [key,until] of cooldowns)if(until<=now)cooldowns.delete(key);
  for(const h of queue(room).values()){
   if(h.committing)continue;
   if(!inRoom(room,h.from)||!inRoom(room,h.to)){finish(room,h,'Um jogador saiu da assistência.');continue}
   if(h.start===undefined){if(h.expires<=now)finish(room,h,'O pedido expirou.');continue}
   if(h.kind==='push'&&h.to.state.rpm>0){finish(room,h,'Pegou no tranco!');continue}
   const error=pairState(room,h,now,true);
   if(error){finish(room,h,error);continue}
   if(h.kind==='jump'){
    // A slow render frame is different from a disconnected socket. Pause the
    // cable timer while waiting for a fresh report from each stationary bike.
    if(!channel(room,h.from,now)||!channel(room,h.to,now)){
     if(h.pausedAt===undefined){h.pausedAt=now;relay(h,'active',{until:h.start+jumpDuration,paused:true})}
     continue;
    }
    if(h.pausedAt!==undefined){
     h.start+=now-h.pausedAt;h.pausedAt=undefined;
     relay(h,'active',{until:h.start+jumpDuration});
    }
    if(now-h.start>=jumpDuration)complete(room,h,now);
    continue;
   }
   const source=channels.get(h.from),target=channels.get(h.to),direction=h.to.state.heading;
   const power=source.forward&&target.forward&&target.pushing&&
    Math.cos(h.from.state.walker.heading-direction)>.7&&Math.cos(h.to.state.walker.heading-direction)>.7;
   if(power){h.lastPush=now;h.startedPushing=true}
   else if(now-h.lastPush>=(h.startedPushing?2000:pushReadyFor)){
    finish(room,h,'O empurrão foi interrompido.');continue;
   }
   if(power!==h.power){h.power=power;relay(h,'active',{power})}
  }
 }
 function suspend(room,player){
  const c=channels.get(player);if(c)c.at=-Infinity;
  for(const h of queue(room).values())
   if(!h.committing&&(h.from===player||h.to===player))finish(room,h,'Um jogador saiu da assistência.');
 }
 function leave(room,player){suspend(room,player);channels.delete(player)}
 function redeliver(player){
  if(channels.has(player)&&player.batteryReceipt)reply(player,{phase:'receipt',...player.batteryReceipt});
 }
 return {init,command,frame,tick,leave,suspend,redeliver,supports:player=>channels.has(player)};
}
