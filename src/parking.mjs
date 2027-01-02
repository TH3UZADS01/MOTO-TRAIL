// World coordinates shared by the simulation and the room authority.
const bay=(x,z,heading=-Math.PI/2)=>({x,z,heading});
export const lots=[
 [bay(-320.80865631363474,84.08202673949704)],
 [bay(-360.78997115518087,-3129.6625991345627)],
 [bay(2209.636211601154,-1532.2108593143173)],
 [bay(4618.255363939282,68.4905181763107)],
 [bay(-7610.020127188556,-10592.562034588927)],
 [bay(-17789.397871700425,-8120.588498787929)],
 [bay(6207.6,-16.75),bay(6207.6,-12.35)]
];
// The first bay is at (3.25, .4) in each house's local floor plan.
export const homeScales=[
 {sx:.90,sz:.91},{sx:.94,sz:.94},{sx:.97,sz:.97},{sx:1.03,sz:1.03},
 {sx:1,sz:1},{sx:1.04,sz:1.10},{sx:1,sz:1}
];
export function onProperty(index,point){
 const {sx,sz}=homeScales[index],bay=lots[index][0];
 const x=point.x-(bay.x+.4*sz),z=point.z-(bay.z-3.25*sx);
 return index===6?Math.abs(z)<13&&x> -10.5&&x<8.5:Math.abs(z)<6*sx&&Math.abs(x)<4.5*sz;
}
export const full='Garagem ocupada. Libere uma vaga para retirar outra motocicleta.';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function inBay(p,b){
 const dx=p.x-b.x,dz=p.z-b.z,c=Math.cos(b.heading),s=Math.sin(b.heading);
 return Math.abs(dx*s+dz*c)<2.25&&Math.abs(dx*c-dz*s)<1.15;
}
export function nearGarage(v,home){return lots[home].some(b=>distance(v,b)<=8)}
export function fee(a,b){return Math.ceil(10+distance(a,b)*.004)}
export function occupants(home,players){
 return lots[home].map(b=>players.find(p=>p.list.some(v=>inBay(v,b))||p.active&&inBay(p.active,b)));
}
function fail(message){throw Error(message)}
export const bedCapacity=2;
// Older room snapshots stored a single object.
export function normalizeBed(bed){
 if(!Array.isArray(bed))return bed?[bed]:undefined;
 return bed.length?bed:undefined;
}
export function move(players,owner,walker,request){
 const {action,id,home}=request;
 const p=players.find(p=>p.owner===owner);
 if(!p||!walker||!lots[home]||!Number.isInteger(home))fail('Garagem indisponível');
 const source=p.list.find(v=>v.id===id)??(p.active?.id===id?p.active:null);
 const list=p.list.filter(v=>v.id!==id);
 let active=p.active,charge=0;
 if(action==='load'||action==='unload'){
  if(active?.id!=='saveiro'||id==='saveiro'||distance(walker,active)>3.5)fail('Desça e aproxime-se da Saveiro.');
  if(action==='load'){
   if(p.bed?.length>=bedCapacity)fail('Caçamba cheia.');
   if(p.bed?.some(b=>!b.passenger&&b.id===id))fail('Essa moto já está na caçamba.');
   if(source?distance(source,active)>7:!nearGarage(active,home))fail('Aproxime a moto ou pare perto da garagem.');
   const style=source?.style??request.style;
   return {list,active,charge,bed:[...(p.bed??[]),{id,color:style?.color,registration:style?.registration}]};
  }
  const bike=p.bed?.find(b=>!b.passenger&&b.id===id);
  if(source||!bike)fail('Confira a moto na caçamba.');
  const {x,z,heading}=active;
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const offsets=p.bed.length===2?[1.1,-1.1]:[0,-1.1,1.1,-2.2,2.2];
  const dest=offsets.map(side=>({x:x-3.7*sin+side*cos,z:z-3.7*cos-side*sin,heading}))
   .find(point=>!players.some(f=>[...f.list,f.active].some(v=>v&&distance(v,point)<1.9)));
  if(!dest)fail('Libere o espaço atrás da Saveiro.');
  list.push({...dest,id,style:request.style});
  return {list,active,charge,bed:normalizeBed(p.bed.filter(b=>b!==bike))};
 }
 if(p.bed)fail('Descarregue a moto da Saveiro primeiro.');
 if(action==='take'){
  if(!source||source===active||distance(walker,source)>1.6)fail('Aproxime-se da sua moto.');
  if(active)list.push(active);
  active=source;
 }else{
  if(lots[home].every(b=>distance(b,walker)>6))fail('Entre na garagem.');
  if(action==='store'){
   if(!source||!nearGarage(source,home))fail('Aproxime a moto da garagem.');
   if(source===active)active=null;
  }else if(action==='swap'){
   const old=list.find(v=>v.id===request.replace)??(active?.id===request.replace?active:null);
   if(source||!old||!nearGarage(old,home))fail('Localização alterada. Atualize a garagem.');
   if(old===active)active=null;
   else list.splice(list.indexOf(old),1);
   const occupied=occupants(home,players.map(o=>o===p?{...o,active,list}:o));
   const bay=lots[home].findIndex(b=>inBay(old,b));
   const slot=bay<0?occupied.findIndex(o=>!o):bay;
   if(slot<0||occupied[slot])fail(full);
   list.push({...lots[home][slot],home,slot,id,style:request.style});
  }else{
   if(action==='draw'&&source||action==='transport'&&!source)fail('Localização alterada. Atualize a garagem.');
   if(!['park','draw','transport'].includes(action))fail('Operação inválida');
   const parked=source&&lots[home].findIndex(b=>inBay(source,b));
   if(action==='park'&&(!source||source!==active||parked<0))fail('Pare na faixa amarela.');
   if(action==='transport'&&parked>=0)fail('A moto já está nesta garagem.');
   if(source===active)active=null;
   const occupied=occupants(home,players.map(o=>o===p?{...o,active,list}:o));
   const slot=action==='park'?parked:occupied.findIndex(o=>!o);
   if(slot<0||occupied[slot])fail(full);
   const dest=lots[home][slot];
   if(action==='transport'){
    charge=fee(source,dest);
    if(request.fee!==charge)fail('Valor alterado. Confira o transporte.');
   }
   list.push({...dest,home,slot,id,style:source?.style??request.style});
  }
 }
 return {list,active,charge};
}
