import {validKit,finishes,validMirror} from './custom-kit.mjs';

const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const fields=['bike','name','vest','kit','color','finish','rimColor','boxColor','mirrors'];
export function validCourier(v,validVehicle){
 return !!v&&validVehicle(v.bike)&&Object.keys(v).every(k=>fields.includes(k))&&
  typeof v.name==='string'&&/^[\p{L}\d .&'-]{1,24}$/u.test(v.name)&&!!v.name.trim()&&color(v.vest)&&
  [v.color,v.rimColor,v.boxColor].every(c=>c===undefined||color(c))&&
  (v.finish===undefined||finishes.includes(v.finish))&&(v.mirrors===undefined||validMirror(v.mirrors))&&
  (v.kit===undefined||validKit(v.kit,v.bike));
}

// Only the owner needs to search the road graph. Peers interpolate the same poses
// carried by the room traffic packets, independent of nearby NPC IDs.
export function validDelivery(v,validVehicle){
 return !!v&&Object.keys(v).every(k=>['id','rider','x','y','z','heading','speed'].includes(k))&&
  typeof v.id==='string'&&/^[a-zA-Z0-9:-]{1,64}$/.test(v.id)&&validCourier(v.rider,validVehicle)&&
  [v.x,v.y,v.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=40000)&&
  Number.isFinite(v.heading)&&Math.abs(v.heading)<=Math.PI&&Number.isFinite(v.speed)&&v.speed>=0&&v.speed<=60;
}
// Keep traffic-only identifiers off the network pose.
export function courierTraffic(delivery,owner='solo'){
 return {...delivery,vehicleId:delivery.rider.bike,trafficPlayerId:owner+'/courier/'+delivery.id};
}
export function shareDeliveries(packet,players){
 for(const p of players)for(const delivery of p.couriers??[]){
  (packet.deliveries??=[]).push({owner:p.id,delivery});
 }
}
export function crossing(state,distance,speed){
 if(distance>22)state.near=false;
 if(state.near||distance>9||Math.abs(speed)<1)return false;
 state.near=true;return true;
}
