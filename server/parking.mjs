import {move,inBay,lots} from '../src/parking.mjs';

function style(s={}){
 const result={cargo:s?.cargo===true,dirt:Number.isFinite(s?.dirt)?Math.min(1,Math.max(0,s.dirt)):0};
 for(const key of ['color','rimColor','boxColor'])if(typeof s?.[key]==='string'&&/^#[0-9a-f]{6}$/i.test(s[key]))result[key]=s[key];
 if(['fosco','brilho','metalico'].includes(s?.finish))result.finish=s.finish;
 return result;
}
export function fleet(p){
 const s=p.state;
 return {owner:p.id,name:p.name,list:p.parked??[],active:p.stored?null:
  {id:s.vehicleId,x:s.x,z:s.z,heading:s.heading,style:style(s)}};
}
export const fleets=room=>[...room.members.values()].filter(p=>p.socket&&!p.offlineAt).map(fleet);
// Live rider packets cannot occupy a reserved slot, even between two snapshots.
export function blockedBay(room,p,state){
 if(p.stored)return false;
 for(const row of lots)for(const b of row){
  if(!inBay(state,b))continue;
  for(const q of room.members.values()){
   if(!q.socket||q.offlineAt)continue;
   if(q.parked?.some(v=>inBay(v,b))||q!==p&&!q.stored&&inBay(q.state,b))return true;
  }
 }
 return false;
}
export function restoreParking(room,p){
 const others=fleets(room).filter(f=>f.owner!==p.id);
 const taken=v=>lots.some(row=>row.some(b=>inBay(v,b)&&others.some(f=>f.list.some(a=>inBay(a,b))||f.active&&inBay(f.active,b))));
 p.parked=(p.parked??[]).filter(v=>!taken(v));
 if(p.haul&&!p.parked.some(v=>v.id===p.haul.id))delete p.haul;
 if(taken(p.state)){
  p.stored=true;
  p.state.walker??={x:p.state.x,y:p.state.y,z:p.state.z-1.5,heading:0,blend:1,side:1,phase:0,stride:0,hold:0};
  p.returnState=p.state;
 }
}
export function parkingCommand(room,p,msg,validVehicle,save){
 if(!validVehicle(msg.id)||p.passengerOf||!p.state.walker||p.state.fallen||Math.abs(p.state.speed)>.5||
  [...room.members.values()].some(q=>q.passengerOf===p.id))throw Error('Pare e desça da moto.');
 if(msg.action==='transport'&&(typeof msg.request!=='string'||msg.request.length!==36))throw Error('Confirmação inválida.');
 if(p.haul)throw Error('Aguardando confirmação do transporte.');
 const result=move(fleets(room),p.id,p.state.walker,{...msg,style:style(msg.style)});
 const before={parked:p.parked,stored:p.stored,state:p.state,returnState:p.returnState,haul:p.haul};
 p.parked=result.list;
 p.stored=!result.active;
 if(msg.action==='take'){
  const {id,x,z,heading,style:look}=result.active;
  p.state={...p.state,...look,x,z,heading,vehicleId:id,speed:0,rpm:0};
 }
 p.returnState=p.state;
 if(result.charge)p.haul={key:msg.request,amount:result.charge,id:msg.id};
 try{save()}catch{
  Object.assign(p,before);
  throw Error('Falha ao salvar a garagem.');
 }
}
