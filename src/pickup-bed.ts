import type {Bed} from './parking.mjs';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {disableBikeLights} from './parked-bikes';

type Vehicle=ReturnType<typeof createBike>;
const loads=new WeakMap<Vehicle,{model:Vehicle;id:string}>();
// Use an independent visual rig. The owner's real bike and its save never
// change hands and the carried vehicle contributes no extra scene lights.
export function showBed(truck:Vehicle,bed?:Bed){
 if(!truck.pickup)return;
 const old=loads.get(truck);
 if(old?.id===bed?.id)return;
 if(old){
  old.model.root.removeFromParent();disposeBike(old.model);loads.delete(truck);
 }
 truck.pickup.gate.rotation.x=bed?-Math.PI/2:0;
 if(!bed||bed.id==='saveiro')return;
 const m=createBike(bed.id,bed.registration);
 disableBikeLights(m);m.rider.visible=false;m.stand.visible=false;
 applyBikeColor(m,bed.color??DEFAULT_COLORS[bed.id]);
 const front=m.wheels[1].position.z+m.steering.position.z+m.radii[1];
 m.root.position.set(0,.584,-.47-front);
 m.root.traverse(o=>o.layers.mask=truck.body.layers.mask);
 truck.body.add(m.root);loads.set(truck,{model:m,id:bed.id});
}
