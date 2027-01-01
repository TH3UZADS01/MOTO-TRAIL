import {addShrubs,shrubPose} from './shrubs';
import {addRocks} from './rocks';
import {addCacti} from './cactus';
import {IpeBatch} from './ipe';
import {BroadleafBatch} from './broadleaf';
import {addGroves,type TreePose} from './tree-lod';
import {gantry,roadTitle} from './road-gantry';
import {leafGeometry} from './landscape-life';
import {keepTree,keepWildDetail,detailVerge,cropRoads} from './biomes';
import {regionalScenery,bandstand,marketHall,ironCrossing} from './regional-scenery';
import {natureMaterial} from './nature-materials';
import {buildingMaterial,pyramidRoof,type Finish} from './building-materials';
import {school,schoolDoor,schoolBuilding,lane,cones,path as course,edge,boundaries,edgeCones,boardStart,boardEnd,boardHalf,finish,straightX,start} from './driving-school';
import * as T from 'three';
import {interior,stations,tracks,river,riverBedWidth} from './map-layout';
import {besideTrack,dam,town,inSaoBento,forestFord,streamSection,footbridge,mossWall,type InteriorSite} from './alem-da-rodovia';
import {basins,reservoir,tailwater,shoreDistance,shoreline,ford,fordSection,railSpan} from './interior-terrain';
import {flowingDrops} from './waterfall';
import {height,routes,nearRoute,deepWater,nearest,nearestRoute,roadBed,terrainPatch,pavementLift} from './terrain';
import {floors} from './floors';
import {crossings,eastBridge,reservoirBridge,onReservoirBridge} from './reservoir-bridge';
import {surfaceMaterial,worldUV} from './graphics';
import type {Obstacle} from './obstacle';

