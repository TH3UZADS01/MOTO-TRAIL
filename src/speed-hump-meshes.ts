import * as T from 'three';
import {roadBed} from './terrain';
import {HUMP_HALF_LENGTH} from './speed-hump-profile.mjs';
import {speedHumpRelief,speedHumps,type SpeedHump} from './speed-humps';

function signMaterial(advance:boolean){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.beginPath();ctx.moveTo(64,3);ctx.lineTo(125,64);ctx.lineTo(64,125);ctx.lineTo(3,64);ctx.closePath();
 ctx.fillStyle='#ffc627';ctx.fill();
 ctx.strokeStyle='#231b10';ctx.lineWidth=4;ctx.stroke();
 ctx.fillStyle='#231b10';ctx.beginPath();ctx.moveTo(25,66);ctx.lineTo(44,66);
 ctx.quadraticCurveTo(64,40,84,66);ctx.lineTo(103,66);ctx.lineTo(103,73);ctx.lineTo(25,73);ctx.closePath();ctx.fill();
 if(advance){
  ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText('A 150 m',64,89);
 }else{
  ctx.translate(64,88);ctx.rotate(Math.PI/4);ctx.fillRect(-2,-8,4,12);
  ctx.beginPath();ctx.moveTo(-6,1);ctx.lineTo(0,9);ctx.lineTo(6,1);ctx.fill();
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshBasicMaterial({map,transparent:true,alphaTest:.5});
}

function humpGeometry(hump:SpeedHump){
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 const dark=new T.Color(0x313330),yellow=new T.Color(0xfbc339);
 const columns=Math.ceil(hump.width/.62),rows=14;
 const s=Math.sin(hump.angle),c=Math.cos(hump.angle);
 const surfaceOffset=hump.road==='main'||hump.road==='north'?.078:.105;
 for(let column=0;column<columns;column++)for(let row=0;row<rows;row++){
  const start=positions.length/3;
  const color=column%2===1&&row>0&&row<rows-1?yellow:dark;
  for(const j of [row,row+1])for(const i of [column,column+1]){
   const side=(i/columns-.5)*hump.width,along=(2*j/rows-1)*HUMP_HALF_LENGTH;
   const x=hump.x+side*c+along*s,z=hump.z-side*s+along*c;
   positions.push(x,roadBed(x,z)+surfaceOffset+speedHumpRelief(x,z),z);
   colors.push(color.r,color.g,color.b);
  }
  indices.push(start,start+2,start+1,start+1,start+2,start+3);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 return geometry;
}

export function speedHumpMeshes(){
 const cells=new Map<string,((group:T.Group)=>void)[]>();
 const asphalt=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
 const pole=new T.MeshStandardMaterial({color:0x8f9490,roughness:.82});
 const signs=new Map<boolean,T.MeshBasicMaterial>();
 function add(x:number,z:number,build:(group:T.Group)=>void){
  const key=Math.round(x/256)+','+Math.round(z/256);
  const items=cells.get(key)??[];items.push(build);cells.set(key,items);
 }
 function mesh(group:T.Group,geometry:T.BufferGeometry,material:T.Material,name:string){
  const object=new T.Mesh(geometry,material);
  object.name=name;object.userData.sharedMaterial=true;object.receiveShadow=true;group.add(object);
  return object;
 }
 for(const hump of speedHumps){
  add(hump.x,hump.z,group=>mesh(group,humpGeometry(hump),asphalt,'Lombada'));
  for(const sign of hump.signs)add(sign.x,sign.z,group=>{
   let material=signs.get(sign.advance);
   if(!material){material=signMaterial(sign.advance);signs.set(sign.advance,material)}
   const y=roadBed(sign.x,sign.z);
   const board=mesh(group,new T.PlaneGeometry(1.32,1.32),material,sign.advance?'Lombada · A 150 m':'Lombada · indicação');
   board.position.set(sign.x,y+2.2,sign.z);board.rotation.y=sign.angle;
   const post=mesh(group,new T.CylinderGeometry(.045,.045,2.25,6),pole,'Poste de sinalização');
   post.position.set(sign.x-Math.sin(sign.angle)*.05,y+1.125,sign.z-Math.cos(sign.angle)*.05);
  });
 }
 return (gx:number,gz:number,group:T.Group)=>{for(const build of cells.get(gx+','+gz)??[])build(group)};
}
