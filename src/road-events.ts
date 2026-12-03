import * as T from 'three';
import {adventure} from './adventure-tuning';
import {bridgeAt,deepWater,ground,nearestRoute,onCreekDeck,pois} from './terrain';
import {horizons,tracks} from './map-layout';
import type {Obstacle} from './world';
import type {Site} from './career';

const config=adventure.events;
type Point=Pick<Site,'x'|'z'>;
type Kind='log'|'closure'|'rocks'|'slide'|'sand';
const otherKinds:Kind[]=['log','rocks','slide','sand'];
export type RoadNotice={kind:Kind;x:number;z:number;angle:number;region:string;width?:number};
type Event={kind:Kind;group:T.Group;hits:Obstacle[];until:number;region:string;notice:RoadNotice};
const nextInterval=()=>config.interval+Math.random()*config.intervalJitter;
const circuit=tracks[0];
const span=circuit.width+1;
const closureTracks=new Set([circuit,...horizons.roads,horizons.bypass]);
// Side roads have a sample at least every four metres.
const junctionClearanceSq=(config.clearance+4)**2;
const sideRoads=tracks.filter(track=>track!==circuit);
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);

function pointAhead(points:T.Vector3[],start:number,offset:number,loop:boolean){
 const count=points.length-(loop?1:0),direction=Math.sign(offset);
 let index=start,remaining=Math.abs(offset);
 while(remaining>0){
  const next=loop?(index+direction+count)%count:index+direction;
  if(next<0||next>=count)return -1;
  remaining-=dist(points[index],points[next]);index=next;
 }
 return index;
}

