import {natureMaterial} from './nature-materials';
import * as T from 'three';
import {buildingMaterial} from './building-materials';
import {height} from './terrain';
import {floors} from './floors';
import {shoreline} from './coast';
import {coastTown} from './map-layout';
import type {Obstacle} from './obstacle';
import {jobLocations,type Workplace} from './professions';

export const inCoastalCity=(x:number,z:number)=>x>6115&&x<shoreline(z)+3&&z>-425&&z<185;

export function coastalCity(scene:T.Scene,hits:Obstacle[],workplaces:Workplace[],
 sign:(name:string,x:number,z:number,angle:number,y?:number)=>void){
 const lamps:T.Vector3[]=[];
 const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,10);
 const trunk=round.clone(),frond=cube.clone();
 const walls=cube.clone(),roof=cube.clone(),beams=cube.clone(),slab=cube.clone();
 const shade=new T.ConeGeometry(.5,1,10);
 const material=new T.MeshStandardMaterial({roughness:.84,flatShading:true});
 const temp=new T.Object3D();
 // One batch per shape and block, allowing the far end of the seafront to be culled.
 const batches=new Map<string,{geo:T.BufferGeometry;poses:T.Matrix4[];colors:T.Color[]}>();
 function part(x:number,y:number,z:number,w:number,h:number,d:number,color:number,geo:T.BufferGeometry=cube,yaw=0,tilt=0){
  if(geo===cube&&color===wood)geo=beams;
  const key=geo.id+':'+Math.round(z/130);
  let batch=batches.get(key);
  if(!batch){batch={geo,poses:[],colors:[]};batches.set(key,batch)}
  temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(0,yaw,tilt,'YXZ');temp.updateMatrix();
  batch.poses.push(temp.matrix.clone());batch.colors.push(new T.Color(color));
 }
 function solid(x:number,z:number,w:number,d:number){
  hits.push({x,z,r:Math.hypot(w,d)/2,halfX:w/2,halfZ:d/2});
 }
 const cream=0xfff0d5,teal=0x126865,glass=0x265665,wood=0x98583a;
 const paint=[0xe39868,0xf6daa3,0x82c3bb,0xe6afa6,0xfff3dd,0x80a8c4];
 function palm(x:number,z:number,h:number){
  const y=height(x,z);
  part(x,y+h/2,z,.36,h,.36,0x986b46,trunk);
  solid(x,z,.42,.42);
  for(let i=0;i<9;i++){
   const a=i*Math.PI*2/9;
   for(const side of [0,1]){
    const r=side?2.2:.74;
    part(x+Math.cos(a)*r,y+h+(side?0:.14),z-Math.sin(a)*r,1.65,.15,side?.5:.78,
     i%2?0x377747:0x609b51,frond,a,side?-.52:.29);
   }
  }
 }
 function parasol(x:number,z:number,tint:number){
  const y=height(x,z);
  part(x,y+1.18,z,.09,2.36,.09,wood,round);
  part(x,y+2.45,z,3.8,.82,3.8,tint,shade);
  part(x,y+2.07,z,3.8,.13,3.8,cream,round);solid(x,z,.2,.2);
  for(const dir of [-1,1]){
   part(x+.24,y+.18,z+dir,1.9,.23,.67,cream);
   part(x+.24,y+.31,z+dir,1.75,.05,.61,tint);
  }
 }
 // Shops and apartment balconies face the two avenues.
 function building(x:number,z:number,side:number,seed:number,floors:number){
  const y=height(x,z),h=3.5+3*floors,d=15+seed%3;
  const tint=paint[seed%paint.length],front=x+side*5.5;
  part(x,y+h/2-.18,z,11,h+.36,d,tint,walls);solid(x,z,11,d);
  part(x,y+h+.18,z,11.7,.4,d+.8,cream,slab);
  if(seed%3===0){
   for(const dz of [-1,1])part(x,y+h+1.24,z+dz*d*.25,11.85,.3,d*.55,0xb45334,roof,Math.PI/2,dz*.23);
  }else if(seed%3===1){
   part(x-2*side,y+h+.97,z,4,1.3,6,teal);
   for(const dz of [-5,5])for(const dx of [-4,4])part(x+dx,y+h+1.5,z+dz,.21,2.4,.21,wood);
   for(let j=-6;j<=6;j++)part(x,y+h+2.76,z+j,9,.28,.54,wood);
  }else{
   part(x,y+h+.45,z,7,.23,12,teal);
   part(x,y+h+.58,z,6.4,.08,11.4,0x63bdd6);
   for(const dz of [-1,1])part(x,y+h+.8,z+dz*(d/2-.1),11,.86,.21,tint);
  }
  part(front,y+1.36,z,.1,2.6,d-2,glass);
  for(let k=-2;k<=2;k++)part(front+side*.1,y+1.4,z+2.8*k,.15,2.8,.15,cream);
  for(let j=-7;j<=7;j++)part(front+side*.9,y+2.86,z+j,2,.27,1,j%2?cream:seed%2?teal:0xcf583b);
  for(let f=0;f<floors;f++){
   const base=y+3.45+f*3;
   part(x,base,z,11.6,.18,d+.42,cream,slab);
   for(const dz of [-4.9,0,4.9]){
    part(front,base+1.34,z+dz,.14,2.15,3.4,glass);
    part(front+side*.1,base+1.34,z+dz,.13,2.15,.11,cream);
    part(front+side*.74,base+.06,z+dz,1.65,.2,4,cream,slab);
    part(front+side*1.47,base+.57,z+dz,.14,.88,4,0x59919c);
    part(front+side*1.47,base+1.03,z+dz,.15,.09,4,cream);
    part(x-side*5.5,base+1.55,z+dz,.14,1.5,2.2,glass);
    for(const edge of [-1,1])part(x+dz*.68,base+1.55,z+edge*d/2,1.85,1.5,.12,glass);
   }
  }
 }
 const counters=new Map<number,Workplace['profession']>([[-235,'mail'],[-155,'guide'],[-75,'food'],[35,'taxi']]);
 let seed=0;
 for(const z of [-375,-351,-327,-303,-279,-257,-235,-211,-183,-155,-131,-75,-51,-27,-3,35,59,83,107,131]){
  const n=seed++;
  building(6135,z,1,n,n%6===3?8:1+(n*7)%5);
  if(n%3===0)palm(6143,z+6,6.4);
  if(n%4===2)sign(['POUSADA DO SOL','HOTEL BRISA','SORVETERIA','MERCADO','PADARIA'][Math.floor(n/4)],6141.8,z,Math.PI/2,height(6135,z)+3.48);
  if(z>=-55&&z<=0)continue;
  building(6170,z,1,n+3,n%4===1?5:1+n%3);
  const job=counters.get(z);
  if(job){
   const name=jobLocations[job];
   workplaces.push({x:6181,z,name:name+' · '+coastTown.name,profession:job});
   sign(name.toLocaleUpperCase('pt-BR'),6176.6,z,Math.PI/2,height(6170,z)+3.5);
  }
 }
 // Tile the promenade in short sections that follow the beach slope.
 for(let z=-400;z<160;z+=4){
  for(const x of [6143,6157,6183,6197,6201]){
   // Align the 4 m tiles with the edges of all three 8 m access roads.
   const center=z+2;
   if(x<6195?(center< -396||center>156||Math.abs(center+100)<4):Math.abs(center+20)<16)continue;
   const y=height(x,center);
   part(x,y-.08,center,4,.35,4.01,x>6195?0xebd6ac:0xc3bfae,slab);
   floors.slab(x,y+.095,center,4,4.01);
   if(x>6195)part(x,y+.104,center,.37,.026,4.01,teal);
  }
  if((z===-60||z===12||z===124||z===-216||z===-364)){
   for(let a=-4;a<=4;a++)part(6190,height(6190,z)+.13,z+a*.74,9,.025,.38,cream);
  }
  if(z> -400&&z%20===0&&Math.abs(z+20)>18&&Math.abs(z+180)>20){
   palm(6204,z,5.2+Math.sin(z));
   const y=height(6197,z);
   part(6197,y+2.45,z,.14,4.9,.14,glass,round);solid(6197,z,.18,.18);
   lamps.push(new T.Vector3(6197,y+5,z));
   part(6197,y+5,z,.65,.55,.65,cream,round);
   part(6197,y+5.35,z,.93,.25,.93,teal,shade);
   part(6203,y+.51,z+4,.85,.42,2.9,wood);solid(6203,z+4,.85,2.9);
  }
 }
 // Beach kiosks leave the bathing area and the villa entrance unobstructed.
 for(const z of [-314,-228,-125,65,113]){
  const x=6216,y=height(x,z);
  part(x,y+.12,z,9,.44,10,wood);
  floors.slab(x,y+.34,z,9,10);
  part(x,y+.86,z,4.6,1.44,5.2,teal,walls);solid(x,z,4.6,5.2);
  part(x,y+1.63,z,5.3,.18,5.8,cream);
  for(const dx of [-2,2])for(const dz of [-2,2])part(x+dx,y+2.3,z+dz,.2,2,.2,wood);
  part(x,y+4,z,10,2,10,0xcb8f47,shade);
  for(const dir of [-1,1])palm(x+3,z+dir*6,5.5);
 }
 for(let z=-388;z<150;z+=16){
  const x=shoreline(z)-15;
  parasol(x,z,paint[Math.abs(z/4)%paint.length]);
  if(z%48===-4||z%48===44)parasol(x-6,z+5,teal);
 }
 // Public square with a shallow tiled fountain, palms and a beach sign.
 const y=height(coastTown.x,coastTown.z);
 part(6170,y-.035,-32,22,.22,48,0xdecda9,slab);
 floors.slab(6170,y+.075,-32,22,48);
 part(6170,y+.28,-46,9,.56,9,cream,round);
 part(6170,y+.57,-46,8.3,.08,8.3,0x3bb7bc,round);
 part(6170,y+1,-46,1.4,1.5,1.4,teal,round);
 part(6170,y+1.78,-46,3,.33,3,cream,round);
 hits.push({x:6170,z:-46,r:4.5});
 for(const a of [-1,1])for(const z of [-50,-35,-18])palm(6170+a*8,z,5.8);
 for(const a of [-1,1])for(const z of [-43,-25]){
  const x=6170+a*7;
  part(x,y+.18,z,4,.26,9,0x77a960);
  for(let j=-3;j<=3;j++)part(x+a*1.6,y+.61,z+j,.85,1.05,.94,0x478450);
  solid(x+a*1.6,z,.85,7);
  part(x-a*1.6,y+.54,z,.85,.55,3,wood);solid(x-a*1.6,z,.85,3);
 }
 for(const z of [-32,-9])palm(6201,z,5.3);
 sign('COSTA DA BRISA',6170,-22,Math.PI/2);
 sign('PRAIA DA BRISA',6206,-191,-Math.PI/2);
 for(const {geo,poses,colors} of batches.values()){
  const mat=geo===trunk?natureMaterial('bark'):geo===frond?natureMaterial('leaves'):
   geo===walls?buildingMaterial('stucco'):geo===roof?buildingMaterial('terracotta'):
   geo===beams?buildingMaterial('timber'):geo===slab?buildingMaterial('concrete'):material;
  const mesh=new T.InstancedMesh(geo,mat,poses.length);
  poses.forEach((pose,i)=>{mesh.setMatrixAt(i,pose);mesh.setColorAt(i,colors[i])});
  mesh.castShadow=mesh.receiveShadow=true;mesh.name='Costa da Brisa';scene.add(mesh);
 }
 return lamps;
}
