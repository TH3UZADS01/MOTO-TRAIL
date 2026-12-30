import * as T from 'three';
import type {Batch} from './interior-scenery';
import {tracks,stations,villages} from './map-layout';
import {besideTrack,inSaoBento} from './alem-da-rodovia';
import {height,roadBed,groundOnRoute,deepWater,nearRoute} from './terrain';
import {basinNear,railSpan} from './interior-terrain';
import {cropRoads} from './biomes';

type Point={x:number;z:number};
type Add=(p:Point,draw:(b:Batch,detail:Batch)=>void)=>void;
type Shape=Parameters<Batch['part']>[0];
const tau=Math.PI*2,cream=0xffedc0,wood=0x663321,tile=0xb23e24,iron=0x413732;
const flowers=[0xffc312,0xf15a9f,0xfff7e8],tips=[0xffe658,0xff99c8,0xffffff];
export type Blossom=Point&{y:number;color:number;scale:number;dx:number;dz:number};
export type Grove=Map<string,Blossom[]>;
const offset=(p:Point,a:number,x:number,z:number)=>({
 x:p.x+x*Math.cos(a)+z*Math.sin(a),z:p.z-x*Math.sin(a)+z*Math.cos(a)
});

// These props use the cell's existing instance buffers. No obstacle, site
// or floor is registered for decorative parts.
function frame(b:Batch,p:Point,a=0,y=height(p.x,p.z)){
 return (type:Shape,x:number,h:number,z:number,w:number,t:number,d:number,c:number,yaw=0,tilt=0,roll=0)=>{
  const q=offset(p,a,x,z);
  b.part(type,q.x,y+h,q.z,w,t,d,c,a+yaw,false,tilt,roll);
 };
}

// Anchor a level plinth across the whole footprint, including the downhill corners.
function foundation(b:Batch,p:Point,yaw:number,w:number,d:number){
 let low=Infinity,high=-Infinity;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  const q=offset(p,yaw,w*i/4,d*j/4),y=height(q.x,q.z);
  low=Math.min(low,y);high=Math.max(high,y);
 }
 const top=high+.55,depth=top-low+.55;
 const part=frame(b,p,yaw,top);
 part('concrete',0,-depth/2,0,w,depth,d,0xac9678);
 part('concrete',0,-.16,0,w+.5,.32,d+.5,0xf0dbb2);
 return part;
}

export function bandstand(b:Batch,p:Point){
 const part=frame(b,p),paint=0x16746b;
 part('pole',0,.28,0,10,.52,10,0xb76b4d);
 part('pole',0,.58,0,9.65,.17,9.65,cream);
 for(let i=0;i<8;i++){
  const a=(i+.5)*tau/8,x=4.25*Math.cos(a),z=4.25*Math.sin(a);
  part('pole',x,2.93,z,.28,4.7,.28,cream);
  for(const h of [1.05,4.93])part('pole',x,h,z,.5,.78,.5,paint);
  if(i!==3&&i!==4){
   const mid=i*tau/8;
   for(const h of [.84,1.57])part('box',3.92*Math.cos(mid),h,3.92*Math.sin(mid),.16,.13,3.37,paint,-mid);
   for(let j=-3;j<=3;j++)part('pole',3.92*Math.cos(mid)-.39*j*Math.sin(mid),1.2,3.92*Math.sin(mid)+.39*j*Math.cos(mid),.105,.8,.105,cream);
  }
 }
 part('pole',0,5.28,0,11.2,.46,11.2,cream,Math.PI/8);
 part('octagon',0,6.97,0,11.9,3.1,11.9,paint,Math.PI/8);
 part('pole',0,8.39,0,2.1,1.05,2.1,cream);
 part('octagon',0,9.45,0,3.4,1.42,3.4,paint);
 part('pole',0,10.25,0,.13,1.4,.13,0xd3a045);
 part('flower',0,10.98,0,.29,.36,.29,0xffbe37);
 for(const side of [-1,1])for(let j=0;j<12;j++){
  part('flower',j*.68-3.8,.53,side*5.55,.59,.52,.57,0x418137);
  part('flower',j*.68-3.8,.94,side*5.55,.34,.23,.32,[0xff6045,0xffd456,0xff97aa][j%3]);
 }
}