type Shape='litter'|'octagon'|'flower'|'crop'|'sunflower'|Finish|'trunk'|'cut'|'moss'|'lamp'|'box'|'roof'|'stone'|'pole'|'crown'|'log';
type Geo={x:number;z:number};
type Draw=(b:Batch)=>void;
const cell=(x:number,z:number)=>Math.round(x/256)+','+Math.round(z/256);
const palettes=[0xe6c591,0x8dc9bb,0xf1d9b0,0xdf9073,0x81b6d2,0xada1d7];
const tile=[0xc75239,0x9f4638,0xc96940,0xb4433c];
const windSites=[{x:-24510,z:-12240},{x:-24670,z:-12234},{x:-24830,z:-12240},{x:-24590,z:-12000},{x:-24750,z:-12000}];
const cascadeBank={x:-13729,z:-11648,angle:1.96};
const wood=0x79523a,iron=0x696d63;
// One shared patch per crop. The local X axis runs across the field.
// Each instance spans two survey intervals, so bends follow the road grade.
function cropPatch(flower=false){
 const position:number[]=[],colors:number[]=[];
 function triangle(a:number[],b:number[],c:number[],tone:number){
  position.push(...a,...b,...c);
  const color=new T.Color(tone);
  for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
 }
 for(let row=0;row<4;row++){
  const z=(row-1.5)/4;
  for(let i=0;i<8;i++){
   const x=(i-3.5)/8+.015*Math.sin(row+i*3),h=.86+.13*Math.sin(row*12+i*5);
   const stem=[x,h,z],base=[x-.055,-.19,z],root=[x+.055,-.19,z];
   triangle(base,root,stem,0xb5c470);
   if((row+i)%2)triangle(base,[x+.08,h*.76,z+.073],[x,h*.32,z],0x82974b);
   else triangle(root,[x-.08,h*.84,z-.067],[x,h*.24,z],0xabb957);
   if(flower&&(row+i)%2===0){
    const left=[x-.023,h,z],right=[x+.023,h,z];
    // A hexagon keeps the yellow silhouette with four faces.
    const a=[x-.013,h+.105,z+.01],b=[x+.013,h+.105,z+.01];
    const c=[x+.013,h-.105,z-.01],d=[x-.013,h-.105,z-.01];
    triangle(left,a,b,0xffce28);triangle(left,b,right,0xffbd22);
    triangle(left,right,c,0xffbd22);triangle(left,c,d,0xfba718);
    for(const d of [-.001,.001])for(const s of [-1,1])
     triangle([x-.01,h,z+d],[x+.01,h,z+d],[x,h+s*.065,z+d+s*.006],0x773b16);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.computeVertexNormals();return g;
}
const leaves=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const primitives={
 litter:leafGeometry(10),
 octagon:new T.ConeGeometry(.5,1,8),flower:new T.IcosahedronGeometry(1,0),
 crop:cropPatch(),sunflower:cropPatch(true),
 log:new T.CylinderGeometry(.5,.5,1,10).rotateZ(Math.PI/2),
 box:new T.BoxGeometry(),roof:pyramidRoof(.71,1).rotateY(Math.PI/4),
 pole:new T.CylinderGeometry(.5,.55,1,8),crown:new T.IcosahedronGeometry(1,0)
};
const shapes:Record<Exclude<Shape,'stone'|'moss'>,T.BufferGeometry>={...primitives,trunk:primitives.pole,cut:primitives.log,lamp:primitives.crown,
 stucco:primitives.box,terracotta:primitives.box,timber:primitives.box,concrete:primitives.box,enamel:primitives.box};
const standard=new T.MeshStandardMaterial({roughness:.95,flatShading:true});
const signs=new Map<string,T.MeshBasicMaterial>(),board=new T.PlaneGeometry();
function lettering(text:string){
 let mat=signs.get(text);
 if(!mat){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
  const c=canvas.getContext('2d')!;c.fillStyle='#294e47';c.fillRect(0,0,512,96);
  c.strokeStyle='#e9cf94';c.lineWidth=3;c.strokeRect(6,6,500,84);
  c.fillStyle='#fff4d5';c.font='bold 42px sans-serif';c.textAlign='center';c.fillText(text,256,62,478);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  mat=new T.MeshBasicMaterial({map});signs.set(text,mat);
 }
 return mat;
}
export class Batch{
 shrubs:TreePose[]=[];
 cacti:TreePose[]=[];
 ipes:TreePose[]=[];
 trees:TreePose[]=[];
 parts=new Map<Shape,{matrix:T.Matrix4;color:number}[]>();
 constructor(public group:T.Group,public hits:Obstacle[],public details=group){}
 part(type:Shape,x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,solid=false,tilt=0,roll=0){
  if(type==='box'&&color===wood)type='timber';
  const q=new T.Quaternion().setFromEuler((type==='log'||type==='cut')?new T.Euler(0,yaw,tilt,'YXZ'):new T.Euler(tilt,yaw,roll,'YXZ'));
  const list=this.parts.get(type)??[];
  list.push({matrix:new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)),color});
  this.parts.set(type,list);
  if(solid){
   const scale=type==='stone'||type==='moss'?1:.5;
   this.collider(x,y,z,w*scale,h*scale,d*scale,yaw);
  }
 }
 collider(x:number,y:number,z:number,halfX:number,halfY:number,halfZ:number,angle:number){
  this.hits.push({x,z,r:Math.hypot(halfX,halfZ),angle,halfX,halfZ,floor:y-halfY-.3,roof:y+halfY+.1});
 }
 board(text:string,x:number,y:number,z:number,w:number,yaw:number,h=w*.1875){
  const m=new T.Mesh(board,lettering(text));m.position.set(x,y,z);m.scale.set(w,h,1);m.rotation.y=yaw;
  m.userData.label=text;
  m.userData.sharedMaterial=m.userData.sharedGeometry=true;this.details.add(m);
 }
 *finish(){
  addShrubs(this.group,this.shrubs);
  addCacti(this.group,this.cacti);
  addGroves(this.group,this.ipes,IpeBatch);
  addGroves(this.group,this.trees,BroadleafBatch);
  if(this.shrubs.length||this.cacti.length||this.ipes.length||this.trees.length)yield;
  for(const [shape,list] of this.parts){
   if(shape==='stone'||shape==='moss'){
    addRocks(this.group,list,shape==='moss');
    yield;
    continue;
   }
   const field=shape==='crop'||shape==='sunflower';
   const material=field?leaves:shape==='trunk'||shape==='log'?natureMaterial('bark'):
    shape==='cut'?natureMaterial('rings'):shape==='crown'?natureMaterial('leaves'):
    shape==='roof'?buildingMaterial('terracotta'):
    shape==='box'||shape==='lamp'||shape==='pole'||shape==='flower'||shape==='litter'||shape==='octagon'?standard:buildingMaterial(shape);
   const mesh=new T.InstancedMesh(shapes[shape],material,list.length);
   const color=new T.Color();
   for(let i=0;i<list.length;i++){
    mesh.setMatrixAt(i,list[i].matrix);mesh.setColorAt(i,color.setHex(list[i].color));
    if(i%128===127)yield;
   }
   mesh.castShadow=!field;mesh.receiveShadow=true;mesh.computeBoundingSphere();
   this.group.add(mesh);yield;
  }
 }
}
function local(p:Geo,yaw:number,dx:number,dz:number){
 return {x:p.x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z:p.z-dx*Math.sin(yaw)+dz*Math.cos(yaw)};
}
function building(b:Batch,p:Geo,yaw:number,w:number,h:number,d:number,variant:number,title='',warehouse=false){
 const y=height(p.x,p.z),wall=palettes[variant%palettes.length];
 const part=(dx:number,dy:number,dz:number,sx:number,sy:number,sz:number,color:number,solid=false,tilt=0,shape:Shape='box')=>{
  const q=local(p,yaw,dx,dz);b.part(shape,q.x,y+dy,q.z,sx,sy,sz,color,yaw,solid,tilt);
 };
 part(0,h/2-.35,0,w,h+.7,d,warehouse?0xc4b49a:wall,true,0,warehouse?'concrete':'stucco');
 const pitched=warehouse||title==='ESTAÇÃO'||!title&&variant%4!==0;
 if(pitched){for(const side of [-1,1])part(0,h+d*.065,side*d*.25,w+1,.3,d*.54+.5,warehouse?0x878b80:tile[variant%4],false,side*.25,warehouse?'enamel':'terracotta')}
 else{part(0,h+.15,0,w+.6,.4,d+.7,0xe6d9bb,false,0,'concrete');part(0,h-.4,d/2+.12,w+.2,.72,.32,tile[variant%4])}
 const face=d/2+.09;
 part(0,1.22,face,warehouse?w*.55:title?w*.37:1.05,2.44,.15,warehouse?0x778984:0x536760);
 for(const side of [-1,1])for(let floor=0;floor<Math.floor(h/2.8);floor++){
  if(title&&floor===1)continue;
  const frame=Math.min(2.5,w*.21),level=1.9+floor*2.8;
  part(side*w*.34,level,face,frame+.26,1.44,.16,0xf0deb9);
  part(side*w*.34,level,face+.04,frame,1.18,.18,0x42636b);
  part(side*w*.34,level-.64,face+.14,frame+.38,.16,.36,0xdcccb1);
 }
 if(!warehouse)part(0,.3,face,w,.56,.14,tile[variant%4]);
 part(0,.3,face+.09,warehouse?w*.55:title?w*.37:1.05,.6,.1,warehouse?0x778984:0x536760);
 if(title){
  part(0,2.9,face+1,w+.4,.22,2.2,variant%2?0x3d8278:0xad6949);
  const bw=Math.min(w*.9,11),bh=Math.min(bw*.1875,h-3.48,1.56);
  const pos=local(p,yaw,0,face+.36);
  b.board(title,pos.x,y+3.09+bh/2,pos.z,bw,yaw,bh);
 }
}
// Keep the original trunk hitboxes independent of the visual level.
function greenTree(b:Batch,p:Geo,y:number,scale:number,angle:number,width=1){
 if(!keepTree(p.x,p.z))return false;
 b.trees.push({x:p.x,z:p.z,y,scale:scale*width,stretch:1/width,angle,color:0xffffff});
 return true;
}
function tree(b:Batch,p:Geo,s=1){
 const y=height(p.x,p.z);
 if(!greenTree(b,p,y,.79*s,p.x*.73+p.z*.41,1.2))return;
 b.collider(p.x,y+1.8*s,p.z,.225*s,1.9*s,.225*s,0);
}
function shelter(b:Batch,p:Geo,yaw:number,s=1,roof=true){
 const y=height(p.x,p.z);
 for(const dx of [-2.7,2.7])for(const dz of [-2,2]){
  const q=local(p,yaw,dx*s,dz*s);b.part('box',q.x,y+1.55*s,q.z,.19*s,3.1*s,.19*s,wood,yaw,true);
 }
 if(roof)b.part('roof',p.x,y+3.75*s,p.z,7*s,1.7*s,5.7*s,0xb26843,yaw);
 b.part('box',p.x,y+.48*s,p.z,3.8*s,.65*s,.78*s,wood,yaw,true);
}
function signpost(b:Batch,p:Geo,yaw:number,text:string,w=5,both=true){
 const y=height(p.x,p.z);
 const pole=2.65-w*.1875/2;
 b.part('pole',p.x,y+pole/2,p.z,.15,pole,.15,wood,0,true);
 b.part('box',p.x,y+2.65,p.z,w,w*.1875,.08,iron,yaw);
 for(const side of both?[0,Math.PI]:[0]){
  const face=local(p,yaw+side,0,.052);b.board(text,face.x,y+2.65,face.z,w,yaw+side);
 }
}

// Plan supports once, even when the visible city blocks stream out and back in.
function paving(q:Geo,w:number,d:number,top:number,t:number,color:number,yaw=0):Draw{
 const y=height(q.x,q.z)+top;
 floors.slab(q.x,y,q.z,w,d,yaw);
 return b=>b.part('box',q.x,y-t/2,q.z,w,t,d,color,yaw);
}
function squarePaving(plaza:Geo):Draw{
 const at=(x:number,z:number)=>local(plaza,0,x,z);
 const tiles:Draw[]=[];
 const pave=(dx:number,dz:number,w:number,d:number,top:number,color:number)=>{
  tiles.push(paving(at(dx,dz),w,d,top,.28,color));
 };
 // Two open paths connect the corner to the freight marker and church door.
 for(let i=-5;i<3;i++)for(let j=-5;j<5;j++)pave(i*4+2,j*4+2,4.02,4.02,.09,(i+j)%2?0xcdbda6:0xc0ad91);
 for(let i=-6;i<=1;i++){
  pave(i*4+2,0,4.02,5,.13,0xe0ceb1);
  pave(0,i*4+2,5,4.02,.135,0xe0ceb1);
 }
 for(const side of [-1,1]){
  for(let i=-6;i<=1;i++){
   pave(i*4+2,side*2.67,4,.28,.14,0x9f6247);
   pave(side*2.67,i*4+2,.28,4,.14,0x9f6247);
  }
 }
 return b=>{for(const tile of tiles)tile(b)};
}
function townSquare(b:Batch,plaza:Geo){
 const at=(x:number,z:number)=>local(plaza,0,x,z);
 for(const side of [-1,1]){
  for(const x of [-15,3]){
   const p=at(x,side*12),y=height(p.x,p.z);
   tree(b,p,x<0?1.22:1);
   b.part('box',p.x,y+.3,p.z,6.6,.55,5.2,0xe0d2b4,0,true);
   b.part('box',p.x,y+.58,p.z,6,.12,4.65,0x739043);
   for(let j=0;j<8;j++){
    const q=at(x-2.5+j*.72,side*10.35);
    b.shrubs.push(shrubPose(q.x,y+.61,q.z,1.18,.6,j));
    b.part('crown',q.x,y+1.19,q.z,.23,.18,.24,j%2?0xf0ae35:0xdb6445,j);
   }
   const seat=at(x,side*8);
   b.part('box',seat.x,y+.62,seat.z,3.5,.19,.69,wood,0,true);
   b.part('box',seat.x,y+1,seat.z+side*.33,3.5,.51,.13,wood);
   for(const j of [-1.35,1.35])b.part('box',seat.x+j,y+.32,seat.z,.18,.51,.57,iron);
  }
  const lamp=at(-19,side*5.3),y=height(lamp.x,lamp.z);
  b.part('pole',lamp.x,y+.5,lamp.z,.58,.95,.58,0x44483e,0,true);
  b.part('pole',lamp.x,y+2.55,lamp.z,.18,4.55,.18,0x44483e);
  b.part('lamp',lamp.x,y+4.97,lamp.z,.48,.62,.48,0xffe6ad);
  b.part('roof',lamp.x,y+5.61,lamp.z,1,.45,1,0x434c42);
 }
 shelter(b,at(-6,-12),0,1.32,false);
 bandstand(b,at(-6,-12));
 const p=at(21,0),y=height(p.x,p.z),cream=0xffedc0,ochre=0xd49738;
 const face=(x:number,h:number,z:number,w:number,t:number,d:number,c:number,solid=false)=>
  b.part('box',p.x+x,y+h,p.z+z,w,t,d,c,0,solid);
 face(0,3.3,0,23,8,13,cream,true);
 for(const side of [-1,1]){
  b.part('box',p.x,y+8.55,p.z+side*3.25,24,.37,7.32,0xad5332,0,false,side*.37);
  face(-10,8.9,side*5.4,3.6,17.8,3.3,cream,true);
  for(const h of [1,7.1,11.5,17.7])face(-10,h,side*5.4,3.92,.42,3.72,ochre);
  for(const h of [4.2,9.4,15.1]){
   face(-11.86,h,side*5.4,.16,2.52,1.76,ochre);
   face(-11.96,h,side*5.4,.14,2.14,1.28,0x37342f);
  }
  for(const x of [-6,-1,4,9])face(x,3.65,side*6.53,1.8,3.5,.2,0x4c7171);
  b.part('roof',p.x-10,y+20.1,p.z+side*5.4,4.6,5.1,4.6,0xb87240);
  face(-10,23,side*5.4,.26,2.7,.26,wood);face(-10,23.5,side*5.4,.26,.24,1.45,wood);
 }
 for(let i=0;i<10;i++)face(-11.56,7.42+i*.24,0,.42,.26,8-i*.8,cream);
 face(-11.62,7.12,0,.35,.31,8,ochre);
 face(-11.67,2,0,.36,4.4,3.45,ochre);
 face(-11.9,2,0,.2,3.95,2.85,0x684333);
 for(const side of [-1,1])face(-12.03,2,side*.72,.08,3.44,1.1,0x895439);
 b.part('pole',p.x-11.8,y+5.72,p.z,2,.41,2,ochre,Math.PI/2,false,Math.PI/2);
 b.part('pole',p.x-12,y+5.72,p.z,1.45,.28,1.45,0x374e55,Math.PI/2,false,Math.PI/2);
 face(-12.2,5.72,0,.1,1.4,.13,cream);face(-12.2,5.72,0,.1,.13,1.4,cream);
 face(-11.5,10.27,0,.17,2.2,.16,wood);face(-11.5,10.66,0,.17,.18,1.16,wood);
 for(let i=0;i<3;i++)face(-12.8+i*.55,.09+i*.13,0,.62,.32,6-i*.5,0xc9bda8);
}

export function interiorScenery(){
 type CellDraw=(b:Batch,near:Batch)=>void;
 const cells=new Map<string,CellDraw[]>(),reserved=new Map<string,(Geo&{r:number})[]>();
 const dealers:{name:string;x:number;z:number}[]=[],markets:typeof dealers=[],townStops:typeof dealers=[],lamps:T.Vector3[]=[];
 function add(p:Geo,draw:CellDraw,r=0){
  const key=cell(p.x,p.z),list=cells.get(key)??[];list.push(draw);cells.set(key,list);
  if(!r)return;
  for(let gx=Math.round((p.x-r)/256);gx<=Math.round((p.x+r)/256);gx++)for(let gz=Math.round((p.z-r)/256);gz<=Math.round((p.z+r)/256);gz++){
   const k=gx+','+gz,entries=reserved.get(k)??[];entries.push({...p,r});reserved.set(k,entries);
  }
 }
 function clear(x:number,z:number){
  if(onReservoirBridge(x,z))return false;
  if(Math.abs(x-dam.x)<dam.halfLength+5&&Math.abs(z-dam.z)<42)return false;
  return !(reserved.get(cell(x,z))??[]).some(p=>(x-p.x)**2+(z-p.z)**2<p.r*p.r);
 }
 const plaza=interior.sites[0];
 const emptyLot=(p:Geo,r:number)=>!nearRoute(p.x,p.z,r+5)&&clear(p.x,p.z)&&!stations.some(s=>Math.abs(s.x-p.x)<50&&Math.abs(s.z-p.z)<50);
 const tiles=squarePaving(plaza);
 add(plaza,b=>{tiles(b);townSquare(b,plaza)},55);
 // Keep the entrance open to Avenida São Bento. Match the terrain's slope
 // with short sections so the training track follows the wheel contacts.
 for(let z=-14;z<=98;z+=28)add(lane(0,z),()=>{},34);
 let schoolIndexed=false;
 add(lane(0,40),b=>{
  building(b,schoolBuilding,Math.PI,18,5,10,0,'DETRAN');
  b.board('PROVAS E TREINOS',schoolDoor.x,height(schoolDoor.x,schoolDoor.z)+2.55,schoolDoor.z+1.7,4.4,Math.PI,.48);
  const part=(x:number,z:number,w:number,d:number,color:number,lift=.08,yaw=0)=>{
   const p=lane(x,z);
   b.part('box',p.x,height(p.x,p.z)+lift-.055,p.z,w,.11,d,color,yaw);
  };
  const pavement=new T.PlaneGeometry(48,144,12,36);
  pavement.rotateX(-Math.PI/2);pavement.translate(school.x,0,school.z+40);
  const pos=pavement.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,height(pos.getX(i),pos.getZ(i))+.045);
  pavement.computeVertexNormals();worldUV(pavement,4);
  const pad=new T.Mesh(pavement,surfaceMaterial('asphalt',0x969d91));pad.receiveShadow=true;b.group.add(pad);
  const vertices:number[]=[],indices:number[]=[];
  for(const [i,p] of course.entries()){
   for(const side of [-1,1]){
    const q=edge(p,side);
    vertices.push(q.x,height(q.x,q.z)+.069,q.z);
   }
   const k=2*i;
   if(i)indices.push(k-2,k,k-1,k,k+1,k-1);
  }
  const ribbon=new T.BufferGeometry();
  ribbon.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  ribbon.setIndex(indices);ribbon.computeVertexNormals();worldUV(ribbon,4);
  if(!schoolIndexed){floors.mesh(pavement);floors.mesh(ribbon);schoolIndexed=true}
  const strip=new T.Mesh(ribbon,surfaceMaterial('asphalt',0x353939));strip.receiveShadow=true;b.group.add(strip);
  for(const {a,b:end} of boundaries){
   const dx=end.x-a.x,dz=end.z-a.z,n=Math.ceil(Math.hypot(dx,dz)/2);
   for(let i=0;i<n;i++)part(a.x-school.x+dx*(i+.5)/n,a.z-school.z+dz*(i+.5)/n,
    .18,Math.hypot(dx,dz)/n+.04,0xffffff,.09,Math.atan2(dx,dz));
  }
  const arch=start.x+4;
  b.board('AUTOESCOLA',arch,height(arch,start.z)+3.6,start.z,8,-Math.PI/2);
  for(const side of [-1,1])b.part('pole',arch,height(arch,start.z)+1.8,start.z+side*4,.12,3.6,.12,iron);
  for(const c of [...cones,...edgeCones]){
   const y=height(c.x,c.z);
   for(let i=0;i<5;i++)b.part('box',c.x,y+.15+i*.14,c.z,.52-i*.09,.14,.52-i*.09,i%2?0xfff6de:0xff6b16);
  }
  for(let i=4;i<course.length-2;i+=8){
   const p=course[i],x=p.x-school.x,z=p.z-school.z;
   if(Math.abs(x-straightX)<1&&z>=boardEnd&&z<=boardStart)continue;
   part(x,z,.14,1.5,0xfff7d6,.104,p.heading);
   for(const side of [-1,1]){
    const yaw=p.heading+side*.68;
    part(x+.75*Math.sin(p.heading)-.32*Math.sin(yaw),z+.75*Math.cos(p.heading)-.32*Math.cos(yaw),.15,.7,0xfff7d6,.105,yaw);
   }
  }
  for(let z=boardEnd+.5;z<boardStart;z++){
   part(straightX,z,boardHalf*2,1,0x18191a,.12);
   for(const side of [-1,1])part(straightX+side*.4,z,.24,1,0xffffff,.14,side*.95);
  }
  part(straightX,finish,4.5,.5,0xffffff,.105);
  const stop=lane(straightX-4,finish);
  b.board('PARE',stop.x,height(stop.x,stop.z)+1.9,stop.z,3,0,1);
  b.part('pole',stop.x,height(stop.x,stop.z)+.9,stop.z,.1,1.8,.1,iron);
 });
 // Reserve the east side of Avenida do Agreste for the player's west-facing home.
 const avenue=interior.columns[2];
 const curb=nearest(town.x,plaza.z+75,avenue.points);
 const cityHome={x:curb.x+14,z:curb.z,name:plaza.name};
 floors.slab(cityHome.x-7.3,height(cityHome.x,cityHome.z),cityHome.z,5.6,14);
 add(cityHome,b=>{
  const y=height(cityHome.x,cityHome.z);
  b.part('box',cityHome.x-7.3,y-.07,cityHome.z,5.6,.14,14,0xbfb5a6);
  for(const side of [-1,1]){
   const z=cityHome.z+side*6.8;
   b.part('box',cityHome.x-.8,y+.43,z,11.6,.9,.23,0xf2e5ca,0,true);
   b.part('box',cityHome.x-.8,y+.92,z,11.7,.1,.3,0x413840);
  }
 },14);
 for(const side of [-1,1]){
  const p=local(plaza,0,-19,side*5.3);
  lamps.push(new T.Vector3(p.x,height(p.x,p.z)+4.97,p.z));
 }
 townStops.push({...local(plaza,0,7,0),name:'Igreja Matriz de São Bento'});
 for(const site of interior.sites.filter(s=>['paddock','lookout','farm','hamlet','station'].includes(s.feature))){
  add(site,b=>b.group.add(terrainPatch(site.x,site.z,site.feature==='paddock'?16:10,0xc3aa7c)));
 }
 const cityLabels=['Prefeitura','Mercado Público','Concessionária Horizonte','Terminal Rodoviário','Supermercado','Armazém Industrial','Casa de Ferragens','Padaria São Bento'];
 let shop=0;
 for(const row of [2,1,0,4,3]){
  const route=interior.rows[row];
  for(let i=4;i<route.points.length-3;i+=6)for(const side of [-1,1]){
   const k=i+row*13+(side+1)*9,industrial=row===4&&i%18!==10;
   const width=industrial?17:8+k%7,depth=industrial?14:8+k%5;
   const p=besideTrack(route,i,side*(route.width/2+depth/2+5)),yaw=p.angle-side*Math.PI/2;
   if(!emptyLot(p,Math.hypot(width,depth)/2))continue;
   const commercial=i%30===4||row===2&&i%18===4;
   const title=commercial?(cityLabels[shop++]??['Mercearia','Armarinho','Casa de Ração'][k%3]):'';
   const store=title==='Concessionária Horizonte';
   const entrance={...local(p,yaw,0,depth/2+3),name:title+' · São Bento'};
   if(title==='Mercado Público'||title==='Armazém Industrial')markets.push(entrance);
   else if(store)dealers.push(entrance);
   else if(cityLabels.includes(title))townStops.push(entrance);
   const pavement=paving(local(p,yaw,0,depth/2+2.2),width+3,3.8,.115,.13,0xb9b0a0,yaw);
   add(p,b=>{
    const h=industrial?5:3.6+(k%4===0?3:0)+(title?1.5:0);
    if(title==='Mercado Público')marketHall(b,p,yaw,width,depth,h);
    else building(b,p,yaw,width,h,depth,k,title,industrial);
    const y=height(p.x,p.z);
    if(title==='Prefeitura'){
     for(const dx of [-.38,-.14,.14,.38]){const q=local(p,yaw,dx*width,depth/2+1.8);
      b.part('pole',q.x,y+1.42,q.z,.29,2.84,.29,0xe6dabf,yaw,true)}
    }else if(title==='Terminal Rodoviário'||title==='Mercado Público'){
     for(const dx of [-.36,.36]){const q=local(p,yaw,dx*width,depth/2+2);
      b.part('box',q.x,y+.55,q.z,2.1,.65,.52,wood,yaw,true)}
    }else if(store){
     const q=local(p,yaw,0,depth/2+.12);
     b.part('box',q.x,y+1.45,q.z,width*.82,2.6,.12,0x6e9a9e,yaw);
    }
    pavement(b);
   },Math.hypot(width,depth)/2+1);
   if(k%4===0){
    const lamp=local(p,yaw,width/2+1,depth/2+3);
    lamps.push(new T.Vector3(lamp.x,height(lamp.x,lamp.z)+5.7,lamp.z));
    add(lamp,b=>{const y=height(lamp.x,lamp.z);b.part('pole',lamp.x,y+2.8,lamp.z,.18,5.6,.18,iron,0,true);b.part('box',lamp.x,y+5.7,lamp.z,.65,.22,.44,0xffdfa0)});
   }
  }
 }
 // Short residential frontages on the cross streets leave the corners,
 // forecourts and the square open. Both façades face their own sidewalk.
 for(const [column,route] of interior.columns.entries()){
  for(let i=13;i<route.points.length-10;i+=9)for(const side of [-1,1]){
   const p=besideTrack(route,i,side*14),yaw=p.angle-side*Math.PI/2;
   if(!emptyLot(p,11))continue;
   const k=i+column*7+side*2;
   const pavement=paving(local(p,yaw,0,7),16,4.6,.12,.16,0xb9b0a0,yaw);
   add(p,b=>{
    building(b,p,yaw,10+k%4,3.6+(k%5===1?2.9:0),9,k);
    pavement(b);
    if(k%3===1)tree(b,local(p,yaw,8,3),.76);
   },11);
  }
 }
 for(const site of interior.sites.slice(1)){
  const n=nearestRoute(site.x,site.z,80),a=n.track.points[n.index],q=n.track.points[n.index+1];
  const yaw=Math.atan2(q.x-a.x,q.z-a.z);
  add(site,b=>siteScene(b,site,yaw),site.feature==='farm'||site.feature==='hamlet'?106:36);
 }
 // Isolated houses and cultivated strips follow the public vicinais; the approach to the yard stays open.
 for(const t of interior.roads.filter(t=>t.roadClass==='vicinal'&&!t.privateAccess)){
  for(let i=107;i<t.points.length-50;i+=273){
   const side=i%2?1:-1,p=besideTrack(t,i,side*22),angle=p.angle-side*Math.PI/2;
   if(inSaoBento(p)||!emptyLot(p,9)||deepWater(p.x,p.z)||nearest(p.x,p.z,interior.rail).distance<13)continue;
   const access=paving(local(p,angle,0,11),3.4,14,.085,.09,0xb9956d,angle);
   add(p,b=>{building(b,p,angle,8,3.2,7,i);
    access(b);
    tree(b,local(p,angle,8,1));
   },18);
  }
 }
 // Set the pillars beyond both shoulders on the last bend into town.
 const approach=routes.find(t=>t.id==='agreste-sul')!;
 const gate=besideTrack(approach,approach.points.length-34,0);
 add(gate,b=>{
  const yaw=gate.angle+Math.PI,y=height(gate.x,gate.z);
  for(const side of [-1,1]){
   const p=local(gate,yaw,side*7.8,0);
   b.part('stucco',p.x,y+3.4,p.z,1.6,8.2,2.2,0xffe2ae,yaw,true);
   b.part('concrete',p.x,y+.55,p.z,2,1.65,2.55,0xae7147,yaw);
   b.part('roof',p.x,y+8,p.z,2.9,1.8,3.35,0xad4531,yaw);
   const face=local(gate,yaw,0,side*.62);
   b.board('SÃO BENTO DO HORIZONTE',face.x,y+6.49,face.z,13.4,yaw+(side<0?Math.PI:0),1.83);
  }
  b.part('timber',gate.x,y+6.5,gate.z,15,2.1,1.2,wood,yaw);
  b.part('terracotta',gate.x,y+7.66,gate.z,15.6,.33,2.3,0xb44830,yaw);
 });
 for(const p of windSites)add(p,b=>{
  b.part('concrete',p.x,height(p.x,p.z)-.4,p.z,6,2.3,6,0xb3afa4,0,true);
 },6);
 const pass=interior.roads.find(t=>t.id==='aguias-serra')!;
 for(let i=75;i<pass.points.length-12;i+=64){
  const side=i%3?1:-1,p=besideTrack(pass,i,side*22);
  if(!emptyLot(p,6))continue;
  add(p,b=>{
   for(let j=0;j<4;j++){const q=local(p,p.angle,j*1.6,j%2*1.9);
    b.part('stone',q.x,height(q.x,q.z)+.5,q.z,2.3+j*.34,1.65+j*.22,2.7,0xa57e62,i+j,true)}
  },9);
  const a=pass.points[i-12],q=pass.points[i],c=pass.points[i+12];
  const turn=Math.atan2(c.x-q.x,c.z-q.z)-Math.atan2(q.x-a.x,q.z-a.z);
  if(Math.abs(Math.sin(turn))>.12){
   const r=besideTrack(pass,i,8*Math.sign(Math.sin(turn)));
   if(!nearRoute(r.x,r.z,5.4))add(r,b=>signpost(b,r,p.angle+Math.PI,Math.sin(turn)>0?'❯  ❯':'❮  ❮',2.3));
  }
 }
 // Inside of the hairpins: exposed layers on one bank, open sightlines opposite.
 for(let i=32;i<pass.points.length-32;i+=3){
  const a=besideTrack(pass,i-25,0),c=besideTrack(pass,i+25,0);
  const turn=Math.sin(c.angle-a.angle);
  if(Math.abs(turn)<.48)continue;
  const p=besideTrack(pass,i,23*Math.sign(turn));
  if(!emptyLot(p,11))continue;
  add(p,b=>{
   const h=11+3*Math.sin(i*.26),y=height(p.x,p.z);
   for(let j=0;j<3;j++)b.part('stone',p.x,y+j*h*.3,p.z,8,h*.48,12,
    [0x6c635a,0x947965,0xab9982][j],p.angle+j*.13,true);
  },12);
 }
 for(const span of crossings)reservoirCrossing(add,span);
 add(footbridge,timberBridge);
 add(forestFord,(_,near)=>{
  for(let j=-31;j<=31;j++)for(const side of [-1,1]){
   if(Math.abs(j)<3)continue;
   const d=j+.24*Math.sin(j*13+side),{center,radius}=streamSection(d);
   const x=forestFord.x+center+side*radius,z=forestFord.z+d;
   const s=.29+.34*(1+Math.sin(j*2.71+side));
   near.part('moss',x,height(x,z)+.09,z,s,s*.61,s*1.32,j%3?0x817862:0x53594c,j);
   const bank=x+side*(s+.23),y=height(bank,z);
   if(s>.7)near.shrubs.push(shrubPose(bank,y,z,1.9,.96,j));
   else for(let k=-2;k<=2;k++){
    const h=.42+.21*Math.sin(j+k);
    near.part('pole',bank+k*.07,y+h*.45,z+.1*Math.sin(k),.048,h,.048,k%2?0x829442:0x577433,j,false,k*.22);
   }
   for(let k=1;k<=3;k++){
    const px=x-side*radius*k*.21,r=.13+.08*Math.sin(j*5+k);
    near.part('moss',px,height(px,z)+.04,z,r,r*.64,r*1.4,0x756c57,k+j);
   }
  }
 });
 // The existing detail group limits the dense canopy and understory to nearby cells.
 const forest=interior.forest;
 for(let i=4;i<forest.points.length-4;i++){
  const p=forest.points[i];
  // Register each hillside grove in its own streaming cell, even across a bend.
  if(i%4===0&&i>30&&i<forest.points.length-30)for(const side of [-1,1]){
   const seed=i*17.38+side*4.7;
   const base=besideTrack(forest,i,side*(53+32*Math.sin(seed)));
   if(Math.min(Math.abs(base.x-forestFord.x),Math.abs(base.x-footbridge.x))<55)continue;
   add(base,b=>{
    for(let k=0;k<5;k++){
     const a=seed+k*2.4,r=7*Math.sqrt(k);
     const x=base.x+r*Math.cos(a),z=base.z+r*Math.sin(a);
     const rock=k===0||Math.sin(seed)>.68;
     const distance=nearestRoute(x,z,detailVerge).distance;
     if(distance<16||deepWater(x,z)||!keepWildDetail(x,z,distance))continue;
     const y=height(x,z),s=1+.35*Math.sin(a*3);
     if(rock){
      b.part('moss',x,y,z,3*s,4*s,3.6*s,k%2?0x71695c:0x898476,a,true);
     }else{
      if(greenTree(b,{x,z},y,s,a))
       b.collider(x,y+1.7*s,z,.3*s,3.5*s,.3*s,a);
     }
    }
   });
  }
  add(p,(batch,near)=>{
   forestVerge(near,i);
   if(i>23&&i<forest.points.length-24&&Math.min(Math.abs(p.x-forestFord.x),Math.abs(p.x-footbridge.x))>46)
    trailDebris(batch,i);
  });
 }
 for(const side of [-1,1])for(let dx=-dam.halfLength;dx<dam.halfLength;dx+=12){
  const x=dam.x+dx+6,z=dam.z+side*5.75,y=dam.level+5;
  add({x,z},b=>{
   if(side<0)b.part('box',x,y-3.5,z-6.1,12.01,1.2,15,0xb6b5aa,0,false,-.5);
   else{
    // Sloped slabs alternate in tone, with their lower ends submerged.
    const drop=y-tailwater.level+3,run=28,length=Math.hypot(drop,run),tilt=-Math.atan2(run,drop);
    const tone=[0xbdb9aa,0xccc6b5,0xb7b5a9,0xc4c1b4][(dx+dam.halfLength)/12%4];
    b.part('box',x,y-drop/2,z+run/2,12.02,length,1.9,tone,0,false,tilt);
    b.part('box',x-5.8,y-drop/2,z+run/2+1,.48,length,1.1,0x989785,0,false,tilt);
    if(Math.abs(dx+6)>19&&(dx+dam.halfLength)%36===0)
     b.part('box',x,y-drop/2-.45,z+run/2+1.8,2.4,length,3.1,0xaaa997,0,false,tilt);
   }
   b.part('box',x,y-.9,z,12.02,1.8,1.2,0xaaa79a,0,true);
   b.part('box',x,y+.92,z,12,.2,.16,0xf2b944,0,true);
   b.part('pole',x-5.9,y+.48,z,.17,.97,.17,0xc99e48);
   for(let offset=-3;offset<=3;offset+=3)b.part('pole',x+offset,y+.48,z,.12,.97,.12,iron);
  });
 }
 add(dam,b=>{
  const {x,z,level}=dam;
  // Three narrow sluices beneath the road and a maintenance gantry.
  b.part('box',x,level-1,z+9,30,7,4,0x253f42);
  for(const offset of [-15,-5,5,15]){
   b.part('box',x+offset,level+.25,z+9,1.5,9,7,0xc9c4ae);
   b.part('box',x+offset,level+5.2,z+9,1.9,1.1,7.4,0xe1d9be);
   b.part('box',x+offset,level+6.7,z+9,.42,2.6,.5,iron);
  }
  for(const offset of [-10,0,10]){
   for(let i=0;i<5;i++)b.part('box',x+offset,level+.32+i*.78,z+11.3,8.5,.72,.55,0x42626a);
   b.part('box',x+offset,level+5.5,z+9,8.6,1.1,2.6,iron);
  }
  b.part('box',x,level+8,z+9,32,.65,.8,0xe89c31);
  for(const side of [-1,1]){
   // Extend the intake piers into the abutment, then leave the jet free to fall.
   b.part('box',x+side*16,level-15,z+19,2.3,4,33,0xb7b4a7,0,false,1.01);
   b.part('box',x+side*17,tailwater.level-1,z+64,2.4,7,31,0x9c9b91);
  }
 },18);
 // Downstream bluff at the surveyed edge, facing into the lower pool.
 add(cascadeBank,b=>{
  for(let j=-6;j<=6;j++){
   const top=51-Math.max(0,Math.abs(j)-1)*6+2*Math.sin(j*7);
   for(let layer=0;layer<4;layer++){
    const q=local(cascadeBank,cascadeBank.angle,j*10,Math.abs(j)*1.6-layer*1.5);
    b.part('stone',q.x,tailwater.level+top*(layer+.4)/4,q.z,15,top*.245,15,
     [0x695f54,0x918373,0x7b7369,0x726759][(j+layer+8)%4],j*.21,true);
   }
  }
 },68);
 function marsh(p:Geo,i:number){
  if(!clear(p.x,p.z)||nearRoute(p.x,p.z,12))return;
  add(p,(_,near)=>{
   const y=height(p.x,p.z);
   near.part('stone',p.x,y,p.z,1.25,.67,1,0xa5977e,i);
   for(let j=-3;j<=3;j++){
    const h=1+.48*Math.cos(i+j);
    near.part('pole',p.x+j*.23,y+h*.43,p.z+1.1+.17*Math.sin(j),.085,h,.1,j%2?0x949345:0x63834c,i,false,j*.12);
   }
  });
 }
 for(const basin of basins)shoreline(basin).forEach((p,i)=>{
  if(basin!==reservoir&&basin!==tailwater){
   if(i%5!==0||Math.cos(i*9)<-.63)return;
   // Keep the mill wheel and its race clear.
   if(Math.abs(p.z+8160)<12&&p.x>-21624)return;
  }
  marsh(p,i);
 });
 for(let i=1;i<river.length;i+=3)for(const side of [-1,1]){
  const p=river[i];
  for(let d=riverBedWidth/2;d<=28;d+=2){
   const x=p.x+side*d;
   if(height(x,p.z)>=p.y-.25){marsh({x,z:p.z},i);break}
  }
 }
 let seed=9127;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<900;i++){
  const angle=random()*Math.PI*2,rock=i<145;
  const r=rock?1:1.04+random()*.48;
  const x=tailwater.x+tailwater.rx*r*Math.cos(angle);
  const z=tailwater.z+tailwater.rz*r*Math.sin(angle);
  if(z<dam.z+43)continue;
  const distance=nearestRoute(x,z,rock?16:detailVerge).distance;
  if(distance<16)continue;
  const d=shoreDistance(tailwater,x,z);
  if(rock?Math.abs(d)>9:d<4)continue;
  const size=.8+random()*1.8;
  if(!rock&&!keepWildDetail(x,z,Math.min(d,distance)))continue;
  add({x,z},b=>{
   if(rock)b.part('moss',x,height(x,z),z,size*4,size*3,size*3,0x82796b,angle,true);
   else tree(b,{x,z},size);
  },3);
 }
 const tower={x:dam.x+42,z:dam.z-38};
 add(tower,b=>{b.part('pole',tower.x,dam.level-1,tower.z,6.1,13.8,6.1,0xb4b09e,0,true);
  b.part('box',tower.x,dam.level+6,tower.z,8,3.5,6,0xe4cc9a,0,true);b.part('box',tower.x,dam.level+7.9,tower.z,8.6,.4,6.4,iron);
  b.part('box',tower.x,dam.level+4.2,dam.z-21,1.8,.3,33,0xbebbb0);
  for(const side of [-1,1]){
   b.part('box',tower.x+side*.85,dam.level+5.1,dam.z-21,.11,.11,33,0xe6ae32);
   for(let dz=7;dz<36;dz+=4)b.part('pole',tower.x+side*.85,dam.level+4.65,dam.z-dz,.12,.93,.12,iron);
   b.part('box',tower.x+side*4.02,dam.level+6.1,tower.z,.15,1.3,3.7,0x42636b);
  }
 });
 for(let dx=-390;dx<=390;dx+=60){
  const p={x:dam.x+dx,z:dam.z+5.5},y=dam.level+5;
  add(p,b=>{
   b.part('pole',p.x,y+3.65,p.z,.21,7.3,.21,iron,0,true);
   b.part('box',p.x,y+7.34,p.z-1,.13,.13,2.2,iron);
   b.part('box',p.x,y+7.23,p.z-2.2,.52,.21,.96,0xffe6b0);
  });
  lamps.push(new T.Vector3(p.x,y+7.17,p.z-2.2));
 }
 const rail=interior.rail;
 for(let i=0;i<rail.length-1;i++){
  const a=rail[i],p=rail[i+1],mid=a.clone().lerp(p,.5),length=a.distanceTo(p),yaw=Math.atan2(p.x-a.x,p.z-a.z);
  add(mid,b=>{
   const y0=roadBed(a.x,a.z),y1=roadBed(p.x,p.z),slope=-Math.atan2(y1-y0,length);
   for(const dx of [-.76,.76]){const r=local(mid,yaw,dx,0);b.part('box',r.x,(y0+y1)/2+.14,r.z,.105,.17,Math.hypot(length,y1-y0)+.04,0x835f47,yaw,false,slope)}
   for(let k=0;k<Math.ceil(length/1.5);k++){const r=a.clone().lerp(p,k/Math.ceil(length/1.5));b.part('box',r.x,roadBed(r.x,r.z)+.07,r.z,2.5,.13,.27,wood,yaw)}
   if(i%5===0&&!nearRoute(mid.x,mid.z,10)){const r=local(mid,yaw,1.4,0);b.shrubs.push(shrubPose(r.x,height(r.x,r.z),r.z,1.9,.73,yaw));}
  },8);
  if(i>0&&nearRoute(a.x,a.z,4)&&!nearRoute(rail[i-1].x,rail[i-1].z,4)){
   const r=local(a,yaw,8,7);
   if(!nearRoute(r.x,r.z,5))add(r,b=>signpost(b,r,yaw,'CRUZAMENTO FERROVIÁRIO'));
  }
 }
 add(railSpan,b=>{
  ironCrossing(b);
  for(let z=-30;z<30;z+=3){
   const p=local(railSpan,railSpan.yaw,0,z+1.5),y=roadBed(p.x,p.z);
   b.part('box',p.x,y-.21,p.z,3.8,.43,3.02,wood,railSpan.yaw);
   for(const side of [-1,1]){
    const q=local(railSpan,railSpan.yaw,1.73*side,z+1.5);
    b.part('box',q.x,y+.7,q.z,.12,.12,3.05,0x89583c,railSpan.yaw,true);
    if(z%6===0)b.part('box',q.x,y+.3,q.z,.16,.86,.16,iron,railSpan.yaw);
   }
   if(z%12===0)b.part('box',p.x,y-2.2,p.z,3.6,4,.8,0x888477,railSpan.yaw);
  }
 },35);
 const technical=interior.roads.find(t=>t.id==='enduro-subida')!;
 for(let i=30;i<technical.points.length-20;i+=29){
  const p=besideTrack(technical,i,(i%2?1:-1)*3.4);
  add(p,b=>b.part('moss',p.x,height(p.x,p.z)+.28,p.z,1.1,.84,.88,0x967962,p.angle,true),2);
 }
 for(const course of interior.roads.filter(t=>t.id.startsWith('motocross'))){
  for(let i=17;i<course.points.length-18;i+=21){
   const p=besideTrack(course,i,i%2?5.6:-5.6);
   if(nearRoute(p.x,p.z,4.8))continue;
   add(p,b=>{
    const y=height(p.x,p.z);
    b.part('pole',p.x,y+1.9,p.z,.1,3.9,.1,iron,0,true);
    b.part('box',p.x,y+3.14,p.z,.12,1.42,1.15,i%3===2?0xeb9543:0x286fb2,p.angle);
    for(let k=-1;k<=1;k++){
     const q=local(p,p.angle,0,k*1.05),h=height(q.x,q.z);
     b.part('pole',q.x,h+.26,q.z,1,.52,1,0x333337,0,true);
     b.part('pole',q.x,h+.53,q.z,.58,.04,.58,0x1b1b20);
    }
   },3);
  }
 }
 // Resolve entrance signs once, after reserving buildings, farmyards and tracks.
 // Check the full board and its approach, including across chunk boundaries.
 const entranceSigns:(Geo&{angle:number;name:string;width:number})[]=[];
 for(const t of interior.roads){
  if(t.privateAccess||t.roadClass==='trilha'||t.roadClass==='urbana')continue;
  const width=t.surface==='terra'?5:6.5;
  for(const dir of [1,-1]){
   for(let step=8;step<84;step+=2){
    const i=dir===1?step:t.points.length-1-step;
    if(i<1||i>=t.points.length-1)break;
    const p=besideTrack(t,i,-dir*(t.width/2+width/2+2));
    if(inSaoBento(p)||entranceSigns.some(s=>Math.hypot(s.x-p.x,s.z-p.z)<40)
      ||stations.some(s=>Math.hypot(s.x-p.x,s.z-p.z)<62))continue;
    if(![-.5,-.25,0,.25,.5].every(f=>{
     const q=local(p,p.angle,f*width,0),n=nearestRoute(q.x,q.z,12);
     return n.distance>n.track.width/2+1.3&&clear(q.x,q.z)&&!deepWater(q.x,q.z);
    }))continue;
    entranceSigns.push({...p,name:t.name,width});
    if(t.surface==='asfalto')add(p,b=>gantry(b,p,p.angle+(dir>0?Math.PI:0),t.width/2+width/2+2,roadTitle(t.name)),width/2+1);
    else add(p,b=>signpost(b,p,p.angle,t.name,width),width/2+1);
    break;
   }
  }
 }
 // Kilometres along the same 3D segments used by GPS, up to the signed junction.
 for(const [id,from,to] of [
  ['agreste-sul','Rodovia do Poente','São Bento'],
  ['agreste-leste','São Bento','Estrada da Capela'],
  ['aguias-serra','São Bento','Vale do Milho'],
  ['rodovia-poente','Vila do Ipê','Serra do Cobre'],
  ['serra-cobre','Rodovia do Poente','Vale do Milho'],
  ['vale-milho','Serra do Cobre','Estrada da Capela'],
  ['estrada-capela','Vale do Milho','Vila do Ipê']
 ]){
  const t=routes.find(t=>t.id===id)!,points=t.points;
  const metres=[0];
  for(let i=1;i<points.length;i++)metres.push(metres[i-1]+points[i].distanceTo(points[i-1]));
  const crest=id==='agreste-leste'?points.findIndex(p=>p.x>=dam.x&&p.z===dam.z):-1;
  for(const dir of [1,-1]){
   let next=750;
   for(let i=dir>0?1:points.length-2;i>0&&i<points.length-1;i+=dir){
    const remaining=dir>0?metres[points.length-1]-metres[i]:metres[i];
    if(metres[points.length-1]-remaining<next||remaining<500)continue;
    const p=besideTrack(t,i,-dir*(t.width/2+6));
    if(Math.abs(p.x-dam.x)<490&&Math.abs(p.z-dam.z)<50||!emptyLot(p,4)||deepWater(p.x,p.z))continue;
    const viaDam=crest>0&&(crest-i)*dir>0;
    const km=((viaDam?Math.abs(metres[crest]-metres[i]):remaining)/1000).toFixed(1).replace('.',',');
    const label=(viaDam?'Barragem':dir>0?to:from)+'  '+km+' km';
    const yaw=p.angle+(dir>0?Math.PI:0);
    if(t.surface==='asfalto')add(p,b=>gantry(b,p,yaw,t.width/2+6,[viaDam?'Barragem':dir>0?to:from,km+' km']),t.width/2+8);
    else add(p,b=>signpost(b,p,yaw,label,6.8,false),5);
    next=metres[points.length-1]-remaining+2450;
   }
  }
 }
 // Maize, sunflower, beans and cane.
 const tint=[0xe8ef6b,0xffffff,0x7cda68,0xb7f082],size=[2.6,1.85,.76,3.55];
 // Divide fields at bends, leaving a headland at every junction and driveway.
 for(const t of tracks){
  if(!cropRoads.has(t.id))continue;
  for(const side of [-1,1]){
   let start=0;
   for(let i=14;i<t.points.length-15;i+=2){
    const setback=t.width/2+4+.8*Math.sin(i*.052);
    const a=besideTrack(t,i,side*setback),c=besideTrack(t,i+2,side*setback);
    const length=Math.hypot(a.x-c.x,a.z-c.z);
    if(i-start>43&&Math.abs(Math.sin(a.angle-besideTrack(t,i+12,0).angle))>.08){
     start=i;
    }
    if(length<1||length>16||inSaoBento(a)||Math.abs(a.x-ford.x)<14&&Math.abs(a.z-ford.z)<45)continue;
    const yaw=Math.atan2(c.x-a.x,c.z-a.z),gate=i===start+6||i%110===36;
    const middle={x:(a.x+c.x)/2,z:(a.z+c.z)/2};
    const crop=(Math.floor(i/92)+(side===1?1:3))%4,rows=3;
    add(middle,(b,near)=>{
     if(!clear(a.x,a.z)||!clear(c.x,c.z)||nearRoute(middle.x,middle.z,t.width/2+2)||deepWater(a.x,a.z))return;
     const ya=height(a.x,a.z),yc=height(c.x,c.z),slope=Math.atan2(ya-yc,length);
     const rail=(offset:number,w:number,h:number,tilt=slope)=>{
      const q=local(middle,yaw,0,offset);
      near.part('timber',q.x,(ya+yc)/2+h-offset*Math.sin(slope),q.z,.11,.105,w,gate?0xb47c49:wood,yaw,false,tilt);
     };
     for(const h of [.48,1.04])rail(0,Math.hypot(length,ya-yc),h);
     near.part('timber',a.x,ya+.58,a.z,.18,1.5,.18,wood,yaw);
     near.part('timber',middle.x,(ya+yc)/2+.58,middle.z,.16,1.43,.16,wood,yaw);
     if(gate){
      for(const s of [-1,1])rail(s*length/4,length/2,.76,slope+s*Math.atan2(1.12,length));
      rail(0,length,.76);return;
     }
     for(let j=0;j<rows;j++){
      const q=local(middle,yaw,side*(7.5+j*11),0);
      if(!clear(q.x,q.z)||nearRoute(q.x,q.z,13)||deepWater(q.x,q.z)||
       t.id==='via-da-estacao'&&nearest(q.x,q.z,interior.rail).distance<10)break;
      const left=local(q,yaw,-5,0),right=local(q,yaw,5,0);
      const dy=height(right.x,right.z)-height(left.x,left.z);
      if(Math.abs(dy)>2.4)break;
      near.part(crop===1?'sunflower':'crop',q.x,height(q.x,q.z),q.z,11.2,size[crop],length,tint[crop],yaw,false,slope,Math.atan2(dy,10));
     }
    });
    if(i===start+14){
     const barn=besideTrack(t,i,side*76);
     if(emptyLot(barn,17)&&!deepWater(barn.x,barn.z)&&nearest(barn.x,barn.z,interior.rail).distance>20)
      add(barn,b=>building(b,barn,yaw-side*Math.PI/2,17,5,11,i,'',true),16);
    }
   }
  }
 }
 const blossoms=regionalScenery(add,clear);
 return {blossoms,cityHome,dealers,markets,townStops,lamps,entranceSigns,clear,build:function*(gx:number,gz:number,group:T.Group,hits:Obstacle[],details=group){
  const jobs=cells.get(gx+','+gz);if(!jobs)return;
  const batch=new Batch(group,hits,details),near=new Batch(details,hits);
  for(const [i,draw] of jobs.entries()){draw(batch,near);if(i%2===0)yield}
  yield* batch.finish();yield* near.finish();
 }};
}

