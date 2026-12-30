import * as T from 'three';
import type {Batch} from './interior-scenery';
import {reflectiveSign} from './reflective-sign';
import {height,roadBed} from './terrain';

type Point={x:number;z:number};
const faces=new Map<string,T.MeshBasicMaterial>();
const plane=new T.PlaneGeometry();
function paint(lines:string[],exit:string,warning:boolean){
 const key=warning?'warning':JSON.stringify([lines,exit]);
 let mat=faces.get(key);
 if(mat)return mat;
 const canvas=document.createElement('canvas');
 canvas.width=warning?608:1024;canvas.height=512;
 const c=canvas.getContext('2d')!,w=canvas.width;
 c.fillStyle=warning?'#f5f5ed':'#006047';c.fillRect(0,0,w,512);
 c.strokeStyle=c.fillStyle=warning?'#162326':'#f5faf4';
 c.lineWidth=8;c.beginPath();c.roundRect(15,15,w-30,482,20);c.stroke();
 c.textBaseline='middle';
 if(warning){
  c.textAlign='center';c.font='bold 72px Arial';
  c.fillText('OBEDEÇA À',w/2,179,w-76);c.fillText('SINALIZAÇÃO',w/2,330,w-76);
 }else{
  const end=exit?344:488;
  const arrow=(x:number,y:number,angle:number,scale:number)=>{
   c.translate(x,y);c.rotate(angle);c.beginPath();
   for(const [u,v] of [[0,-82],[60,-9],[21,-26],[21,81],[-21,81],[-21,-26],[-60,-9]])c.lineTo(u*scale,v*scale);
   c.closePath();c.fill();c.rotate(-angle);c.translate(-x,-y);
  };
  arrow(100,(end+24)/2,0,1);
  c.font='bold '+(lines.length===3?98:106)+'px Arial';
  lines.forEach((line,i)=>c.fillText(line.toLocaleUpperCase('pt-BR'),188,28+(end-24)*(i+.5)/lines.length,777));
  if(exit){
   c.fillRect(16,end,992,7);c.textAlign='right';c.font='bold 90px Arial';
   c.fillText(exit.toLocaleUpperCase('pt-BR'),845,425,794);arrow(927,421,Math.PI/4,.73);
  }
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 mat=reflectiveSign(map);faces.set(key,mat);return mat;
}

// Local +X is the approaching rider's right. The mast stays on the surveyed shoulder.
export function gantry(b:Batch,p:Point,yaw:number,offset:number,lines:string[],exit='',full=false,km?:number){
 const at=(x:number,z=0)=>({x:p.x+x*Math.cos(yaw)+z*Math.sin(yaw),z:p.z-x*Math.sin(yaw)+z*Math.cos(yaw)});
 const centre=at(-offset),level=roadBed(centre.x,centre.z)+7.1;
 const steel=0x99a5a8,dark=0x576569;
 function bar(x:number,y:number,z:number,w:number,h:number,d:number,color=steel,roll=0){
  const q=at(x,z);b.part('box',q.x,level+y,q.z,w,h,d,color,yaw,false,0,roll);
 }
 const span=full?2*offset:offset+.65;
 for(const x of full?[0,-span]:[0]){
  const q=at(x),base=height(q.x,q.z),h=level+1-base;
  b.part('pole',q.x,base+h/2,q.z,.39,h,.39,steel,yaw,true);
  bar(x,.99,0,.44,.07,.44,dark);
  bar(x,base-level+.22,0,.78,.62,.78,0xafada2);
  bar(x,base-level+.56,0,.62,.08,.62,dark);
  for(const y of [-.59,.59])bar(x,y,0,.48,.24,.49,dark);
 }
 const sections=Math.ceil(span/1.5),step=span/sections;
 for(const z of [-.18,.18]){
  for(const y of [-.59,.59])bar(-span/2,y,z,span,.105,.095);
  for(let i=0;i<sections;i++){
   bar(-(i+.5)*step,0,z,Math.hypot(step,1.18),.072,.073,steel,(i%2?1:-1)*Math.atan2(1.18,step));
   bar(-i*step,0,z,.076,1.18,.08);
  }
 }
 function panel(x:number,warning:boolean){
  const w=warning?3.45:5.8;
  bar(x,0,.32,w+.07,2.97,.145,dark);
  for(const f of [-.38,0,.38])bar(x+f*w,0,.21,.085,2.88,.12);
  const q=at(x,.402),face=new T.Mesh(plane,paint(lines,exit,warning));
  face.position.set(q.x,level,q.z);face.rotation.y=yaw;face.scale.set(w,2.9,1);
  face.userData.sharedGeometry=face.userData.sharedMaterial=true;
  face.userData.label=warning?'OBEDEÇA À SINALIZAÇÃO':[...lines,exit].filter(Boolean).join(' · ');
  b.group.add(face);
 }
 if(km!==undefined)kilometre(b,p,yaw,km,false);
 panel(-offset+2.25,false);
 if(full)panel(-offset-2.72,true);
}

export function kilometre(b:Batch,p:Point,yaw:number,km:number,standalone=true){
 const base=height(p.x,p.z);
 if(standalone)b.part('pole',p.x,base+1.35,p.z,.115,2.7,.115,0x98a3a4,yaw,true);
 const key='km'+km;
 let mat=faces.get(key);
 if(!mat){
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=256;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#124789';c.fillRect(0,0,192,256);
  c.strokeStyle=c.fillStyle='#fff';c.lineWidth=6;c.strokeRect(8,8,176,240);
  c.textAlign='center';c.font='bold 54px Arial';c.fillText('km',96,83);
  c.font='bold 118px Arial';c.fillText(String(km),96,207,154);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  mat=reflectiveSign(map);faces.set(key,mat);
 }
 for(const side of [1,-1]){
  const face=new T.Mesh(plane,mat);
  face.position.set(p.x+side*.24*Math.sin(yaw),base+2.18,p.z+side*.24*Math.cos(yaw));
  face.scale.set(.9,1.2,1);face.rotation.y=yaw+(side<0?Math.PI:0);
  face.userData.sharedGeometry=face.userData.sharedMaterial=true;
  b.group.add(face);
 }
}

export function roadTitle(name:string){
 const words=name.split(' ');
 if(words.length<2||name.length<14)return [name];
 const mid=words.findIndex((_,i)=>words.slice(0,i+1).join(' ').length>=name.length*.42);
 return [words.slice(0,mid+1).join(' '),words.slice(mid+1).join(' ')].filter(Boolean);
}
