import {homeScales} from './parking.mjs';
// In map order. The street and the shared floor plan constrain each lot separately.
const base={cream:0xfff1da,dark:0x273239,glass:0x63949b,wood:0x945837,
 floor:0xb98960,plank:0xc5966b,rug:0x923f31,shutter:0x536369};
export const homeDesigns=[
 {...base,...homeScales[0],stucco:0xf2dbab,accent:0x317969,shutter:0x547e70},
 {...base,...homeScales[1],stucco:0xffd59d,accent:0xa44831,wood:0x744630,shutter:0xa15f44,rug:0x476259},
 {...base,...homeScales[2],stucco:0xd6bd93,accent:0x274f45,wood:0x71402a,floor:0x9f633d,plank:0xab724d,rug:0x33574e,shutter:0x36534e},
 {...base,...homeScales[3],stucco:0xfcf4de,accent:0x186c7d,glass:0x56a1aa,wood:0xb27544,floor:0xe1ceb4,plank:0xe5d3b9,rug:0x267c86,shutter:0x355963},
 {...base,...homeScales[4],stucco:0xf3edd7,accent:0x4d6891,wood:0x744032,shutter:0x425775,rug:0x355484},
 {...base,...homeScales[5],stucco:0xdad6ce,accent:0x393c47,glass:0x45616d,wood:0xad6e42,shutter:0x333940,floor:0x99734f,plank:0xa27f59,rug:0x394954},
 {...base,...homeScales[6],stucco:0xfff7e8,accent:0x125f74,wood:0xaf7149,glass:0x5aabb3,shutter:0x365960,floor:0xe1d6be,plank:0xe8ddc5,rug:0x277979}
];

type Box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll?:number)=>void;
type Block=(x:number,z:number,w:number,d:number,solid?:boolean)=>void;

