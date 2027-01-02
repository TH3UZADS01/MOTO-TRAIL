import * as T from 'three';
import {r15Tail} from './r15-details';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {VehicleId} from './vehicles';

// Centre and tilt on the factory fender. Only bare tails need a bracket anchor.
type Mount=[y:number,z:number,tilt:number,bracket?:[number,number]];
const mounts:Record<VehicleId,Mount>={
 pop:[.538,-.827,.31],
 cub:[.488,-.961,.33],
 cg150:[.647,-.891,.24],
 sahara:[.86,-.996,.44,[.94,-.79]],
 urban:[.558,-.942,.60],
 caloi:[.35,-.892,.34,[.414,-.804]],
 gsx750:[.804,-.974,.49,[.925,-.81]],
 twister:[.637,-1.012,.566],
 r1200gs:[.84,-1.048,.34],
 xt660r:[.82,-1.078,.32],saveiro:[.42,-2.302,0],tiger660:[.67,-1.046,.48],tiger800:[.7427,-1.1569,.44],africaTwin:[.746,-1.136,.39],
 yz450f:[.929,-1.04,.35,[.98,-.94]],crf450r:[.929,-1.04,.35,[.98,-.94]],ktm450:[.882,-1.059,.35],
 biz:[.574,-.798,.50],
 r15:[.656,-1.025,.42],
  xj6:[.625,-1.103,.35],
  harley:[.489,-1.068,.12]
};

function artwork(code:string){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=424;
 const c=canvas.getContext('2d')!;
 const rect=(color:string,x:number,y:number,w:number,h:number,r=0)=>{
  c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
 };
 const dot=(color:string,x:number,y:number,r:number)=>{
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
 };
 const white='#f7fafc';
 c.beginPath();c.roundRect(0,0,512,424,19);c.clip();
 const enamel=c.createLinearGradient(0,0,120,424);
 enamel.addColorStop(0,'#d7e2e8');enamel.addColorStop(.48,white);enamel.addColorStop(1,'#dbe3e6');
 c.fillStyle=enamel;c.fillRect(0,0,512,424);
 rect('#092bac',0,0,512,67);
 c.textAlign='center';c.fillStyle=white;c.font='bold 46px Arial';
 c.fillText('B R A S I L',256,52,185);
 c.font='bold 11px Arial';c.fillText('MERCOSUL',48,58);
 for(const [x,y] of [[31,24],[45,14],[59,21],[44,36]])dot(white,x,y,2.4);
 c.beginPath();c.moveTo(13,44);c.quadraticCurveTo(50,31,81,39);c.strokeStyle='#54c775';c.lineWidth=2;c.stroke();
 rect(white,435,12,62,43,5);rect('#038443',437,14,58,39,4);
 c.fillStyle='#ffdf25';c.beginPath();c.moveTo(440,34);c.lineTo(466,17);c.lineTo(492,34);c.lineTo(466,50);c.fill();
 dot('#0d2792',466,34,10);
 c.beginPath();c.moveTo(457,31);c.quadraticCurveTo(467,31,474,38);c.strokeStyle=white;c.stroke();
 for(const x of [122,390]){
  rect('#051850',x-21,12,42,16,8);
  dot('#657079',x,21,10);dot('#eef1f3',x,19,8);rect('#4c5864',x-5,18,10,2);
 }
 c.font='900 43px Arial';c.fillStyle='#10151a';c.fillText('BR',33,405,47);
 // Individual cells keep narrow digits aligned with the letters.
 c.font='900 204px Arial, sans-serif';
 for(const [i,char] of [...code].entries()){
  const x=i<3?256+(i-1)*102:256+(i-4.5)*96,y=i<3?222:391;
  c.fillStyle='#fff';c.fillText(char,x+2,y+4,82);
  c.fillStyle='#747d84';c.fillText(char,x-2,y-2,82);
  c.fillStyle='#090e12';c.fillText(char,x,y,82);
 }
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

export function mountPlate(body:T.Group,id:VehicleId,code:string){
 const [y,z,tilt,bracket]=mounts[id];
 const frame=new T.Group();
 frame.name='Placa Mercosul';frame.position.set(0,y,z);
 // The factory lettering on the Twister is offset from the chassis centre.
 if(id==='twister')frame.position.x=.0054;
 frame.rotation.set(-tilt,Math.PI,0,'YXZ');
 const metal=new T.MeshStandardMaterial({color:0x252b30,roughness:.51,metalness:.36});
 frame.add(new T.Mesh(new RoundedBoxGeometry(.211,.175,.014,2,.007),metal));
 if(id==='r15')r15Tail(body,frame);
 if(bracket){
  const from=new T.Vector3(0,...bracket);
  const to=new T.Vector3(0,.047,-.014).applyQuaternion(frame.quaternion).add(frame.position);
  const support=new T.Mesh(new T.BoxGeometry(.068,.024,from.distanceTo(to)+.035),metal);
  support.name='Suporte da placa';
  support.position.lerpVectors(from,to,.5);
  support.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),to.sub(from).normalize());
  frame.attach(support);
 }
 const face=new T.MeshStandardMaterial({roughness:.44,alphaTest:.5});
 const panel=new T.Mesh(new T.PlaneGeometry(.202,.167),face);
 panel.position.z=.0076;frame.add(panel);
 body.add(frame);
 // The Africa Twin comes with a wide rectangular registration panel.
 if(id==='africaTwin')frame.scale.x=1.4;
 if(id==='saveiro')frame.scale.set(1.96,.73,1);
 function setPlate(next:string){
  if(next===frame.userData.code)return;
  frame.userData.code=next;
  if(typeof document==='undefined')return;
  face.map?.dispose();
  face.map=artwork(next);face.emissiveMap=face.map;
  face.emissive.setScalar(.14);face.needsUpdate=true;
 }
 setPlate(code);
 return {frame,panel,setPlate,get code():string{return frame.userData.code}};
}
