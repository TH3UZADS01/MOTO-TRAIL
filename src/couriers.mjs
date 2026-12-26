import {validKit,finishes} from './custom-kit.mjs';
import {isPatrol,TRUCK_TYPE} from '../server/traffic-vehicles.mjs';

const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const fields=['bike','name','vest','kit','color','finish','rimColor','boxColor','mirrors'];
export function validCourier(v,validVehicle){
 return !!v&&validVehicle(v.bike)&&Object.keys(v).every(k=>fields.includes(k))&&
  typeof v.name==='string'&&/^[\p{L}\d .&'-]{1,24}$/u.test(v.name)&&!!v.name.trim()&&color(v.vest)&&
  [v.color,v.rimColor,v.boxColor].every(c=>c===undefined||color(c))&&
  (v.finish===undefined||finishes.includes(v.finish))&&(v.mirrors===undefined||v.mirrors==='r1200gs')&&
  (v.kit===undefined||validKit(v.kit));
}
// Keep a rider on the same traffic ID across packet sorting and pool reuse.
export function dressTraffic(packet,players,slots){
 const used=new Set(),next=new Map();
 for(const p of players)for(const rider of p.couriers??[]){
  const key=p.id+':'+rider.bike;
  let distance=1150,best;
  for(const [id,type,x,,z] of packet.cars){
   if(type===TRUCK_TYPE||isPatrol(id,type)||used.has(id))continue;
   const d=Math.hypot(x-p.state.x,z-p.state.z);
   // Keep the visible rider stable, but replace a distant slot when a nearby one opens.
   if(slots.get(key)===id&&d<450){best=id;break}
   if(d<distance){distance=d;best=id}
  }
  if(best===undefined)continue;
  used.add(best);next.set(key,best);
  (packet.couriers??=[]).push({id:best,rider});
 }
 slots.clear();
 for(const [key,id] of next)slots.set(key,id);
}
export function crossing(state,distance,speed){
 if(distance>22)state.near=false;
 if(state.near||distance>9||Math.abs(speed)<1)return false;
 state.near=true;return true;
}
