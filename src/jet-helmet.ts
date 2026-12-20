import * as T from 'three';
import {helmets} from './outfits';

// Coordinates use the same head radii as the other helmets. Longitude zero
// faces forward. Build the graphics on the curved shell, mirrored at the ears.
type Point=(u:number,v:number)=>T.Vector3;
export function surface(){
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 function patch(cols:number,rows:number,color:number,point:Point){
  const tint=new T.Color(color);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const k=positions.length/3;
   positions.push(...point(i/cols,j/rows).toArray());
   colors.push(tint.r,tint.g,tint.b);
   if(i&&j)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 function geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
 }
 return {patch,geometry};
}
const {sin,cos,PI}=Math,lerp=T.MathUtils.lerp;
const shell=(angle:number,lat:number,scale=1)=>new T.Vector3(
 1.055*sin(angle)*cos(lat),1.045*sin(lat),1.15*cos(angle)*cos(lat)-.045
).multiplyScalar(scale);
const lip=(a:number)=>.215-.83*T.MathUtils.smoothstep(Math.abs(a),.96,1.19)
 +.27*T.MathUtils.smoothstep(Math.abs(a),1.65,2.96);
const shield=(u:number,v:number)=>{
 const a=(u*2-1)*(1.13-.15*v);
 const flare=T.MathUtils.smoothstep(v,0,.42);
 return new T.Vector3((1.03+.035*flare)*sin(a),.226-v*(.96-.24*a*a),
  (1.14+.1*flare)*cos(a)-.045+.065*sin(PI*v));
};

export function jetHelmet(){
 const solid=surface(),glass=surface(),{patch}=solid;
 const {shell:white,decal:red}=helmets.jet;
 const black=0x17191f,rubber=0x282a31,silver=0xb8bec6;
 patch(80,18,white,(u,v)=>{
  const a=(2*u-1)*PI;
  return shell(a,lerp(lip(a),PI/2,v));
 });
 patch(80,2,rubber,(u,v)=>{
  const a=(2*u-1)*PI;
  return shell(a,lip(a)-.035*v,1.003-.05*v);
 });
 // Continuous graphite stripe over the crown.
 patch(10,38,black,(u,v)=>{
  const a=(u-.5)*.64,t=lerp(.224,PI+.35,v);
  return new T.Vector3(1.062*sin(a),1.053*cos(a)*sin(t),1.158*cos(a)*cos(t)-.045);
 });
 patch(36,1,black,(u,v)=>shell((u*2-1)*1.24,.24+v*.052,1.009));
 glass.patch(32,10,0xffffff,shield);
 patch(32,1,rubber,(u,v)=>shield(u,v*.024));
 patch(32,1,silver,(u,v)=>shield(u,1-.014*v));
 for(const side of [-1,1]){
  patch(1,10,silver,(u,v)=>shield(side<0?u*.005:1-u*.005,v));
  function stripe(color:number,bottom:number,top:number,left:number,right:number,endLeft:number,endRight:number,scale=1.014){
   patch(8,6,color,(u,v)=>shell(side*lerp(lerp(left,right,u),lerp(endLeft,endRight,u),v),lerp(bottom,top,v),scale));
  }
  stripe(red,-.54,-.13,1.25,1.63,1.45,1.93);
  stripe(red,-.13,.74,1.45,1.93,1.19,1.73);
  stripe(red,.79,.94,1.18,1.72,1.16,1.70);
  stripe(red,.97,1,1.16,1.70,1.15,1.69);
  stripe(black,-.11,.73,1.94,1.95,1.77,1.83);
  stripe(black,.02,.47,1.92,2.035,2.77,2.78);
  stripe(red,-.46,-.22,1.74,2.04,2.14,2.15);
  stripe(black,-.4,-.16,2.32,2.33,2.86,2.99);
  stripe(black,-.16,.23,2.16,2.25,2.54,2.55);
  stripe(black,.4,.64,.47,.91,.88,.89);
  stripe(0x43464c,.45,.56,.61,.86,.84,.85,1.024);
  // Padded ear cups and the inset visor pivot.
  patch(18,12,rubber,(u,v)=>{
   const a=u*2*PI,t=(v-.5)*PI;
   return new T.Vector3(side*(.754+.19*cos(a)*cos(t)),-.435+.412*sin(t),.083+.417*sin(a)*cos(t));
  });
  function disc(a:number,t:number,r:number,color:number,scale:number){
   patch(24,2,color,(u,v)=>shell(side*(a+r*cos(u*2*PI)*v),t+r*sin(u*2*PI)*v,scale+.005*(1-v)));
  }
  disc(1.36,.14,.207,silver,1.026);
  disc(1.36,.14,.18,black,1.04);
  disc(1.36,.14,.138,0x33353b,1.052);
  for(let k=0;k<4;k++)patch(4,1,black,(u,v)=>{
   const a=k*PI/2+.23;
   return shell(side*(1.36+.172*u*cos(a)-.022*(v*2-1)*sin(a)),.14+.172*u*sin(a)+.022*(v*2-1)*cos(a),1.065);
  });
  disc(1.36,.14,.045,silver,1.071);
  disc(1.36,.14,.023,black,1.079);
  disc(1.46,-.303,.054,silver,1.03);
  disc(1.46,-.303,.028,rubber,1.04);
  patch(8,1,black,(u,v)=>new T.Vector3(side*.76*cos(u*PI/2),-.64-.35*sin(u*PI/2),.18+.16*v+.11*u));
  if(side<0)patch(2,1,red,(u,v)=>new T.Vector3(-.66+.1*u,-.853-.08*u,.225+.16*v));
 }
 // Small tricolour forehead badge with a tapered lower edge.
 function badge(color:number,l:number,r:number,base:number,top:number,scale:number){
  patch(6,5,color,(u,v)=>shell(lerp(l,r,u)*(.68+.32*v),lerp(base,top,v),scale));
 }
 badge(0xf9faf9,-.183,.183,.365,.625,1.021);
 badge(0x00945e,-.16,-.055,.47,.6,1.032);
 badge(0xd81727,.055,.16,.47,.6,1.032);
 for(const x of [-.09,0,.09])badge(black,x-.028,x+.028,.39,.447,1.032);
 const body=new T.Mesh(solid.geometry(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.32,metalness:.12}));
 body.name='Jet Sport';body.castShadow=body.receiveShadow=true;
 const visor=new T.Mesh(glass.geometry(),new T.MeshStandardMaterial({
  color:0x9acbe3,roughness:.12,transparent:true,opacity:.21,depthWrite:false,side:T.DoubleSide
 }));
 visor.name='Viseira Jet Sport';visor.material.forceSinglePass=true;
 body.add(visor);
 return body;
}