export function marketHall(b:Batch,p:Point,a:number,w:number,d:number,h:number){
 const part=frame(b,p,a),y=height(p.x,p.z),front=d/2;
 // Preserve the original shop footprint and its delivery marker.
 b.part('stucco',p.x,y+h/2-.35,p.z,w,h+.7,d,0xe9bb72,a,true);
 part('stucco',0,5,0,w,5,d,0xe9bb72);
 for(const side of [-1,1]){
  part('terracotta',side*w*.26,8.7,1,w*.61,.42,d+4,tile,0,0,-side*.36);
  part('box',side*w*.43,3.75,front+.6,.65,7.65,1.35,cream);
  part('box',side*w*.32,2.1,front+.73,.28,4.25,1.45,0x227066);
  for(let k=0;k<3;k++)for(let j=0;j<=k;j++){
   const x=side*(.15*w+.79*j),z=front+1.24;
   part('timber',x,1.46-k*.54,z,.76,.5,.73,0xbd7941);
   for(const dh of [-.1,.1])part('box',x,1.46-k*.54+dh,z+.37,.68,.045,.03,wood);
   if(j===k)for(let l=-1;l<=1;l++)part('flower',x+.19*l,1.73-k*.54,z,.14,.13,.16,[0xe45724,0x8cce31,0xffbc21][k]);
  }
 }
 part('box',0,2.14,front+.05,w*.65,4.25,.09,0x241b1a);
 part('box',0,4.45,front+1.3,w+.85,.24,3.12,0x28796b);
 const q=offset(p,a,0,front+.22);
 b.board('MERCADO MUNICIPAL',q.x,y+6.03,q.z,w*.95,a,1.73);
}

export function ironCrossing(b:Batch){
 const a=railSpan.yaw;
 for(let i=0;i<36;i++){
  const p=offset(railSpan,i*tau/36,21+Math.sin(i)*2,0),y=height(p.x,p.z);
  if(y<11.9||nearRoute(p.x,p.z,6))continue;
  b.part('crown',p.x,y+.36,p.z,1.5,.92,1.23,i%2?0x508639:0x637434,i);
 }
 for(let z=-30;z<=30;z+=6){
  const q=offset(railSpan,a,0,z),y=roadBed(q.x,q.z),part=frame(b,q,a,y);
  for(const s of [-1,1]){
   part('box',s*2.1,3.55,0,.33,7.6,.34,iron);
   if(z===30)continue;
   for(const h of [.22,7.2])part('box',s*2.1,h,3,.41,.5,6.1,0x753e29);
   part('box',s*2.1,3.7,3,.26,.28,9.2,iron,0,z%12?.86:-.86);
  }
  part('box',0,7.1,0,4.65,.34,.43,iron);
 }
 const part=frame(b,railSpan,a,roadBed(railSpan.x,railSpan.z));
 part('box',0,1.04,0,3,.4,14,iron);
 part('box',0,2.65,0,2.97,3.05,13.6,0xa04825);
 part('box',0,4.25,0,3.24,.32,14,0x553326);
 for(const side of [-1,1]){
  for(let i=-6;i<=6;i++)part('box',side*1.52,2.65,i,.13,3.06,.13,0x642f1a);
  for(const z of [-5,-3.6,3.6,5])part('log',side*.86,.66,z,.39,1.08,1.08,iron);
  part('box',side*1.6,2.56,0,.1,2.72,2.35,0x482c20);
 }
}

