export const grillItems=['picanha','linguica','frango','alho'];
const sideMs={picanha:12000,linguica:10000,frango:15000,alho:6000};
export function doneness(piece,now){
 if(piece.served)return piece.served;
 const side=sideMs[piece.item],first=(piece.flip??now)-piece.start,second=piece.flip?now-piece.flip:0;
 if(first>side*2.5||second>side*2.5)return 'queimada';
 return first>=side&&second>=side?'no ponto':'crua';
}
export function chair(camp,index){
 const angle=[-1.16,1.16,-2.24,2.24][index];
 return {x:camp.x+1.68*Math.sin(angle),y:camp.y,z:camp.z+1.68*Math.cos(angle),heading:angle+Math.PI};
}
export function validCamp(c){
 return !!c&&[c.x,c.y,c.z].every(v=>Number.isFinite(v)&&Math.abs(v)<80000)&&
  typeof c.id==='string'&&c.id.length<=80&&Array.isArray(c.pieces)&&c.pieces.length<=4&&
  c.pieces.every(p=>p&&typeof p.id==='string'&&p.id.length<=80&&grillItems.includes(p.item)&&
    Number.isSafeInteger(p.start)&&(!p.flip||Number.isSafeInteger(p.flip))&&
    (!p.served||['no ponto','queimada'].includes(p.served)));
}
// Apply one action to a private draft. Clients never supply cooking times or portions' quality.
export function campAction(c,op,actor,now,id){
 if(op.action==='pitch'){
  const next={id,owner:actor,x:op.x,y:op.y,z:op.z,pieces:[],seats:[null,null,null,null]};
  if(c||!validCamp(next))throw Error('Local indisponível.');
  return {camp:next};
 }
 if(!c||op.id!==c.id)throw Error('Acampamento indisponível.');
 if(op.action==='pack'&&actor===c.owner)return {};
 if(op.action==='stand'||op.action==='sit'){
  const seat=c.seats.indexOf(actor);
  if(seat!==-1)c.seats[seat]=null;
  if(op.action==='sit'){
   const free=c.seats.indexOf(null);
   if(free===-1)throw Error('Todas as cadeiras estão ocupadas.');
   c.seats[free]=actor;
  }
  return {camp:c};
 }
 if(op.action==='put'&&grillItems.includes(op.item)){
  if(c.pieces.length>=4)throw Error('Grelha cheia.');
  c.pieces.push({id,item:op.item,start:now});
  return {camp:c,spent:op.item};
 }
 const p=c.pieces.find(v=>v.id===op.piece);
 if(!p)throw Error('Essa porção já saiu da grelha.');
 const point=doneness(p,now);
 if(op.action==='turn'&&!p.served&&point==='crua'){
  if(now-(p.flip??p.start)<sideMs[p.item])throw Error('Aguarde dourar este lado.');
  p.flip=now;
 }else if(op.action==='serve'&&point!=='crua'&&!p.served)p.served=point;
 else if(op.action==='eat'&&point!=='crua'){
  c.pieces.splice(c.pieces.indexOf(p),1);
  return {camp:c,ate:point};
 }else throw Error('Confira o ponto da grelha.');
 return {camp:c};
}
export function grillLabel(p,now){
 const point=doneness(p,now);
 if(point!=='crua')return point;
 const left=Math.ceil(((p.flip??p.start)+sideMs[p.item]-now)/1000);
 return left>0?'crua · '+left+' s para '+(p.flip?'assar':'virar'):'hora de virar';
}