export class RoadEvents{
 readonly active:Event[]=[];
 readonly hits:Obstacle[]=[];
 readonly closures:RoadNotice[]=[];
 readonly notices:RoadNotice[]=[];
 private elapsed=0;
 private next=nextInterval();
 private sequence=0;
 private recent=new Map<string,number>();
 private pool=new Map<Kind,T.Group[]>();
 private geometry=new Map<string,T.BufferGeometry>();
 private materials=new Map<number,T.MeshStandardMaterial>();
 constructor(private scene:T.Scene){}
 private object(kind:Kind){
  const cached=this.pool.get(kind)?.pop();if(cached)return cached;
  const group=new T.Group();group.name='Evento · '+kind;
  const piece=(shape:string,color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
   let geo=this.geometry.get(shape);
   if(!geo){
    geo=shape==='box'?new T.BoxGeometry():shape==='cone'?new T.ConeGeometry(.5,1,8):shape==='log'?new T.CylinderGeometry(.5,.5,1,8):new T.DodecahedronGeometry(.5);
    this.geometry.set(shape,geo);
   }
   if(!this.materials.has(color))this.materials.set(color,new T.MeshStandardMaterial({color,roughness:.95}));
   const m=new T.Mesh(geo,this.materials.get(color));m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;
  };
  if(kind!=='log'){
   for(const direction of [-1,1]){
    const z=direction*1.8;
    piece('box',0xef9c31,0,.76,z,span,.22,.14).name='crossbar';
    for(const side of [-1,0,1]){
     const x=side*(span/2-.35);
     piece('box',0x554539,x,.4,z,.14,.8,.16).name='barrier-post';
     piece('box',0xffead2,x,.76,z,.6,.23,.17).name='barrier-stripe';
    }
   }
  }
  if(kind==='log'){
   piece('log',0x65503c,0,.24,0,.54,span,.54).rotation.z=Math.PI/2;
   piece('log',0x66543e,-.25,.38,.20,.17,.8,.17).rotation.x=.9;
  }else if(kind==='closure'){
   piece('box',0xe8ac54,0,.65,0,1.75,.22,.14);
   for(const x of [-.67,.67]){piece('box',0x785f48,x,.34,0,.12,.66,.18);piece('cone',0xe77a31,x,.24,1.1,.43,.48,.43)}
  }else if(kind==='sand')piece('rock',0xe1c78d,0,.13,0,span,.38,3.3);
  else{
   if(kind==='slide')piece('rock',0xaa7953,0,.08,0,2.6,.58,3.6);
   for(const [x,z,r] of [[-.55,-.6,.63],[.45,.45,.74],[.1,1.15,.46]])piece('rock',0x786f60,x,r*.25,z,r,r*.82,r);
  }
  return group;
 }
 private remove(index:number){
  const [e]=this.active.splice(index,1);this.scene.remove(e.group);
  this.notices.splice(index,1);
  if(e.kind==='closure')this.closures.splice(this.closures.indexOf(e.notice),1);
  if(!this.pool.has(e.kind))this.pool.set(e.kind,[]);this.pool.get(e.kind)!.push(e.group);
  this.hits.length=0;for(const other of this.active)this.hits.push(...other.hits);
 }
 onSand(p:Point){return this.sandAt(p.x,p.z)}
 sandAt(x:number,z:number){return this.active.some(e=>e.kind==='sand'&&Math.hypot(x-e.group.position.x,z-e.group.position.z)<1.4)}
 update(dt:number,p:Point,heading:number,fixed:Obstacle[],protectedPoints:readonly Point[],peers:Iterable<{bike:{root:{position:Point}}}>=[],propose?:(e:RoadNotice)=>void,trafficNear?:(x:number,z:number,range:number)=>boolean){
  this.elapsed+=dt;
  for(let i=this.active.length-1;i>=0;i--){
   const e=this.active[i];
   if(e.until<=this.elapsed||((e.kind!=='closure'||e.until!==Infinity)&&protectedPoints.some(q=>dist(q,e.group.position)<config.clearance)))this.remove(i);
  }
  if(this.elapsed<this.next)return;
  this.next=this.elapsed+nextInterval();
  for(const [key,end] of this.recent)if(end<=this.elapsed)this.recent.delete(key);
  if(this.active.length>=config.max)return;
  const riders=Array.from(peers,peer=>peer.bike.root.position);
  const n=nearestRoute(p.x,p.z,12),points=n.track.points;
  if(!closureTracks.has(n.track)||n.distance>n.track.width)return;
  // The previous five-event rotation allocated one slot in five to closures.
  const closure=Math.random()<config.closureChance;
  if(!closure&&n.track!==circuit)return;
  const a=points[n.index],b=points[n.index+1];
  const forward=(b.x-a.x)*Math.sin(heading)+(b.z-a.z)*Math.cos(heading)>=0?1:-1;
  const offsets=closure?[255,325,390,-265,-350]:[58,82,100,-66,-88];
  for(const offset of offsets){
   const i=closure?pointAhead(points,n.index,offset*forward,n.track===circuit):n.index+offset*forward;
   if(i<2||i+2>=points.length)continue;
   const q=points[i],t=points[i+1],angle=Math.atan2(t.x-q.x,t.z-q.z);
   const x=q.x,z=q.z,at={x,z},range=dist(p,at);
   const region=Math.floor(x/config.regionSize)+','+Math.floor(z/config.regionSize);
   const ahead=((x-p.x)*Math.sin(heading)+(z-p.z)*Math.cos(heading))/range;
   if(range<config.sightDistance&&ahead>.95)continue;
   if(riders.some(r=>dist(r,at)<config.minDistance)||range<config.minDistance||range>config.spawnRange||this.recent.has(region)||n.track.width<5||bridgeAt(x,z)||deepWater(x,z))continue;
   const barrierSpan=closure?n.track.width+1:span;
   if(pois.some(v=>dist(v,at)<config.clearance)||protectedPoints.some(v=>dist(v,at)<config.clearance)||fixed.some(o=>dist(o,at)<o.r+barrierSpan/2+2))continue;
   // The outer circuit remains reachable in the opposite direction. Keep its junctions open.
   const otherRoads=n.track===circuit?sideRoads:tracks;
   if(otherRoads.some(track=>track!==n.track&&track.points.some(p=>(p.x-x)**2+(p.z-z)**2<junctionClearanceSq)))continue;
   if(closure){
    const before=points[i-2],after=points[i+2];
    const approach=Math.atan2(q.x-before.x,q.z-before.z),exit=Math.atan2(after.x-q.x,after.z-q.z);
    if(Math.cos(approach-exit)<.98||
      [before,q,after].some(point=>bridgeAt(point.x,point.z)||onCreekDeck(point.x,point.z)||deepWater(point.x,point.z))||
      trafficNear?.(x,z,config.closureTrafficClearance))continue;
   }
   const kind=closure?'closure':otherKinds[(this.sequence++ + Math.floor(Math.abs(q.x+q.z)/config.regionSize))%otherKinds.length];
   this.recent.set(region,this.elapsed+config.regionCooldown);
   const notice:RoadNotice={kind,x,z,angle,region,...(closure?{width:n.track.width}:{})};
   if(propose)propose(notice);else this.place(notice,this.elapsed+config.lifetime+Math.random()*config.extraLifetime);
   return;
  }
 }
 private place(notice:RoadNotice,until:number){
   const {kind,x,z,angle,region}=notice;
   const span=kind==='closure'?(notice.width??circuit.width)+1:circuit.width+1;
   const group=this.object(kind);group.position.set(x,ground(x,z),z);group.rotation.y=angle;this.scene.add(group);
   if(kind==='closure')for(const child of group.children){
    if(child.name==='crossbar')child.scale.x=span;
    else if(child.name==='barrier-post'||child.name==='barrier-stripe')child.position.x=Math.sign(child.position.x)*(span/2-.35);
   }
   const hits:Obstacle[]=[];
   const hit=(lx:number,lz:number,r:number)=>hits.push({x:x+lx*Math.cos(angle)+lz*Math.sin(angle),z:z+lz*Math.cos(angle)-lx*Math.sin(angle),r});
   const sections=Math.ceil(span/.7);
   for(let i=0;i<=sections;i++){
    const lateral=(i/sections-.5)*span;
    if(kind==='log')hit(lateral,0,.4);
    else {hit(lateral,-1.8,.4);hit(lateral,1.8,.4)}
   }
   this.active.push({kind,group,hits,until,region,notice});
   this.notices.push(notice);
   if(kind==='closure')this.closures.push(notice);
   this.hits.push(...hits);
 }
 clear(){while(this.active.length)this.remove(0);this.recent.clear();this.next=this.elapsed+nextInterval()}
 sync(notices:readonly RoadNotice[],player:Point,objective?:Point){
  const visible=notices.filter(e=>dist(e,player)<=config.removeDistance&&(e.kind==='closure'||!objective||dist(e,objective)>=config.clearance));
  for(let i=this.active.length-1;i>=0;i--)if(!visible.some(e=>e.region===this.active[i].region))this.remove(i);
  for(const e of visible)if(!this.active.some(a=>a.region===e.region)&&dist(e,player)>4)this.place(e,Infinity);
 }
 dispose(){
  while(this.active.length)this.remove(0);
  this.pool.clear();for(const g of this.geometry.values())g.dispose();for(const m of this.materials.values())m.dispose();
  this.geometry.clear();this.materials.clear();this.recent.clear();
 }
}