function farmBuildings(b:Batch,p:Point,a:number,mill=false){
 const part=frame(b,p,a);
 part('stucco',0,3.25,0,32,10,15,mill?cream:0xb4432d);
 for(const s of [-1,1]){
  part('terracotta',0,10,s*4.2,35,.52,9.5,mill?tile:0x58747a,0,s*.39);
  for(let i=-12;i<=12;i+=4){
   part('box',i,4.25,s*7.54,2,3.6,.23,mill?0x277488:cream);
   part('pole',i,3.5,s*10,.46,8,.46,cream);
  }
  part('terracotta',0,7.56,s*9,34,.25,4,tile,0,s*.18);
 }
 if(mill){
  for(let i=0;i<16;i++){
   const w=5.6-i*.19;
   part('pole',10,1+3*i,-11,w,3.18,w,i%3?0xb34c2b:0x843822);
  }
  part('pole',10,48,-11,3.8,1.8,3.8,iron);
  const water=basinNear(p.x,p.z,15)!;
  const wheel=frame(b,p,a,water.level-.47);
  for(let i=0;i<20;i++){
   const t=i*tau/20;
   wheel('timber',-18,5.1+5*Math.cos(t),5*Math.sin(t),3.65,.4,1.65,wood,0,t);
   if(i<10)wheel('timber',-19.5,5.1,0,.27,10,.33,0xa86a38,0,t);
  }
  wheel('log',-18,5.1,0,5,1.4,1.4,iron);
 }else for(let i=0;i<2;i++){
  const x=23+i*11,h=23+i*5;
  part('pole',x,h/2-1,0,9,h+2,9,0xcbd6cf);
  for(let j=2;j<h;j+=4)part('pole',x,j,0,9.45,.36,9.45,0x647477);
  part('octagon',x,h+2,0,10.6,4.5,10.6,tile);
 }
}

// Four rough rings on each face leave a real opening through the rock.
// The silhouette and the illuminated interior share an irregular rim.
function piercedRock(b:Batch,p:Point){
 const vertices:number[]=[],colors:number[]=[],n=30;
 const ring=(i:number,k:number)=>{
  const a=i*tau/n,outer=k===0||k===5,edge=k===1||k===4;
  const jitter=1+.061*Math.cos(5*a)+.046*Math.sin(9*a)+.03*Math.sin(13*a+k);
  const r=jitter*(outer?1:edge?.86:.36);
  return new T.Vector3((outer?68:62)*r*Math.cos(a)+7*Math.sin(a),
   (Math.sin(a)<0&&outer?101:59)*r*Math.sin(a)+3*Math.cos(3*a),
   (k<3?1:-1)*((outer?8:edge?19:12)+3*Math.sin(4*a+k)));
 };
 const band=[0x975037,0xe19359,0x6e382d,0xb06443,0x884736,0x924a2a];
 for(let k=0;k<6;k++)for(let i=0;i<n;i++){
  const j=(k+1)%6,a=ring(i,k),c=ring(i+1,k),d=ring(i+1,j),e=ring(i,j);
  const col=new T.Color(band[k]).multiplyScalar(.92+.12*Math.sin(i*9+k));
  for(const v of [a,c,d,a,d,e]){vertices.push(v.x,v.y,v.z);colors.push(col.r,col.g,col.b)}
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const rock=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95}));
 rock.name='Pedra Furada';rock.position.set(p.x,height(p.x,p.z)+57,p.z);
 rock.rotation.y=1.01+Math.PI;rock.castShadow=rock.receiveShadow=true;b.group.add(rock);
}

function floweringTree(b:Batch,p:Point,color:number,tip:number,s:number,spread=1){
 const part=frame(b,p);
 part('pole',0,2.65*s,0,.65*s,6.4*s,.74*s,wood);
 for(let i=0;i<6;i++){
  const a=tau*i/6+.32,x=Math.cos(a)*s,z=Math.sin(a)*s,h=7.2+.74*Math.sin(i*4);
  part('pole',x*1.14*spread,5.32*s,z*1.14*spread,.31*s,4.1*s*spread,.32*s,wood,-a,0,-.72);
  part('flower',x*2.44*spread,h*s,z*2.44*spread,3.35*s*spread,2.17*s,3.15*s*spread,color,a);
  part('flower',x*3.9*spread,(h+.66)*s,z*3.9*spread,1.73*s*spread,1.52*s,1.94*s*spread,tip,a);
 }
 part('flower',0,8.93*s,0,4.21*s*spread,2.3*s,4*s*spread,tip);
}

