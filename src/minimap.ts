import {town} from './alem-da-rodovia';

// Heading zero is +Z. Project onto the rider's right and forward axes,
// remembering that canvas Y grows downwards.
export function minimapView(x:number,z:number,heading:number,width:number,height:number){
 const edge=Math.max(Math.abs(x-town.x),Math.abs(z-town.z));
 const t=Math.max(0,Math.min(1,(edge-610)/950));
 const scale=width/(1500+4500*t*t*(3-2*t));
 const s=Math.sin(heading)*scale,c=Math.cos(heading)*scale;
 return {
  radius:Math.hypot(width,height)/(2*scale)+10,
  point(px:number,pz:number){
   const dx=px-x,dz=pz-z;
   return [width/2-c*dx+s*dz,height/2-s*dx-c*dz] as const;
  }
 };
}