// Continuous parapets follow both outside edges of the curved asphalt ribbon.
// Keep the underside and supports in the same streamed cells as the road.
function reservoirCrossing(add:(p:Geo,draw:Draw,r?:number)=>void,span:typeof reservoirBridge){
 const {track,first,last,level,half}=span,top=level+pavementLift;
 const arches=span===eastBridge;
 const concrete=arches?0xe5dfcb:0xc2bdaf,steel=arches?0x176472:0x717d81,yellow=0xefad27;
 const at=(i:number,offset=0)=>besideTrack(track,i,offset);
 for(let i=first;i<last;i++){
  const a=at(i),c=at(i+1),mid={x:(a.x+c.x)/2,z:(a.z+c.z)/2};
  add(mid,b=>{
   function beam(offset:number,dy:number,width:number,h:number,color:number,solid=false){
    const p=at(i,offset),q=at(i+1,offset),dx=q.x-p.x,dz=q.z-p.z;
    b.part('box',(p.x+q.x)/2,top+dy,(p.z+q.z)/2,width,h,Math.hypot(dx,dz)+.10,color,Math.atan2(dx,dz),solid);
   }
   beam(0,-.32,half*2,.55,concrete);
   for(const side of [-1,1]){
    beam(side*3.9,-1.02,1.05,1.12,0x98988e);
    beam(side*(half-.32),.22,.55,.54,concrete,true);
    beam(side*(half-.63),.56,.16,.24,steel);
    beam(side*(half-.30),1.05,.16,.14,yellow);
    const post=at(i,side*(half-.30));
    b.part('box',post.x,top+.72,post.z,.14,.76,.14,steel,post.angle);
    b.part('box',post.x,top+.86,post.z,.16,.14,.17,i%4===0?0xffcc5a:0xf4f1dd,post.angle);
    // One collision envelope per section, including the upper rail.
    b.hits.at(-1)!.roof=top+1.15;
    if(arches){
     // Three bowstrings follow the surveyed curve, with all hangers outside the lanes.
     const k=(i-first)%32,rise=(j:number)=>1.28+15*Math.sin(Math.PI*j/32);
     const next=at(i+1,side*(half-.30)),dx=next.x-post.x,dz=next.z-post.z;
     const h=rise(k),dy=rise(k+1)-h,run=Math.hypot(dx,dz);
     b.part('box',(post.x+next.x)/2,top+h+dy/2,(post.z+next.z)/2,.68,.82,
      Math.hypot(run,dy)+.13,steel,Math.atan2(dx,dz),false,-Math.atan2(dy,run));
     if(k%2===0&&k>0)b.part('pole',post.x,top+(h+1)/2,post.z,.12,h-1,.12,0xe3e1cf);
     if(side===1&&[6,12,20,26].includes(k)){
      b.part('box',a.x,top+h,a.z,2*half-.5,.42,.62,steel,a.angle);
      b.part('box',a.x,top+h-.24,a.z,6,.12,.34,0xffcb66,a.angle);
     }
    }
   }
   if((i-first)%8===0||i===last-1){
    const joint=i===last-1?c:a;
    b.part('box',joint.x,top+.004,joint.z,track.width,.008,.095,0x383d3d,joint.angle);
    b.part('box',joint.x,top-1.83,joint.z,11.8,.68,1.8,concrete,joint.angle,true);
    for(const side of [-1,1]){
     const p=local(joint,joint.angle,side*3.5,0),foot=Math.min(height(p.x,p.z)-.8,top-3.5);
     b.part('pole',p.x,(foot+top-2)/2,p.z,1.64,top-2-foot,1.64,0xaaa99f,joint.angle,true);
     b.part('box',p.x,top-2.26,p.z,2.4,.55,2.26,concrete,joint.angle,true);
    }
   }
  },7.5);
 }
 for(const dir of [1,-1]){
  const i=dir===1?first:last;
  const sign=at(i-dir*5,-dir*(half+3.5));
  add(sign,b=>signpost(b,sign,sign.angle,arches?'PONTE DAS ÁGUAS':'PONTE DO HORIZONTE',5.8),4);
  for(const side of [-1,1]){
   const p=at(i,side*(half-.34));
   add(p,b=>{
    b.part('box',p.x,top+.71,p.z,.65,1.42,.48,0x373c3c,p.angle,true);
    for(let j=0;j<3;j++)b.part('box',p.x,top+.21+j*.45,p.z,.68,.20,.50,yellow,p.angle);
   });
  }
 }
}