function thornScrub(b:Batch,p:Point,k:number){
 const part=frame(b,p,k),s=.85+.3*Math.sin(k*14);
 if(k%5===0){
  // The leaning fork and the flat umbrella of an umbuzeiro.
  part('pole',0,1.36,0,1.26,4.6,1.31,wood,0,0,.41);
  part('pole',-.21,3.95,0,.86,3.5,.83,wood,0,0,-.65);
  for(let i=0;i<6;i++){
   const a=i*tau/6;
   part('pole',1.75*Math.cos(a),5.5,1.75*Math.sin(a),.42,5,.43,wood,-a,0,-1);
   part('flower',4*Math.cos(a),6.64+Math.sin(i*5),4*Math.sin(a),4.64,1.86,3.6,i%2?0x707c22:0x99a236,a);
  }
 }else if(k%3===0){
  for(let i=-4;i<=4;i++){
   const h=5.5-Math.abs(i)*.57;
   part('pole',i*.52,h*.43,Math.sin(i*7),.47,h,.5,0x42805c,0,.24*Math.sin(i),-i*.2);
  }
 }else{
  const h=(k%2?10:14)*s;
  part('pole',0,h*.46,0,1,h*1.11,1.02,0x226948);
  for(const side of [-1,1]){
   const y=h*(.4+side*.091);
   part('pole',side,y,0,.69,2.85,.73,0x387954,0,0,side*1.22);
   part('pole',side*2.12,y+1.96,0,.72,4.12,.72,0x398659);
   part('flower',side*2.12,y+4,0,.44,.34,.42,0xff5772);
  }
 }
}

