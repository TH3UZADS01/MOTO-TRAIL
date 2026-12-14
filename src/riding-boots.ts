import {Color} from 'three';
import {surface} from './female-rider';

const rubber=0x202125,lining=0x131519,metal=0xb4b9bb;
const shade=(color:number,n:number)=>new Color(color).multiplyScalar(n).getHex();

// Normalised to the shin. Local Y runs from the knee (-.5) to the ankle (+.5).
export function bootShaft(color:number,side:number){
 const g=surface(),dark=shade(color,.48),light=shade(color,1.22);
 g.loft([
  [-.145,1.03,-1.03,1.03],[-.15,1.44,-1.47,1.48],[-.14,1.52,-1.54,1.57],
  [-.102,1.52,-1.54,1.57],[-.094,1.43,-1.46,1.5],
  [.015,1.4,-1.46,1.48],[.22,1.24,-1.28,1.36],
  [.32,1.22,-1.22,1.27],[.405,1.29,-1.29,1.33],[.51,1.16,-1.18,1.14]
 ],20,(band,i)=>band<2?lining:band===2?rubber:band===3?light:i<=2?color:i>=7?dark:color,
 (p,row,a)=>{
  if(row<=4)p[1]-=.043*Math.max(0,Math.cos(a));
  if(row>3&&row<8)p[2]+=.12*Math.max(0,Math.cos(a))**4;
 });
 // Wrap the straps around the calf and place each clasp on the outside.
 for(const [y,r] of [[-.01,1.49],[.16,1.37],[.34,1.32]]){
  g.loft([[y-.026,r-.1,-r,r+.08],[y-.02,r,-r-.045,r+.14],
   [y+.02,r,-r-.045,r+.14],[y+.026,r-.1,-r,r+.08]],16,b=>b===1?dark:rubber);
  const x=side*(r-.08);
  g.loft([[y-.03,.11,-.09,.55,x],[y-.024,.18,-.14,.61,x],
   [y+.024,.18,-.14,.61,x],[y+.03,.11,-.09,.55,x]],8,b=>b===1?metal:rubber);
 }
 const result=g.geometry();
 result.name='Cano da bota';
 return result;
}

// The foot pivots separately at the ankle. Keep the outsole at the same
// contact height as the other shoes, with an overlapping padded tongue.
export function bootFoot(color:number){
 const g=surface(),dark=shade(color,.5),light=shade(color,1.16);
 g.loft([
  [-1,1.03,-.84,1.83],[-.86,1.14,-.91,1.96],[-.55,1.15,-.92,2],
  [-.47,1.11,-.89,1.96],[-.4,1.08,-.87,1.91],[.16,1.07,-.86,1.84],
  [.39,1.03,-.83,1.7],[.53,1.02,-.82,1.33],[.95,1.04,-.82,.89],
  [1.39,1.06,-.79,.75],[1.6,.95,-.71,.68]
 ],20,(b,i)=>b<2?lining:b===2?rubber:b===3?light:b<=5&&i<=3?rubber:i>=7?dark:color,
 (p,row,a)=>{
  p[0]*=1+.15*Math.abs(Math.cos(a));
  if(row<=3)p[1]+=.16*Math.max(0,Math.cos(a))**6;
 });
 const result=g.geometry();
 result.name='Bota';
 return result;
}