function timberBridge(b:Batch){
 const {x,z,level}=footbridge,y=level+pavementLift;
 for(let i=0;i<40;i++){
  const tone=[0x83644b,0x775c49,0x9b7956,0x70594b,0x94765c][i%5];
  b.part('box',x-7.8+i*.4,y-.063,z, .394,.126,3.54+.06*Math.sin(i),tone);
 }
 for(const side of [-1,1]){
  const edge=z+side*1.68;
  b.part('box',x,y-.25,edge,.28,.34,16,0x513b30,Math.PI/2);
  for(let i=-8;i<=8;i+=2){
   b.part('box',x+i,y-.26,edge,.15,2.3,.16,0x57443a,0,true);
   b.part('box',x+i,y+.92,edge,.17,.075,.18,0x55613d);
   if(i<8){
    b.part('box',x+i+1,y+.8,edge,2,.1,.12,0x90775a);
    if(i!==side*4)b.part('box',x+i+1,y+.43,edge,2,.09,.09,0x705640);
   }
  }
 }
}

// Keep solid debris in the main batch: its visibility and collision lifetime
// must match. All obstacles end short of the continuous central riding line.
function trailDebris(b:Batch,i:number){
 const track=interior.forest;
 const wave=Math.sin(i*37.17),side=Math.sin(i*3.74)>0?1:-1;
 const bed=(p:Geo)=>roadBed(p.x,p.z)+pavementLift;
 if(i%13===6){
  const length=2.35+.55*wave,r=.17+.035*wave;
  const centre=besideTrack(track,i,side*(.91+length/2));
  const yaw=centre.angle+wave*.48;
  const end=(along:number)=>local(centre,yaw,along,0);
  const a=end(-length/2),c=end(length/2);
  const left=bed(a),right=bed(c),tilt=Math.atan2(right-left,length);
  const y=(left+right)/2+r*.78;
  b.part('log',centre.x,y,centre.z,Math.hypot(length,right-left),2*r,2*r,0x553320,yaw,false,tilt);
  b.hits.push({x:centre.x,z:centre.z,angle:yaw,r:Math.hypot(length/2,r),halfX:length/2,halfZ:r,
   floor:Math.min(left,right)-.1,roof:Math.max(left,right)+2*r,
   trail:{kind:'log',y,radius:r,slope:(right-left)/length}});
  for(const sign of [-1,1]){
   const tip=end(sign*length/2),h=bed(tip)+r*.78;
   b.part('cut',tip.x,h,tip.z,.016,1.66*r,1.66*r,0xc69355,yaw,false,tilt);
   b.part('cut',tip.x,h,tip.z,.019,.87*r,.87*r,0x976334,yaw,false,tilt);
  }
  const stub=end(-side*length*.19);
  b.part('trunk',stub.x,y+r,stub.z,.12,.34,.12,0x513322,yaw,false,.54);
 }else if(i%7===4||i%17===0){
  // Leave steering room on uneven bends around rocks that require a wheelie.
  const r=.43+.16*wave;
  let rockSide=side;
  if(r>=.41){
   const a=track.points[i-3],p=track.points[i],c=track.points[i+3];
   const bend=((c.z-a.z)*(p.x-a.x)-(c.x-a.x)*(p.z-a.z))/Math.hypot(c.x-a.x,c.z-a.z);
   if(Math.abs(bend)>.25)rockSide=Math.sign(bend);
  }
  const q=besideTrack(track,i,rockSide*(.87+r));
  const y=bed(q)+r*.19;
  b.part('moss',q.x,y,q.z,r,r*.85,r*1.18,wave>0?0x82766a:0x615d55,q.angle);
  b.hits.push({x:q.x,z:q.z,r:r*1.18,halfX:r,halfZ:r*1.18,angle:q.angle,
   floor:y-r*.85,roof:y+r*.85,trail:{kind:'rock',y,radius:r}});
  for(let j=0;j<5;j++){
   const a=local(q,q.angle,.28*Math.sin(j*3.5),.75*Math.cos(j*2.4));
   const s=.08+.022*j;
   b.part('moss',a.x,bed(a),a.z,s,s*.66,s*.88,j%2?0x98836a:0x706758,j);
  }
 }
}