export function regionalScenery(add:Add,clear:(x:number,z:number)=>boolean){
 const blossoms:Grove=new Map();
 const valid=(p:Point,d:number)=>!inSaoBento(p)&&!nearRoute(p.x,p.z,d)&&!deepWater(p.x,p.z)&&clear(p.x,p.z)
  &&!stations.some(s=>Math.abs(p.x-s.x)<55&&Math.abs(p.z-s.z)<55);
 function plantIpe(p:Point&{angle:number},center:Point,side:number,width:number,i:number,k:number,roadId?:string,s=1.1+.16*Math.cos(k*9)){
  const color=flowers[k%3];
  const key=Math.floor(p.x/48)+','+Math.floor(p.z/48);
  const list=blossoms.get(key)??[];
  list.push({...p,color,y:height(p.x,p.z),scale:s,dx:center.x-p.x,dz:center.z-p.z});blossoms.set(key,list);
  add(p,(b,near)=>{
   floweringTree(b,p,color,tips[k%3],s);
   for(let j=0;j<14;j++){
    const inward=((j+.5*Math.sin(i+j))/14)**2;
    const r=offset(center,p.angle,side*width*.5*(1-inward),7*Math.sin(j*8+i+side*1.7));
    const y=roadId?groundOnRoute(r.x,r.z,roadId):height(r.x,r.z)+.09;
    near.part('litter',r.x,y+.033,r.z,1.12,1,.85,j%3?color:tips[k%3],i+j);
   }
   for(let j=0;j<32;j++){
    const r=offset(p,j*2.4+i,Math.sqrt(j)*.84,0);
    near.part('litter',r.x,height(r.x,r.z)+.043,r.z,1,1,1,j%6===0?0x8aa341:j%3?color:tips[k%3],j);
   }
  });
 }
 // Frame the existing cobbled street. Leave space for the shop, bench and cross street.
 const village=villages[0];
 for(const side of [-1,1])for(const [i,dz] of (side<0?[-18,18,35]:[-29,-13,13,28]).entries()){
  const center={x:village.x+10,z:village.z+dz};
  const p={x:center.x+side*6.3,z:center.z,angle:0};
  if(!nearRoute(p.x,p.z,7))plantIpe(p,center,side,8,i,i+(side>0?1:0),undefined,.94);
 }
 const rock={x:3844,z:-2218};
 add(rock,b=>piercedRock(b,rock));
 const summit={x:-23848,z:-12142};
 add(summit,b=>{
  const part=foundation(b,summit,1.29,13,13);
  part('concrete',0,.5,0,8,1,8,cream);
  part('box',0,29.5,0,4,57,3,0xffffff);
  part('box',0,42,0,33,4.5,3.3,0xffffff);
  const chapel=foundation(b,offset(summit,1.29,4,20),.87,11,16);
  chapel('stucco',0,3.35,0,10,6.7,14,cream);
  for(const side of [-1,1]){
   chapel('terracotta',side*2.7,7.96,0,6.7,.47,16,tile,0,0,-side*.54);
   chapel('box',side*3.4,3,7.04,1.25,2.7,.15,0x296370);
  }
  for(let i=0;i<6;i++)chapel('stucco',0,6.86+i*.33,0,9.45-i*1.64,.35,14,cream);
  chapel('box',0,2.5,7.05,3.5,5,.17,wood);
  chapel('box',0,9.75,6.8,.3,3,.3,cream);chapel('box',0,10.15,6.8,1.8,.3,.3,cream);
  for(let i=0;i<5;i++)chapel('concrete',0,-.22-i*.3,8.5+i*.52,5.2,.44,.54,0xdfcbab);
 });
 const mill={x:-21594,z:-8160};
 add(mill,b=>farmBuildings(b,mill,0,true));
 for(const t of tracks){
  if(t.id==='ridge'){
   for(let i=96;i<t.points.length-18;i+=4)for(const side of [-1,1]){
    const k=i/4+(side===1?11:0),p=besideTrack(t,i,side*(15+8*Math.sin(k*3.7)));
    if(valid(p,6))add(p,b=>thornScrub(b,p,k));
    if(i<294||i>408||side===1)continue;
    const a=besideTrack(t,i,-6.4);
    add(a,(_,detail)=>{
     for(let j=0;j<4;j++){
      const r=besideTrack(t,i+j,-6.4),s=besideTrack(t,i+j+1,-6.4);
      for(let v=0;v<6;v++){
       const x=r.x+(s.x-r.x)*v/6,z=r.z+(s.z-r.z)*v/6;
       detail.part('pole',x,height(x,z)+.74,z,.16,1.8+.32*Math.sin(j+v),.15,wood,r.angle,false,0,.16*Math.cos(v));
      }
      detail.part('timber',r.x,height(r.x,r.z)+1.12,r.z,.13,.14,4.3,wood,r.angle);
     }
    });
   }
  }
  if(cropRoads.has(t.id)){
   for(let i=136;i<t.points.length-50;i+=328){
    const p=besideTrack(t,i,i%3?104:-102);
    if(valid(p,42))add(p,b=>farmBuildings(b,p,p.angle+Math.PI/2));
   }
   if(t.id==='roca'||t.id==='via-da-estacao'||t.id==='baixio'){
    const cashew=t.id==='via-da-estacao',end=t.points[0];
    const p=Array.from({length:32},(_,i)=>offset(end,i*tau/16,i<16?23:34,0)).find(q=>valid(q,12));
    if(p)add(p,b=>{
     floweringTree(b,p,cashew?0x437f29:0xee2813,cashew?0x8ea532:0xff5021,2.1,1.58);
     if(cashew)for(let i=0;i<15;i++)frame(b,p)('flower',13*Math.cos(i*2),12+Math.sin(i),13*Math.sin(i*2),.55,.85,.51,0xff9932);
    });
   }
  }
  if(!['main','rodovia-poente','estrada-capela','roca','baixio','farm','fields','via-da-estacao','atalho-pasto','vale-milho'].includes(t.id))continue;
  const gap=t.id==='main'?6:4;
  for(let i=18;i<t.points.length-16;i+=gap){
   const onAvenue=t.id==='rodovia-poente'&&(i<102||i>2010&&i<2220)||t.id==='main'&&i>t.points.length-124;
   if(!onAvenue&&(i%394>112||i%394<30))continue;
   for(const side of [-1,1]){
    const p=besideTrack(t,i,side*(t.width/2+(cropRoads.has(t.id)?3.1:5.1)));
    if(!valid(p,t.width/2+1.2))continue;
    plantIpe(p,t.points[i],side,t.width,i,Math.floor(i/gap)+(side>0?1:0),t.id);
   }
  }
 }
 return blossoms;
}
