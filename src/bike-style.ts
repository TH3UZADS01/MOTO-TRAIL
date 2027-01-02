import * as T from 'three';

import type {Kit,finishes,MirrorChoice} from './custom-kit.mjs';
import type {VehicleId} from './vehicles';

// Lip radius and half-width in metres, fitted to each mesh's tyre bead.
// Axles are always rear first. Rolling radii and contact patches are independent.
export type RimFit=readonly [radius:number,halfWidth:number];
export const rimFits:Record<VehicleId,readonly [RimFit,RimFit]>={
 sahara:[[.228,.049],[.279,.037]],yz450f:[[.24,.044],[.266,.032]],crf450r:[[.24,.044],[.266,.032]],ktm450:[[.232,.048],[.264,.033]],
 xt660r:[[.235,.065],[.275,.034]],saveiro:[[.19,.099],[.19,.099]],tiger660:[[.226,.084],[.235,.054]],tiger800:[[.236,.07],[.26,.045]],africaTwin:[[.237,.064],[.278,.033]],r1200gs:[[.224,.071],[.248,.056]],
 biz:[[.182,.021],[.215,.022]],r15:[[.218,.047],[.218,.034]],xj6:[[.222,.052],[.222,.039]],harley:[[.197,.056],[.238,.038]],pop:[[.19,.032],[.209,.032]],
 gsx750:[[.216,.094],[.216,.049]],twister:[[.228,.072],[.228,.044]],
 cg150:[[.235,.038],[.235,.037]],cub:[[.253,.019],[.253,.015]],
 urban:[[.235,.015],[.235,.015]],caloi:[[.135,.028],[.135,.028]]
};

export type BikeStyle={kit?:Kit;finish?:typeof finishes[number];rimColor?:string;boxColor?:string;mirrors?:MirrorChoice};
export function bindBikeStyle(wheels:T.Group[],fits:readonly RimFit[],paint:T.MeshStandardMaterial[],box:T.MeshStandardMaterial){
 const factory=paint.map(m=>({roughness:m.roughness,metalness:m.metalness}));
 const originalBox=box.color.clone();
 const tape=new T.MeshStandardMaterial({roughness:.42,metalness:.12});
 const rings:T.Mesh[]=[];
 for(const [i,wheel] of wheels.entries()){
  const [radius,halfWidth]=fits[i];
  const geometry=new T.TorusGeometry(radius,.004,6,64);
  for(const sign of [-1,1]){
   const ring=new T.Mesh(geometry,tape);
   ring.rotation.y=Math.PI/2;
   ring.position.x=sign*halfWidth;
   ring.visible=false;
   ring.name='Friso de roda';
   wheel.add(ring);rings.push(ring);
  }
 }
 function apply(style:BikeStyle={}){
  const {rimColor,finish,boxColor}=style;
  if(rimColor)tape.color.set(rimColor);
  for(const ring of rings)ring.visible=!!rimColor;
  if(boxColor)box.color.set(boxColor);else box.color.copy(originalBox);
  paint.forEach((m,i)=>{
   const values=finish==='cromado'?{roughness:.09,metalness:.84}:
    finish==='perolizado'?{roughness:.2,metalness:.38}:
    finish==='metalico'?{roughness:.26,metalness:.68}:
    finish==='fosco'?{roughness:.94,metalness:.02}:
    finish==='brilho'?{roughness:.14,metalness:.16}:factory[i];
   m.roughness=values.roughness;m.metalness=values.metalness;
  });
 }
 return apply;
}