function forestVerge(b:Batch,i:number){
 const t=interior.forest,p=t.points[i];
 const stream=Math.abs(p.x-forestFord.x)<6,bridge=Math.abs(p.x-footbridge.x)<11;
 if(stream||bridge)return;
 for(const side of [-1,1]){
  // Stagger the two banks so gaps in the canopy let daylight reach the ford.
  const bank=Math.abs(p.x-forestFord.x)<300;
  if(bank&&(i+side)%3===0)continue;
  const wave=Math.sin(i*18.3+side*7),s=1+.16*wave;
  const wall=mossWall(p.x)&&side===(p.x<-19000||p.x>-18000?1:-1);
  const clearing=T.MathUtils.smoothstep(Math.sin(i*.096)+.42*Math.sin(i*.219+side),-.6,.75);
  const q=besideTrack(t,i,side*(wall?4.9:3.65+.75*wave+clearing*(6+3*wave))),a=q.angle;
  const y=height(q.x,q.z);
  if(wall){
   b.part('moss',q.x,y+1.2,q.z,2.35,4.8*s,3.9,0x5d5b50,a,true);
   const moss=local(q,a,-side*1.6,.6);
   b.part('moss',moss.x,y+3*s,moss.z,.85,1.6*s,2.4,0x526b33,a);
  }else if(clearing<.55||wave>.1){
   const arch=1-T.MathUtils.smoothstep(clearing,.12,.58);
   if(greenTree(b,q,y,s+.07*arch,a+i,1+.32*arch))
    b.collider(q.x,y+2.9,q.z,.26*s,3.275,.26*s,a);
  }
  if(i%3===0&&!bank){
   const grove=besideTrack(t,i,side*(15+3*wave));
   const h=height(grove.x,grove.z);
   greenTree(b,grove,h,1.33,a,1.5);
  }
  const outer=local(q,a,side*3.8,-1.5);
  if(i%2===0&&clearing<.46)b.shrubs.push(shrubPose(outer.x,height(outer.x,outer.z),outer.z,3.65,2.2*s,i));
  const patch=Math.sin(i*1.38+side*5);
  if(patch>-.48){
   const fern=besideTrack(t,i,side*(2.95+.4*wave+clearing));
   const scale=.72+.28*patch;
   b.shrubs.push(shrubPose(fern.x,height(fern.x,fern.z),fern.z,1.9*scale,.94*scale,a));
  }
  if(i%5===side+1){
   const root=besideTrack(t,i,side*1.16);
   b.part('box',root.x,roadBed(root.x,root.z)+pavementLift,root.z,1.55,.065,.115,0x654529,a+wave*.45);
  }else if(i%3===0){
   const pebble=besideTrack(t,i,side*(1+.42*wave));
   b.part('moss',pebble.x,roadBed(pebble.x,pebble.z)+pavementLift,pebble.z,.18,.055,.12,0x847970,a);
  }
 }
}

