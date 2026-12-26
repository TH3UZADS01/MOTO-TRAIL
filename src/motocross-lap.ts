import {interior} from './map-layout';
import {maximumLapMs,validLapTime} from './motocross-results.mjs';

type Point={x:number;z:number};
type Gate=Point&{dx:number;dz:number;index:number};
const legs=['motocross-ida','motocross-volta'].map(id=>interior.roads.find(track=>track.id===id)!);
const points=[...legs[0].points,...legs[1].points.slice(1,-1)];
// Move the timing line past the entrance junction on the existing trail.
const origin=10;
const loop=[...points.slice(origin),...points.slice(0,origin+1)];
const gateSpacing=14;
export const trackHalfWidth=legs[0].width/2+1.4;
export const motocrossGates:Gate[]=[];
let sinceGate=gateSpacing;
for(let index=0;index<loop.length-1;index++){
 const p=loop[index],q=loop[index+1];
 sinceGate+=Math.hypot(q.x-p.x,q.z-p.z);
 if(sinceGate<gateSpacing)continue;
 const previous=loop.at(index-1)!,dx=q.x-previous.x,dz=q.z-previous.z;
 const length=Math.hypot(dx,dz);
 motocrossGates.push({x:p.x,z:p.z,dx:dx/length,dz:dz/length,index});
 sinceGate=0;
}
export const motocrossStart=motocrossGates[0];

function crossing(a:Point,b:Point,gate:Gate){
 const before=(a.x-gate.x)*gate.dx+(a.z-gate.z)*gate.dz;
 const after=(b.x-gate.x)*gate.dx+(b.z-gate.z)*gate.dz;
 if(before>=0||after<0)return;
 const t=-before/(after-before);
 const x=a.x+t*(b.x-a.x)-gate.x,z=a.z+t*(b.z-a.z)-gate.z;
 if(Math.abs(x*gate.dz-z*gate.dx)<=trackHalfWidth)return t;
}

// Check the painted trail between the last and next gate, not a chord
// between checkpoints. A corner-cut invalidates the current attempt.
function insideLeg(point:Point,from:number,to:number){
 const begin=motocrossGates[from].index;
 const end=to===0?loop.length-1:motocrossGates[to].index;
 const widthSq=trackHalfWidth**2;
 for(let index=Math.max(0,begin-2);index<Math.min(loop.length-1,end+2);index++){
  const p=loop[index],q=loop[index+1],dx=q.x-p.x,dz=q.z-p.z;
  const x=point.x-p.x,z=point.z-p.z;
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz)));
  if((x-t*dx)**2+(z-t*dz)**2<=widthSq)return true;
 }
 return false;
}

export class MotocrossLap {
 private previous?:Point&{ms:number};
 private began?:number;
 private next=1;
 get active(){return this.began!==undefined}
 get checkpoint(){return this.active?(this.next||motocrossGates.length):0}
 elapsed(ms:number){return this.began===undefined?0:ms-this.began}
 reset(){this.previous=undefined;this.began=undefined;this.next=1}

 sample(position:Point,ms:number){
  const a=this.previous;
  this.previous={x:position.x,z:position.z,ms};
  if(!a)return;
  // Pauses, teleports and background tab gaps cannot clear a checkpoint.
  if(ms<a.ms||ms-a.ms>350||Math.hypot(position.x-a.x,position.z-a.z)>18){
   this.began=undefined;
   this.next=1;
   return;
  }
  if(!this.active){
   const t=crossing(a,position,motocrossStart);
   if(t!==undefined){this.began=a.ms+(ms-a.ms)*t;this.next=1}
   return;
  }
  const from=this.next===0?motocrossGates.length-1:this.next-1;
  const t=crossing(a,position,motocrossGates[this.next]);
  const midpoint={x:(a.x+position.x)/2,z:(a.z+position.z)/2};
  if(this.elapsed(ms)>maximumLapMs||!insideLeg(midpoint,from,this.next)||
   !(insideLeg(position,from,this.next)||t!==undefined&&insideLeg(position,this.next,(this.next+1)%motocrossGates.length))){
   this.began=undefined;
   this.next=1;
   return;
  }
  if(t===undefined)return;
  const at=a.ms+(ms-a.ms)*t;
  if(this.next!==0){
   this.next=(this.next+1)%motocrossGates.length;
   return;
  }
  const result=Math.round(at-this.began!);
  this.began=at;
  this.next=1;
  if(validLapTime(result))return result;
 }
}
