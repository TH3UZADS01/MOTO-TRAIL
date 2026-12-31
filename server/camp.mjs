import {campAction} from '../src/camp.mjs';

function nearby(p,c){
 const w=p?.state.walker;
 return p?.socket&&!p.offlineAt&&!p.passengerOf&&!p.state.fallen&&w?.blend>=.99&&w.hold<=.05&&
  Math.hypot(c.x-w.x,c.z-w.z)<=4.3&&Math.abs(c.y-w.y)<.85;
}
export function camps(room){
 const list=[];
 for(const p of room.members.values()){
  const c=p.camp;
  if(!c)continue;
  const active=p.socket&&!p.offlineAt;
  for(let i=0;i<c.seats.length;i++){
   if(c.seats[i]&&(!active||!nearby(room.members.get(c.seats[i]),c)))c.seats[i]=null;
  }
  if(active)list.push(c);
 }
 return list;
}
// One outstanding command per member. Persist the receipt with the new grill before replying.
export function campCommand(room,p,{seq,op},now,persist){
 if(!Number.isSafeInteger(seq)||seq<1)return;
 const last=p.campReceipt;
 if(seq===last?.seq)return last;
 if(seq!==(last?.seq??0)+1)return;
 const reject=error=>(p.campReceipt={seq,error});
 const players=[...room.members.values()];
 const pitch=op?.action==='pitch';
 const owner=pitch?p:players.find(v=>v.camp&&v.camp.id===op?.id);

 if(!owner?.socket||owner.offlineAt||!nearby(p,pitch?op:owner.camp))return reject('Aproxime-se a pé do acampamento.');
 if(pitch&&players.some(v=>v.camp&&Math.hypot(v.camp.x-op.x,v.camp.z-op.z)<7))
  return reject('Já existe um acampamento aqui.');
 if(op.action==='sit'&&players.some(v=>v.camp?.seats.includes(p.id)))return reject('Levante primeiro.');
 const before=owner.camp;
 try{
  const {camp,ate,spent}=campAction(structuredClone(before),op,p.id,now,p.id+'-'+seq);
  owner.camp=camp;
  p.campReceipt={seq,ate,spent};
  persist();
  return p.campReceipt;
 }catch(e){
  owner.camp=before;p.campReceipt=last;
  return reject(e.code?'Falha ao salvar acampamento.':e.message);
 }
}