function siteScene(b:Batch,site:InteriorSite,yaw:number){
 const at=(x:number,z:number)=>local(site,yaw,x,z);
 // Keep landmarks off the discovery point and the surveyed approach.
 const landmark=at(16,12),base=height(landmark.x,landmark.z);
 if(site.name==='Vila dos Pescadores'){
  // A painted fishing skiff on its cradle with the mast and boom raised.
  const boat=at(-11,12),y=height(boat.x,boat.z);
  b.part('timber',boat.x,y+.32,boat.z,1.5,.7,5,wood,yaw,true);
  for(const side of [-1,1]){
   const gunwale=local(boat,yaw,side*.76,0);
   b.part('enamel',gunwale.x,y+1,gunwale.z,.23,.94,5.4,0x18858b,yaw);
   b.part('box',gunwale.x,y+1.45,gunwale.z,.28,.14,5.55,0xffcf71,yaw);
   const bow=local(boat,yaw,side*.38,3.42);
   b.part('enamel',bow.x,y+1,bow.z,.24,.98,1.75,0x18858b,yaw-side*.46);
  }
  b.part('pole',boat.x,y+4,boat.z,.15,7,.15,wood);
  const sail=local(boat,yaw,0,-1.3);
  for(let j=0;j<9;j++){
   const p=local(sail,yaw,0,j*.15);
   b.part('box',p.x,y+2+j*.57,p.z,.09,.59,2.7-j*.3,j===2?0xe58d42:0xffecb7,yaw);
  }
 }else if(site.feature==='farm'||site.feature==='hamlet'){
  const silo=at(-14,30),h=height(silo.x,silo.z);
  b.part('pole',silo.x,h+5,silo.z,7,11,7,0xc9bca4,0,true);
  for(const j of [2,6,10])b.part('pole',silo.x,h+j,silo.z,7.5,.3,7.5,iron);
  b.part('roof',silo.x,h+11.6,silo.z,8,2.6,8,0x964a33,yaw);
 }else if(site.feature==='station'){
  const signal=at(-13,9),h=height(signal.x,signal.z);
  b.part('pole',signal.x,h+3.5,signal.z,.22,7,.22,iron);
  b.part('box',signal.x,h+6,signal.z,.28,.54,3.4,0xc94231,yaw,false,-.5);
 }else if(!nearRoute(landmark.x,landmark.z,7)){
  if(site.feature==='lookout'){
   for(let j=0;j<6;j++)b.part('stone',landmark.x,base+.45+j*.81,landmark.z,2-j*.26,.68,1.72-j*.2,0x978670,j);
  }else{
   const beach=site.feature==='beach';
   b.part('pole',landmark.x,base+3.4,landmark.z,.18,7,.18,wood);
   if(beach)b.part('roof',landmark.x,base+6.5,landmark.z,7,2,7,0xd98142,yaw);
   else{
    const p=local(landmark,yaw,1.45,0);
    b.part('box',p.x,base+6,p.z,3,1.65,.08,site.feature==='camp'?0xdf9146:0x347788,yaw);
   }
  }
 }
 const name=at(site.feature==='station'?-10:-7,2);
 if(!nearRoute(name.x,name.z,3))signpost(b,name,yaw+Math.PI,site.name);
 if(site.feature==='farm'||site.feature==='hamlet'){
  building(b,at(0,17),yaw+Math.PI,10,3.6,8,2);
  building(b,at(23,27),yaw+Math.PI,15,4.8,12,0,'',true);
  if(site.feature==='hamlet')for(let i=0;i<4;i++)building(b,at(-24-i%2*15,20+Math.floor(i/2)*17),yaw+Math.PI,8,3.3,7,i);
  const water=at(13,22),wy=height(water.x,water.z);
  b.part('pole',water.x,wy+2.1,water.z,.85,4.2,.85,iron,0,true);b.part('pole',water.x,wy+4.6,water.z,3.4,1.7,3.4,0x477d98);
  for(const side of [-1,1])for(let i=0;i<8;i++){
   const r=at(side*(6+i*4),4);if(nearRoute(r.x,r.z,4))continue;
   const y=height(r.x,r.z);b.part('box',r.x,y+.66,r.z,.17,1.35,.18,wood,yaw,true);
   for(const h of [.42,.92])b.part('box',r.x,y+h,r.z,4,.05,.05,iron,yaw,true);
  }
  // Gate swung into the enclosure leaves a four-metre route through the yard.
  const gate=at(5,6);b.part('box',gate.x,height(gate.x,gate.z)+.75,gate.z,.18,1.05,4,wood,yaw,true);
  for(const dx of [34,52])for(let k=0;k<5;k++){
   const r=at(dx,25+k*4);if(nearRoute(r.x,r.z,5))continue;
   const y=height(r.x,r.z);b.part('pole',r.x,y+.8,r.z,.21,1.6,.21,wood,0,true);
   if(k<4)for(const h of [.52,1.24])b.part('box',r.x,y+h,r.z,.14,.13,4.1,wood,yaw,true);
  }
  for(const dz of [25,41]){const r=at(43,dz);if(!nearRoute(r.x,r.z,12))for(const h of [.52,1.24])b.part('box',r.x,height(r.x,r.z)+h,r.z,18,.13,.14,wood,yaw,true)}
  for(let row=0;row<12;row++)for(let j=0;j<16;j++){
   const r=at((row-6)*2.1,41+j*1.85);if(nearRoute(r.x,r.z,4))continue;
   const y=height(r.x,r.z),beans=row<5;
   b.part(beans?'crown':'pole',r.x,y+(beans?.3:.82),r.z,beans?.78:.19,beans?.43:1.68,beans?.65:.22,beans?0x758846:0x98984a,yaw);
   if(!beans)b.part('crown',r.x,y+1.16,r.z,.5,.42,.29,0x859348,yaw);
  }
 }else if(site.feature==='station'){
  building(b,at(0,18),yaw+Math.PI,21,4.3,9,0,'ESTAÇÃO');
  const platform=at(0,10);b.part('box',platform.x,height(platform.x,platform.z)+.17,platform.z,26,.35,3.3,0xaaa191,yaw,true);
  // Keep a clear strip for the sleepers even where the line curves behind a platform.
  const shed=[at(26,20),at(26,8),at(26,-7),at(-30,8)].find(p=>
   nearest(p.x,p.z,interior.rail).distance>10&&!nearRoute(p.x,p.z,13));
  if(shed)building(b,shed,yaw+Math.PI,13,4.8,9,4,'',true);
  for(const dx of [-9,-5,5,9]){
   const column=at(dx,11.6);
   b.part('box',column.x,height(column.x,column.z)+1.58,column.z,.21,3.05,.21,wood,yaw,true);
   const bench=at(dx,10);
   b.part('box',bench.x,height(bench.x,bench.z)+.76,bench.z,3,.24,.73,wood,yaw);
  }
  const tank=at(-16,19),level=height(tank.x,tank.z);
  for(const dx of [-1.25,1.25])for(const dz of [-1.25,1.25]){
   const leg=local(tank,yaw,dx,dz);b.part('box',leg.x,level+3,leg.z,.26,6,.26,wood,yaw,true);
  }
  b.part('pole',tank.x,level+7.4,tank.z,4.6,3.2,4.6,0x916145);
  for(const h of [6.3,8.5])b.part('pole',tank.x,level+h,tank.z,4.8,.18,4.8,0x514e48);
  b.part('roof',tank.x,level+9.65,tank.z,5,1.45,5,0x824632,yaw);
 }else if(site.feature==='camp'){
  for(let i=0;i<4;i++){const p=at((i%2-.5)*13,9+Math.floor(i/2)*9);
   b.part('roof',p.x,height(p.x,p.z)+.92,p.z,3.6,1.85,3.2,i%2?0xc28145:0x637e68,yaw,true);
  }
 }else{
  const p=at(0,12);shelter(b,p,yaw,site.feature==='paddock'?1.6:1);
  for(const side of [-1,1])tree(b,at(side*12,15));
  if(site.feature==='lookout')for(let i=-3;i<=3;i++){
   const q=at(i*3,19);b.part('box',q.x,height(q.x,q.z)+.85,q.z,3.05,.19,.22,wood,yaw,true);
   b.part('pole',q.x,height(q.x,q.z)+.48,q.z,.18,.96,.18,wood);
  }
  if(site.feature==='paddock'){
   const q=at(18,20),y=height(q.x,q.z);building(b,q,yaw,8,4.5,7,2,'APOIO');
   b.part('box',q.x,y+5.9,q.z,5.5,2.9,4.2,0xf1d8a4,yaw);
   signpost(b,at(-13,9),yaw,'ENDURO · TÉCNICO');signpost(b,at(12,5),yaw,'MOTOCROSS');
  }
  if(site.feature==='beach'){
   // Place the fishing rods against the surveyed bank, even on a concave inlet.
   const angle=Math.atan2(reservoir.x-site.x,reservoir.z-site.z);
   for(const side of [-1,1]){
    let r=local(site,angle,side*7,0);
    for(let j=1;j<80&&shoreDistance(reservoir,r.x,r.z)>2;j++)r=local(site,angle,side*7,j);
    const y=height(r.x,r.z);
    b.part('box',r.x,y+.27,r.z,2.25,.52,1.1,wood,angle,true);
    const rod=local(r,angle,.6,1.4);
    b.part('box',rod.x,y+1.52,rod.z,.082,.082,3.9,0x583f29,angle,false,-.66);
    const bucket=local(r,angle,-1.6,0);
    b.part('pole',bucket.x,height(bucket.x,bucket.z)+.31,bucket.z,.55,.62,.55,iron);
   }
  }
 }
}

