import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikePose} from './bike-pose';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {ground} from './terrain';
import {getVehicle} from './vehicles';
import type {Obstacle} from './obstacle';
import type {Fleet,Park,Point} from './parking.mjs';

type Bike=ReturnType<typeof createBike>;
// Even at zero intensity, adding lights changes the shader program for the scene.
export function disableBikeLights(bike:Bike){
 if(bike.headlight)bike.headlight.light.visible=false;
 bike.brakeLight.glow.visible=false;
}
// The walking rig shares a parent with the active bike. Keep its transforms live.
const hidden=new WeakMap<T.Object3D,boolean>();
export function hideVehicle(bike:Bike,stored:boolean){
 // Removing the local lights changes the shaders for the entire scene.
 // Keep the unlit headlamp outside the hidden steering assembly while parked.
 const light=bike.headlight?.light,lens=bike.headlight?.lens;
 const glow=bike.brakeLight.glow;
 if(stored){
  glow.intensity=0;
  if(light)light.intensity=0;
  if(light?.visible&&light.parent!==bike.body)bike.body.add(light,light.target);
 }else if(light?.parent===bike.body&&lens?.parent&&lens.parent!==bike.body){
  lens.parent.add(light,light.target);
 }
 for(const parent of [bike.root,bike.body])for(const child of parent.children){
  if(child===bike.body||child===bike.rider||child===light||child===light?.target||child===glow)continue;
  // The pose computes stand visibility each frame. Never restore a stale pose.
  if(child===bike.stand){if(stored)child.visible=false;continue}
  if(stored){
   if(!hidden.has(child))hidden.set(child,child.visible);
   child.visible=false;
  }else if(hidden.has(child)){
   child.visible=hidden.get(child)!;hidden.delete(child);
  }
 }
}
export class ParkedBikes{
 private models=new Map<string,{bike:Bike;stamp:string}>();
 readonly hits:Obstacle[]=[];
 constructor(private scene:T.Scene){}
 update(players:Fleet[],viewer:Point,local:string,appearance:(p:Park)=>Park['style']){
  const keep=new Set<string>();
  this.hits.length=0;
  for(const p of players)for(const v of p.list){
   const distance=Math.hypot(v.x-viewer.x,v.z-viewer.z);
   if(distance>160)continue;
   const key=p.owner+':'+v.id,style=(p.owner===local?appearance(v):v.style)??{};
   const spec=getVehicle(v.id);
   if(distance<50)this.hits.push({x:v.x,z:v.z,halfX:v.id==='saveiro'?.86:.24,halfZ:v.id==='saveiro'?2.25:spec.wheelbase*.5+spec.wheelRadius,
    r:v.id==='saveiro'?2.43:spec.wheelbase*.5+spec.wheelRadius+.1,angle:v.heading});
   const old=this.models.get(key);
   if(distance>(old?160:120))continue;
   keep.add(key);
   const stamp=JSON.stringify([v.x,v.z,v.heading,style]);
   if(old?.stamp===stamp)continue;
   const bike=old?.bike??createBike(v.id,style.registration);
   if(!old)disableBikeLights(bike);
   if(style.registration)bike.licensePlate?.setPlate(style.registration);
   bike.rider.visible=false;bike.cargo.visible=!!style.cargo;
   bike.applyStyle(style);bike.dirt.value=style.dirt??0;
   applyBikeColor(bike,style.color??DEFAULT_COLORS[v.id]);
   bike.root.position.set(v.x,ground(v.x,v.z),v.z);
   bike.root.rotation.y=v.heading;
   applyBikePose(bike,0,0,0,0,0,0,spec.wheelbase,false,0,1);
   if(!old)this.scene.add(bike.root);
   this.models.set(key,{bike,stamp});
  }
  for(const [key,{bike}] of this.models)if(!keep.has(key)){
   this.scene.remove(bike.root);disposeBike(bike);this.models.delete(key);
  }
 }
}
