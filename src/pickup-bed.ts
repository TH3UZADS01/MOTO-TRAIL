import type {Bed} from './parking.mjs';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {disableBikeLights} from './parked-bikes';

type Vehicle=ReturnType<typeof createBike>;
const loads=new WeakMap<Vehicle,{model:Vehicle;bike:Bed[number]}[]>();
// Use an independent visual rig. The owner's real bike and its save never
// change hands and the carried vehicle contributes no extra scene lights.
export function showBed(truck:Vehicle,bed?:Bed){
 if(!truck.pickup)return;
 const old=loads.get(truck)??[];
 if(old.length===(bed?.length??0)&&old.every(({bike},i)=>{
  const b=bed![i];
  return bike.id===b.id&&bike.color===b.color&&bike.registration===b.registration&&bike.passenger===b.passenger;
 }))return;
 const pair=bed?.length===2;
 truck.pickup.gate.rotation.x=bed?.length?-Math.PI/2:0;
 const next=(bed??[]).filter(b=>b.id!=='saveiro').map((bike,i)=>{
  const index=old.findIndex(o=>o.bike.id===bike.id&&o.bike.registration===bike.registration);
  const m=index<0?createBike(bike.id,bike.registration):old.splice(index,1)[0].model;
  disableBikeLights(m);m.rider.visible=false;m.stand.visible=false;
  applyBikeColor(m,bike.color??DEFAULT_COLORS[bike.id]);
  const front=m.wheels[1].position.z+m.steering.position.z+m.radii[1];
  const side=pair?(i===0?1:-1):0;
  m.root.position.set(.365*side,.584,-.47-front-(pair ? .22*i : 0));
  m.root.rotation.z=-.045*side;
  m.root.traverse(o=>o.layers.mask=truck.body.layers.mask);
  truck.body.add(m.root);
  return {model:m,bike};
 });
 for(const {model} of old){
  model.root.removeFromParent();disposeBike(model);
 }
 loads.set(truck,next);
}