export function interiorWaters(scene:T.Scene,mat:T.Material,fordMaterial=mat){
 // The existing cut clips the water surface. Keep the original rideable bed.
 const channel=new T.PlaneGeometry(62,62,12,12).rotateX(-Math.PI/2)
  .translate(railSpan.x,roadBed(railSpan.x,railSpan.z)-1.85,railSpan.z);
 worldUV(channel,7);scene.add(new T.Mesh(channel,mat));
 for(const basin of basins){
  const outline=shoreline(basin);
  if(basin!==reservoir&&basin!==tailwater){
   // Like the other lakes, radiate triangles from the centre into the banks.
   const pond=new T.CircleGeometry(1,outline.length).rotateX(-Math.PI/2);
   const pos=pond.attributes.position;
   for(let i=0;i<=outline.length;i++){
    const p=outline[(outline.length-i)%outline.length];
    pos.setXYZ(i+1,(p.x-basin.x)*1.06,0,(p.z-basin.z)*1.06);
   }
   pond.translate(basin.x,basin.level,basin.z);
   worldUV(pond,7);
   // A transparent lake must not cast a solid rectangle onto its bed at
   // the edge of the moving directional shadow map.
   const water=new T.Mesh(pond,mat);
   water.userData.noShadow=true;water.receiveShadow=true;
   scene.add(water);continue;
  }
  const shape=new T.Shape(outline.map(p=>new T.Vector2(p.x,-p.z)));
  const g=new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,basin.level,0);
  worldUV(g,7);scene.add(new T.Mesh(g,mat));
 }
 const g=new T.PlaneGeometry(2,26,20,40).rotateX(-Math.PI/2);
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++){
  const z=pos.getZ(i),{center,radius}=fordSection(z),x=center+pos.getX(i)*radius;
  pos.setXYZ(i,x,height(ford.x+x,ford.z+z)+.14,z);
 }
 g.computeVertexNormals();
 const crossing=new T.Mesh(g,fordMaterial);
 crossing.position.set(ford.x,0,ford.z);scene.add(crossing);
 // Keep the rotating parts outside frozen chunk transforms, like the spillway.
 const farm=new T.Group();
 farm.name='Parque eólico da Serra das Águias';
 const white=new T.MeshStandardMaterial({color:0xfaf7ea,roughness:.68});
 const mast=new T.CylinderGeometry(1.35,2.35,65,10);
 const blade=new T.CylinderGeometry(.22,1.42,29,5).scale(1,1,.42).translate(0,15,0);
 const hub=new T.DodecahedronGeometry(1,0);
 const rotors=windSites.map(({x,z},i)=>{
  const tower=new T.Mesh(mast,white);
  tower.position.set(x,height(x,z)+30,z);
  tower.rotation.y=1.22;
  const housing=new T.Mesh(primitives.box,white);
  housing.position.y=32.5;housing.scale.set(4,3.7,9);
  const rotor=new T.Mesh(hub,white);
  rotor.position.set(0,32.5,5);
  for(let j=0;j<3;j++){
   const arm=new T.Mesh(blade,white);arm.rotation.z=j*2*Math.PI/3;
   rotor.add(arm);
  }
  tower.add(housing,rotor);farm.add(tower);
  rotor.rotation.z=i*1.2;
  return rotor;
 });
 scene.add(farm);
 const cascade=new T.Group();
 cascade.name='Cachoeira do paredão';
 cascade.position.set(cascadeBank.x,tailwater.level,cascadeBank.z);
 cascade.rotation.y=cascadeBank.angle;
 const flow=flowingDrops(cascade,[-1,0,1].map(i=>({
  x:i*9,y:50,z:8,w:i===0?12:6,drop:50,reach:i===0?25:21
 })),4);
 cascade.getObjectByName('Cascatas')!.name='Queda do paredão';
 scene.add(cascade);
 const spillway=new T.Group();
 spillway.name='Vertedouro da Barragem do Horizonte';
 spillway.position.set(dam.x,tailwater.level,dam.z);
 const y=dam.level-tailwater.level-.65;
 const animate=flowingDrops(spillway,[-10,0,10].map(x=>({
  x,y,z:10.6,w:9.4,drop:y+.2,reach:52-Math.abs(x)*.28
 })),4);
 scene.add(spillway);
 return (x:number,z:number,time:number)=>{
  const d=Math.hypot(x-dam.x,z-dam.z);
  spillway.visible=d<920;
  cascade.visible=Math.hypot(x-cascadeBank.x,z-cascadeBank.z)<920;
  if(spillway.visible)animate(time*.001);
  if(cascade.visible)flow(time*.001);
  farm.visible=Math.abs(x+24670)<1100&&Math.abs(z+12120)<950;
  if(farm.visible)for(let i=0;i<rotors.length;i++)rotors[i].rotation.z=i*1.2+time*(.00051+i*.000019);
 };
}