// All details are baked into the same static mesh as the ground floor.
export function buildFacade(index:number,box:Box,block:Block){
 const {accent,wood,stucco,cream,glass,dark}=homeDesigns[index];
 function gable(x:number,width:number,rise:number,roof:number,siding:number){
  const run=width/2,slope=Math.atan2(rise,run),length=Math.hypot(rise,run);
  const rows=Math.ceil(rise/.12),step=rise/rows;
  for(let i=0;i<rows;i++){
   box(x,3.3+(i+.5)*step,0,width*(1-i/rows)-.06,step+.005,9.15,siding);
  }
  for(const sign of [-1,1]){
   const mid=x+sign*run/2,angle=-sign*slope;
   box(mid,3.36+rise/2,0,length+.12,.18,10.42,roof,angle);
   box(mid,3.32+rise/2,5.23,length+.17,.21,.13,wood,angle);
   for(let i=1;i<10;i++)box(x+sign*run*i/10,3.46+rise*(1-i/10),0,.08,.055,10.38,roof,angle);
  }
  box(x,3.47+rise,0,.26,.2,10.62,roof);
 }
 function canopy(x:number,width:number,depth:number,color:number){
  box(x,2.94,4.5+depth/2,width,.18,depth,color);
  box(x,2.82,4.46+depth,width,.085,.13,wood);
 }
 function post(x:number,z:number,color:number){
  box(x,1.45,z,.22,2.9,.22,color);
  box(x,.3,z,.36,.6,.36,dark);
  box(x,2.74,z,.35,.19,.34,cream);
  block(x,z,.36,.36,true);
 }
 function glazing(x:number,y:number,z:number,w:number,h:number,count:number){
  box(x,y,z,w,h,.12,dark);
  const pane=w/count;
  for(let i=0;i<count;i++){
   const u=x-w/2+pane*(i+.5);
   box(u,y,z+.07,pane-.105,h-.14,.04,glass);
   box(u,y+h*.29,z+.095,pane-.105,.045,.02,cream);
  }
 }
 function terrace(x:number,z:number,w:number){
  box(x,3.51,z-1,w,.22,2.25,cream);
  box(x,4,z,w,.74,.08,glass);
  box(x,4.41,z,w,.075,.12,dark);
  for(let i=0;i<=4;i++)box(x-w/2+i*w/4,4,z+.04,.055,.84,.065,dark);
 }
 function upper(x:number,w:number,front:number,h:number){
  box(x,3.32+h/2,(front-4.4)/2,w,h,front+4.4,stucco);
  glazing(x,3.32+h*.51,front+.06,w-.65,h-.56,Math.round(w/1.45));
  box(x,3.35+h,(front-4)/2,w+.7,.22,front+5.7,cream);
  for(const side of [-1,1])for(let i=0;i<3;i++){
   box(x+side*w/2,3.4+h*.5,-3+i*2,h*.05,h*.59,1.52,dark);
   box(x+side*(w/2+.07),3.4+h*.5,-3+i*2,.04,h*.54,1.38,glass);
  }
 }
 // Street-side return windows. The inside face sits above the sofa.
 const side=index===6?-10:-6;
 const inset=index===2?.19:.135;
 const width=index===0?1.3:index===6?3.32:2.44;
 for(const face of [-1,1]){
  const x=side+face*inset;
  box(x,1.98,1.79,.09,1.25,width,dark);
  for(const sign of [-1,1])box(x+face*.06,1.98,1.79+sign*width*.24,.055,1.08,width*.45,glass);
  box(x+face*.06,1.31,1.79,.24,.105,width+.22,wood);
 }
 if(index!==0){
  box(side-.31,2.74,1.79,.68,.1,width+.56,accent);
  for(const z of [1.79-width/2,1.79+width/2])box(side-.25,2.6,z,.38,.2,.1,wood);
 }
 switch(index){
  case 0: // Vila do Ipê: modest tiled roof and painted timber shutters.
   gable(0,12.84,1.24,0xaa5136,stucco);
   canopy(-1.3,2.36,.96,accent);
   for(const side of [-1,1])box(-4.1+side*1.52,1.63,4.68,.39,1.64,.09,accent);
   break;
  case 1: // Santa Aurora: warm masonry, stepped parapet and a shaded porch.
   box(0,3.52,0,12.3,.46,9.45,accent);
   for(let i=0;i<3;i++)box(-2.84,3.78+i*.22,4.44,6.65-i*1.5,.24,.4,stucco);
   for(let i=0;i<5;i++)box(-2.84+(i-2)*.54,3.92,4.66,.2,.2,.04,accent,Math.PI/4);
   canopy(-2.85,6.7,1.8,0xb95936);
   for(const x of [-5.94,-.17])post(x,6,cream);
   break;
  case 2: // Araucárias: steep chalet with a separate garage roof.
   gable(-2.92,6.98,3.12,0x354c46,wood);
   gable(3.55,5.93,1.28,0x354c46,accent);
   glazing(-2.8,4.52,4.61,2.25,1.26,3);
   canopy(-2.86,6.68,1.62,accent);
   for(const x of [-5.89,-.18])post(x,5.94,wood);
   for(let i=0;i<9;i++)box(-6.11,.37+i*.31,0,.09,.275,8.94,wood);
   break;
  case 4: // São Bento da Capela: blue colonial trim, veranda and balusters.
   gable(0,12.9,1.88,0xb35435,cream);
   canopy(-2.86,6.86,2.24,accent);
   for(const x of [-5.98,-2.6,-.12])post(x,6.55,cream);
   for(let i=0;i<10;i++)box(-5.78+i*.33,.56,6.55,.09,1,.1,cream);
   for(const y of [.14,1.03])box(-4.29,y,6.55,3.28,.13,.19,accent);
   block(-4.29,6.55,3.28,.2,true);
   for(let i=0;i<5;i++)box(-.96+i*.48,4.01,4.61,.27,.27,.09,accent,Math.PI/4);
   break;
  case 3: // Porto do Sol: offset volumes, high windows and a timber sun screen.
   box(0,3.48,0,12.38,.34,9.54,accent);
   upper(-2.72,6.44,4.26,1.36);
   canopy(-2.8,7,2.02,cream);
   for(let i=0;i<9;i++)box(-5.94+i*.22,1.44,6.26,.094,2.88,.24,wood);
   block(-5.06,6.26,1.94,.24,true);
   for(let i=0;i<15;i++)box(1.03+i*.34,3.84,4.51,.17,.5,.42,wood);
   break;
  case 5: // São Bento do Horizonte: cantilevered urban facade and stone portal.
   box(0,3.44,0,12.45,.28,9.8,accent);
   upper(.92,9.85,3.74,2.98);
   terrace(1.52,5.06,8.93);
   box(-5.76,3.09,4.58,.78,6.18,.26,accent);
   box(-5.02,4.89,4.21,2.24,2.68,.61,accent);
   box(-5.02,6.28,4.21,2.42,.15,.83,cream);
   for(let i=0;i<6;i++)box(-5.19+i*.21,4.92,4.54,.11,2.18,.12,wood);
   for(let i=0;i<16;i++)box(-5.76,.22+i*.38,4.74,.72,.354,.1,i%3?0x716960:0x82786d);
   for(let i=0;i<10;i++)box(-3.95+i*.22,4.95,4.19,.092,2.88,.43,wood);
   canopy(-1.35,5.36,1.64,accent);
   break;
  case 6: // Costa da Brisa: glazed wing facing the pergola and double garage.
   box(0,3.44,0,21,.3,10.4,accent);
   upper(4.94,9.75,3.52,3.18);
   terrace(5,5.24,10);
   for(let i=0;i<11;i++)box(7.42+i*.24,5.07,3.97,.105,3.06,.46,wood);
   canopy(-2.84,6.73,1.81,cream);
   break;
 }
}
