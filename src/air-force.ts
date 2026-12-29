import * as T from 'three';
import {airForceColors,jordanColors} from './outfits';

// Millimetres in the existing boot joint. Only the high top bends at the ankle.
export function sneaker(id:'airforce'|'jordan',base?:number,trim?:number,side=1){
 const high=id==='jordan',defaults=high?jordanColors:airForceColors;
 base??=defaults.shoes;
 trim??=defaults.shoeTrim;
 const white=0xf6f3f5;
 const buffers=()=>({xyz:[] as number[],rgb:[] as number[],faces:[] as number[]});
 const foot=buffers(),cuff=high?buffers():undefined;
 let target=foot;
 const {sin,cos,PI,abs,pow}=Math;
 const {lerp,smoothstep}=T.MathUtils;
 type Point=[number,number,number];
 function patch(cols:number,rows:number,hex:number,shade:number,point:(u:number,v:number)=>Point,flip=false){
  const {xyz,rgb,faces}=target;
  const color=new T.Color(hex).multiplyScalar(shade);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const k=xyz.length/3,[x,y,z]=point(flip?1-i/cols:i/cols,j/rows);
   xyz.push(x/55,y/40,z/90);rgb.push(color.r,color.g,color.b);
   if(i&&j)faces.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 // Width and height profiles from heel to toe.
 const sections=[[-76,0,9],[-72,29,44],[-61,46,65],[-42,53,70],[-15,54,65],
  [20,53,65],[46,54,79],[70,56,64],[98,61,43],[120,63,31],
  [145,61,26],[165,54,22],[180,41,16],[190,24,10],[194,0,3]];
 function profile(z:number){
  let i=1;
  while(i<sections.length-1&&sections[i][0]<z)i++;
  const a=sections[i-1],b=sections[i],f=(z-a[0])/(b[0]-a[0]);
  return {width:lerp(a[1],b[1],f),height:lerp(a[2],b[2],f)};
 }
 const toe=(z:number)=>smoothstep(z,130,202)*10;
 const shift=(z:number)=>-side*6*smoothstep(z,70,190);
 function length(v:number){
  const k=v*(sections.length-1),i=Math.min(Math.floor(k),sections.length-2);
  return lerp(sections[i][0],sections[i+1][0],k-i);
 }
 const n=sections.length-1;
 for(const sign of [-1,1]){
  // Outsole, raised welt, midsole and stitching channel.
  const layers=[[-40,.92],[-36,1.01],[-29,1.03],[-27,1.04],[-10,1.04],[-9,1.025],[-7,1.04],[-4,1]];
  for(let i=1;i<layers.length;i++){
   const [y0,w0]=layers[i-1],[y1,w1]=layers[i];
   patch(1,n,high?(i<3?base:white):i<3?trim:base,[0,.65,.92,.75,1,.66,.91,1][i],(u,v)=>{
    const z=length(v);
    return [shift(z)+sign*profile(z).width*lerp(w0,w1,u),toe(z)+lerp(y0,y1,u),z];
   },sign<0);
  }
  // Quarter panels wrap over the instep. Overlay the heel and toe guards.
  function upper(z:number,t:number,lift=0):Point{
   const {width,height}=profile(z),angle=t*PI/2;
   return [shift(z)+sign*(width+lift)*pow(Math.max(0,cos(angle)),.64),
    toe(z)-4+(height+4+lift)*pow(Math.max(0,sin(angle)),.74),z];
  }
  patch(12,n,trim,1.16,(u,v)=>upper(length(v),u),sign<0);
  patch(10,9,high?white:base,1,(u,v)=>upper(lerp(6+26*u,80+23*u,v),u*(high?.65:.51),1.5),sign<0);
  if(cuff){
   patch(8,8,base,1,(u,v)=>upper(lerp(-76,7+26*u,v),u*.65,1.5),sign<0);
   target=cuff;
   // High leather ankle wrap, a padded lining and the wing badge.
   const wrap=(angle:number,t:number,out=0):Point=>[
    sign*(50+out+t)*sin(angle),52+t*76+8*cos(angle),-6+(59+out-2*t)*cos(angle)];
   // Overlap the heel as the ankle flexes.
   patch(16,5,trim,1,(u,v)=>wrap(u*PI,lerp(-.28,1,v)),sign<0);
   patch(13,3,base,1,(u,v)=>wrap(.58+u*(PI-.58),.39+.47*v+.07*cos(u*PI),2),sign<0);
   for(let i=0;i<3;i++)patch(9,1,trim,1,(u,v)=>
    wrap(1.24+u*(.93-i*.12),.54+i*.08+.06*v+.17*u,3),sign<0);
   patch(8,4,trim,1,(u,v)=>wrap(u*.68,.06+v*.94,3),sign<0);
   for(let i=0;i<3;i++)patch(8,2,trim,1.8,(u,v)=>wrap(u*.58,.31+i*.21+v*.105,5),sign<0);
  }
  target=foot;
  // Inset toe panel leaves a continuous dark rim at the front.
  patch(10,12,base,1,(u,v)=>{
   const z=lerp(99,172,v);
   const edge=.385+.56*pow(v,4);
   return upper(z,lerp(edge,1,u),2);
  },sign<0);
  patch(5,9,trim,.95,(u,v)=>upper(lerp(29,116,v),lerp(.49,.91,u),2.6),sign<0);
  // Curved side mark with a contrasting border.
  const mark=[[-60,.51,.51],[-28,.335,.428],[8,.208,.36],[27,.146,.319],
   [36,.135,.335],[41,.148,.376],[45,.17,.44],[48,.21,.52],
   [52,.255,.48],[55,.314,.44],[57,.36,.402],[57.5,.382,.382]];
  for(const border of [true,false])patch(4,mark.length-1,high||border?trim:base,1,(u,v)=>{
   const [z,a,b]=mark[Math.round(v*(mark.length-1))];
   return upper(z,lerp(a,b,u)+(border?(u-.5)*.078:0),border?3.6:4.7);
  },sign<0);
 }
 patch(2,n,high?base:trim,.65,(u,v)=>{
  const z=length(v);
  return [shift(z)+(2*u-1)*profile(z).width*.92,toe(z)-40,z];
 });
 // Raised padded collar around the ankle.
 target=cuff??foot;
 patch(24,8,trim,.84,(u,v)=>{
  const a=u*PI*2,t=v*PI*2;
  return [(42+9*cos(t))*sin(a),(high?126:59)+10*sin(t)+(high?8*cos(a):9*cos(a)**2),((high?51:49)+9*cos(t))*cos(a)-5];
 });
 target=foot;
 function top(x:number,z:number,lift:number):Point{
  const {width,height}=profile(z);
  const y=(height+4)*pow(1-pow(abs(x-shift(z))/width,2/.64),.74/2);
  return [x,toe(z)-4+y+lift,z];
 }
 // Tongue, flat laces and the metal lace lock.
 patch(8,10,high?trim:base,.85,(u,v)=>top((u-.5)*36,lerp(43,113,v),4),true);
 for(let i=0;i<6;i++)patch(10,4,trim,1.7,(u,v)=>{
  const x=(u-.5)*(71-i*3),z=45+i*12+v*9+(u-.5)*(i%2?4:-4);
  return top(x,z,4+4*sin(v*PI)+2*sin(PI*u));
 },true);
 if(!high)patch(4,2,0xbfc2c7,1,(u,v)=>top((u-.5)*23,105+v*9,12),true);
 for(let row=0;row<3;row++)for(let col=row-2;col<=2-row;col++){
  patch(6,1,trim,.58,(u,v)=>top(col*13+v*1.65*cos(u*2*PI),127+row*13+v*1.65*sin(u*2*PI),2.65));
 }
 function build({xyz,rgb,faces}:typeof foot,name:string){
  const geometry=new T.BufferGeometry();
  geometry.name=name;
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.setIndex(faces);geometry.computeVertexNormals();
  return geometry;
 }
 return {foot:build(foot,high?'Air Jordan':'Air Force'),cuff:cuff&&build(cuff,'Cano Air Jordan')};
}
