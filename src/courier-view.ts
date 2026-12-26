import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {crossing,validCourier,type Courier} from './couriers.mjs';
import {vehicles} from './vehicles';

function build(r:Courier){
 const bike=createBike(r.bike);
 bike.applyStyle(r);
 applyBikeColor(bike,r.color||DEFAULT_COLORS[r.bike]);
 bike.riderRig.setOutfit({top:'motoboy'},{top:parseInt(r.vest.slice(1),16)});
 bike.cargo.visible=true;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#11232b';ctx.fillRect(0,0,512,128);
 ctx.fillStyle=r.vest;ctx.fillRect(0,0,512,14);
 ctx.font='bold 72px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(r.name,256,94,492);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const tag=new T.Mesh(new T.PlaneGeometry(.31,.078),new T.MeshStandardMaterial({map}));
 tag.position.set(0,.145,r.kit?.topCase?-.205:-.163);tag.rotation.y=Math.PI;
 bike.cargo.add(tag);
 return {bike,near:false,key:JSON.stringify(r)};
}
export class CourierView{
 private riders=new Map<number,ReturnType<typeof build>>();
 private assigned=new Map<number,Courier>();
 receive(entries:unknown){
  this.assigned.clear();
  if(Array.isArray(entries)&&entries.length<=8)for(const e of entries)
   if(Number.isSafeInteger(e?.id)&&validCourier(e.rider,id=>vehicles.some(v=>v.id===id)))this.assigned.set(e.id,e.rider);
  for(const [id,v] of this.riders){
   if(v.key!==JSON.stringify(this.assigned.get(id))){
    v.bike.root.removeFromParent();disposeBike(v.bike);this.riders.delete(id);
   }
  }
 }
 begin(){for(const v of this.riders.values())v.bike.root.visible=false}
 show(id:number,group:T.Group,speed:number,dt:number,night:number,brake:boolean,listener:()=>{x:number;z:number},horn:()=>void){
  const rider=this.assigned.get(id);
  if(!rider)return false;
  let v=this.riders.get(id);
  if(!v){v=build(rider);this.riders.set(id,v)}
  const {bike}=v;
  if(bike.root.parent!==group)group.add(bike.root);
  bike.root.visible=true;
  bike.roll(speed*dt,false);
  bike.riderRig.update(speed,0,dt,false,0,0,false,0,0,false);
  bike.headlight.update(night,true,false);
  bike.brakeLight.update(+brake,dt);
  const p=listener();
  if(crossing(v,Math.hypot(p.x-group.position.x,p.z-group.position.z),speed))horn();
  return true;
 }
}
