import {finishes,validKit,validMirror} from '../src/custom-kit.mjs';
import {move,inBay,lots,onProperty} from '../src/parking.mjs';

export const validRegistration=value=>typeof value==='string'&&/^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(value);
function style(s={},bike=s?.vehicleId){
 const result={cargo:s?.cargo===true,dirt:Number.isFinite(s?.dirt)?Math.min(1,Math.max(0,s.dirt)):0};
 for(const key of ['color','rimColor','boxColor'])if(typeof s?.[key]==='string'&&/^#[0-9a-f]{6}$/i.test(s[key]))result[key]=s[key];
 if(validKit(s?.kit,bike))result.kit=s.kit;
 if(validMirror(s?.mirrors))result.mirrors=s.mirrors;
 if(finishes.includes(s?.finish))result.finish=s.finish;
 if(validRegistration(s?.registration))result.registration=s.registration;
 return result;
}
const owns=(p,index)=>!!((p.homeKeys??1)&(1<<index));
export function openHome(p){
 const index=p.openHome;
 if(p.socket&&!p.offlineAt&&!p.passengerOf&&Number.isInteger(index)&&lots[index]&&
    owns(p,index)&&onProperty(index,p.state.walker??p.state))return index;
}
export function canVisit(room,p,index){
 return owns(p,index)||[...room.members.values()].some(q=>q!==p&&openHome(q)===index);
}
// A guest's parked bikes go back into their own collection when the host leaves.
export function releaseGuestBikes(room){
 let changed=false;
 for(const p of room.members.values()){
  if(!p.parked?.length||p.haul||p.homeKeys===undefined)continue;
  const remaining=p.parked.filter(v=>v.home===undefined||canVisit(room,p,v.home));
  if(remaining.length!==p.parked.length){p.parked=remaining;changed=true}
 }
 return changed;
}
export function fleet(p){
 const s=p.state;
 return {owner:p.id,name:p.name,bed:p.bed,openHome:openHome(p),list:p.parked??[],active:p.stored?null:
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
 const home=msg.action==='take'?p.parked?.find(v=>v.id===msg.id)?.home:msg.home;
 if(home!==undefined&&(!Number.isInteger(home)||!lots[home]||!canVisit(room,p,home)))throw Error('Garagem fechada. O dono precisa estar em casa.');
 if(msg.action==='transport'&&(typeof msg.request!=='string'||msg.request.length!==36))throw Error('Confirmação inválida.');
 if(p.haul)throw Error('Aguardando confirmação do transporte.');
 const result=move(fleets(room),p.id,p.state.walker,{...msg,style:style(msg.style,msg.id)});
 const before={bed:p.bed,parked:p.parked,stored:p.stored,state:p.state,returnState:p.returnState,haul:p.haul};
 p.bed=result.bed;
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
