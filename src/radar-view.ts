import * as T from 'three';
import {activeRadar,approaching,speedLimit,type Radar} from './radars';
import {ground,nearestTravelRoute} from './terrain';
import type {VehicleId} from './vehicles';

function board(limit:number){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=256;
 const c=canvas.getContext('2d')!;
 c.fillStyle='#fff';c.fillRect(0,0,256,256);
 c.strokeStyle='#dc2025';c.lineWidth=23;c.beginPath();c.arc(128,128,115,0,Math.PI*2);c.stroke();
 c.fillStyle='#151b20';c.textAlign='center';c.font='900 98px Arial';c.fillText(String(limit),128,150,183);
 c.font='bold 32px Arial';c.fillText('km/h',128,193);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshBasicMaterial({map});
}
export function radarView(scene:T.Scene,radars:Radar[]){
 const boards=new Map<number,T.MeshBasicMaterial>();
 const disc=new T.CircleGeometry(.64,32),box=new T.BoxGeometry();
 const steel=new T.MeshStandardMaterial({color:0x858988}),dark=new T.MeshStandardMaterial({color:0x192633});
 const yellow=new T.MeshStandardMaterial({color:0xffbf18});
 const models=radars.map(r=>{
  const group=new T.Group();scene.add(group);group.visible=false;
  function part(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
   const mesh=new T.Mesh(box,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);group.add(mesh);return mesh;
  }
  const side=r.track.width/2+.85,x=r.x-r.dz*side,z=r.z+r.dx*side;
  const y=ground(x,z),angle=Math.atan2(r.dx,r.dz),h=r.mobile?1.2:3.1;
  part(x,y+h/2,z,.12,h,.12,steel);
  part(x,y+h,z,.54,.75,.46,yellow).rotation.y=angle;
  for(const sign of [-1,1]){
   part(x+sign*r.dx*.24,y+h,z+sign*r.dz*.24,.38,.49,.05,dark).rotation.y=angle;
   if(r.mobile)continue;
   const points=r.track.points;
   let i=r.index;
   while(points[i+sign]&&Math.hypot(points[i].x-r.x,points[i].z-r.z)<(r.limit===40?45:100))i+=sign;
   const p=points[i],q=points[i-sign],a=Math.atan2(p.x-q.x,p.z-q.z);
   const sx=p.x+Math.cos(a)*side,sz=p.z-Math.sin(a)*side,sy=ground(sx,sz);
   part(sx,sy+1.15,sz,.085,2.3,.085,steel);
   if(!boards.has(r.limit))boards.set(r.limit,board(r.limit));
   const face=new T.Mesh(disc,boards.get(r.limit));face.position.set(sx,sy+2.35,sz);face.rotation.y=a;group.add(face);
  }
  return group;
 });
 const badge=document.createElement('div');badge.className='radar-hud';badge.hidden=true;
 const sign=document.createElement('b'),warning=document.createElement('div');
 badge.append(sign,warning);document.querySelector('.speed')!.prepend(badge);
 return (route:ReturnType<typeof nearestTravelRoute>,ride:{x:number;z:number;speed:number;heading:number;spec:{id:VehicleId}},driver:boolean,day:number)=>{
  let ahead:Radar|undefined;
  for(const [i,r] of radars.entries()){
   const near=Math.abs(r.x-ride.x)<420&&Math.abs(r.z-ride.z)<420&&activeRadar(r,day);
   models[i].visible=near;
   if(near&&r.track.id===route.track.id&&approaching(r,ride,ride.heading,ride.spec.id))ahead=r;
  }
  const limit=speedLimit(route.track);
  badge.hidden=!driver||!limit||route.distance>route.track.width/2;
  if(badge.hidden)return;
  sign.textContent=String(limit);
  sign.classList.toggle('over',Math.abs(ride.speed)*3.6>limit!);
  warning.textContent=ahead?'Radar '+(ahead.mobile?'móvel':'fixo')+' · '+Math.round(Math.hypot(ride.x-ahead.x,ride.z-ahead.z))+' m':'';
 };
}
