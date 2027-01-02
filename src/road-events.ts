import {addRocks,RockBatch,type RockPose} from './rocks';
import {natureMaterial} from './nature-materials';
import * as T from 'three';
import {adventure} from './adventure-tuning';
import {bridgeAt,deepWater,ground,nearestRoute,onCreekDeck,pois} from './terrain';
import {horizons,tracks,type Track} from './map-layout';
import {guardrailSide,hasGuardrail} from './road-shoulder';
import {blocked} from './obstacle';
import type {Obstacle} from './world';
import type {Site} from './career';
import {accident,capybaras,fallenTree,works} from './road-scenes';
import {coneEnd,bypassOffset,coneSpacing,mergeEnd} from './work-zone.mjs';

const config=adventure.events;
type Point=Pick<Site,'x'|'z'>;
type Kind='log'|'closure'|'rocks'|'slide'|'sand'|'tree'|'accident'|'animals';
const otherKinds:Kind[]=['rocks','slide','sand'];
export type RoadNotice={kind:Kind;x:number;z:number;angle:number;region:string;width?:number;crossingAt?:number};
type Event={kind:Kind;group:T.Group;hits:Obstacle[];until:number;region:string;notice:RoadNotice};
function local(p:RoadNotice,x:number,z:number){
 const c=Math.cos(p.angle),s=Math.sin(p.angle);
 return {x:p.x+x*c+z*s,z:p.z+z*c-x*s};
}
function clearShoulder(p:RoadNotice,fixed:Obstacle[],track:Track,index:number,direction:number){
 const side=p.kind==='tree'?-1:1,edge=(p.width??circuit.width)/2;
 const end=p.kind==='closure'?coneEnd:mergeEnd;
 if(hasGuardrail(track)){
  const first=pointAhead(track.points,index,-end,false),last=pointAhead(track.points,index,end,false);
  if(first<0||last<0)return false;
  for(let i=first-first%2;i<last&&i+2<track.points.length;i+=2)
   if(guardrailSide(track,i)===side*direction)return false;
 }
 const base=ground(p.x,p.z);
 for(let z=-end;z<=end;z+=2){
  // Unmarked bypasses fan out to both lanes. Check the entire swept width
  // using the same trajectory the traffic simulation will follow.
  const x=bypassOffset(p.kind,edge*2,z);
  const spread=bypassOffset(p.kind,edge*2,z,edge/2)-x;
  const radius=p.kind==='closure'?coneSpacing+.25:spread+1.7;
  const q=local(p,x,z);
  if(fixed.some(o=>blocked(o,q.x,q.z,radius)))return false;
  if(Math.abs(z)===end&&nearestRoute(q.x,q.z,edge).distance>edge-(p.kind==='closure'?coneSpacing:edge/2))return false;
  const center=ground(q.x,q.z);
  const margin=p.kind==='closure'?coneSpacing:radius;
  for(const offset of [-margin,0,margin]){
   const point=offset?local(p,x+offset,z):q;
   const y=offset?ground(point.x,point.z):center;
   if(deepWater(point.x,point.z)||bridgeAt(point.x,point.z)||onCreekDeck(point.x,point.z)||
      Math.abs(y-base)>1.2||Math.abs(y-center)>.55)return false;
  }
 }
 return true;
}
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
 private storm=false;
 private treeUntil=0;
 private recent=new Map<string,number>();
 private pool=new Map<string,T.Group[]>();
 private geometry=new Map<string,T.BufferGeometry>();
 private materials=new Map<number,T.MeshStandardMaterial>();
 constructor(private scene:T.Scene){}
 private object(kind:Kind,width:number){
  const key=kind+width;
  const cached=this.pool.get(key)?.pop();if(cached)return cached;
  const group=new T.Group(),span=width+1;group.name='Evento · '+kind;
  group.userData.key=key;
  const piece=(shape:string,color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
   let geo=this.geometry.get(shape);
   if(!geo){
    geo=shape==='box'?new T.BoxGeometry():shape==='cone'?new T.ConeGeometry(.5,1,8):shape==='log'?new T.CylinderGeometry(.5,.5,1,8):new T.DodecahedronGeometry(.5);
    this.geometry.set(shape,geo);
   }
   // Cones and animals reuse the same primitives as fallen trees and rocks.
   let material=this.materials.get(color);
   if((kind==='tree'||kind==='log')&&shape==='log')material=natureMaterial(h<.1?'rings':'bark',color);
   else if(kind==='tree'&&shape==='rock')material=natureMaterial('leaves',color);
   if(!material){
    material=new T.MeshStandardMaterial({color,roughness:.95});
    this.materials.set(color,material);
   }
   const m=new T.Mesh(geo,material);m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;
  };
  if(kind==='accident')accident(piece,width);
  else if(kind==='animals')capybaras(piece,group);
  else if(kind==='tree')fallenTree(piece,width);
  else if(kind!=='log'){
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
   works(piece,width);
  }else if(kind==='sand')piece('rock',0xe1c78d,0,.13,0,span,.38,3.3);
  else if(kind==='slide'||kind==='rocks'){
   const stones:RockPose[]=[];
   if(kind==='slide')stones.push({matrix:new T.Matrix4().makeScale(2.6,.58,3.6).setPosition(0,.08,0),color:0xaa7953});
   for(const [x,z,r] of [[-.55,-.6,.63],[.45,.45,.74],[.1,1.15,.46]]){
    stones.push({matrix:new T.Matrix4().makeScale(r,r*.82,r).setPosition(x,r*.25,z),color:0x786f60});
   }
   addRocks(group,stones,false,'event');
  }
  return group;
 }
 private remove(index:number){
  const [e]=this.active.splice(index,1);this.scene.remove(e.group);
  this.notices.splice(index,1);
  if(e.kind==='closure')this.closures.splice(this.closures.indexOf(e.notice),1);
  const key=e.group.userData.key;
  if(!this.pool.has(key))this.pool.set(key,[]);this.pool.get(key)!.push(e.group);
  this.hits.length=0;for(const other of this.active)this.hits.push(...other.hits);
 }
 onSand(p:Point){return this.sandAt(p.x,p.z)}
 sandAt(x:number,z:number){return this.active.some(e=>e.kind==='sand'&&Math.hypot(x-e.group.position.x,z-e.group.position.z)<1.4)}
 private animate(e:Event,now:number){
  if(e.kind==='accident'){
   for(const light of e.group.children)if(light.name==='beacon')light.visible=(now%1000<500)===(light.position.x>0);
  }
  if(e.kind!=='animals')return;
  const n=e.notice,seconds=n.crossingAt===undefined?0:Math.max(0,(now-n.crossingAt)/1000);
  const width=(n.width??circuit.width)+5;
  e.group.children.forEach((animal,i)=>{
   const progress=T.MathUtils.clamp((seconds-i*1.35)/8,0,1);
   const x=width*(progress-.5),z=(i-1)*1.22;
   const q=local(n,x,z);
   animal.position.set(x,ground(q.x,q.z)-e.group.position.y,z);
   const swing=progress>0&&progress<1?Math.sin(seconds*12+i)*.54:0;
   for(const part of animal.children)if(part.userData.step)part.rotation.z=swing*part.userData.step;
   Object.assign(e.hits[i],q);
  });
 }
 update(dt:number,p:Point,heading:number,fixed:Obstacle[],protectedPoints:readonly Point[],peers:Iterable<{bike:{root:{position:Point}}}>=[],propose?:(e:RoadNotice)=>void,trafficNear?:(x:number,z:number,range:number)=>boolean,rain=0,serverTime=Date.now()){
  this.elapsed+=dt;
  if(this.storm&&rain<=.68){
   this.treeUntil=this.elapsed+420;
   this.next=Math.min(this.next,this.elapsed+12);
  }
  this.storm=rain>.68;
  for(let i=this.active.length-1;i>=0;i--){
   const e=this.active[i];
   if(e.until<=this.elapsed||(e.until!==Infinity&&protectedPoints.some(q=>dist(q,e.group.position)<config.clearance))){this.remove(i);continue}
   const range=dist(p,e.notice);
   if(e.kind==='rocks'||e.kind==='slide')for(const child of e.group.children){
    if(child instanceof RockBatch)child.selectLevel(range);
   }
   if(e.kind==='animals'&&e.until!==Infinity&&e.notice.crossingAt===undefined&&range<=config.crossingRange){
    e.notice.crossingAt=this.elapsed*1000;
    e.until=this.elapsed+config.crossingSeconds;
   }
   this.animate(e,e.until===Infinity?serverTime:this.elapsed*1000);
  }
  if(this.elapsed<this.next)return;
  this.next=this.elapsed+15;
  for(const [key,end] of this.recent)if(end<=this.elapsed)this.recent.delete(key);
  if(this.active.length>=config.max)return;
  const riders=Array.from(peers,peer=>peer.bike.root.position);
  const n=nearestRoute(p.x,p.z,12),points=n.track.points;
  if(!closureTracks.has(n.track)||n.distance>n.track.width)return;
  const roll=Math.random();
  const special=!this.storm&&this.treeUntil>this.elapsed?'tree':roll<config.closureChance?'closure':roll<.4?undefined:roll<.7?'accident':'animals';
  if(!special&&n.track!==circuit)return;
  const a=points[n.index],b=points[n.index+1];
  const forward=(b.x-a.x)*Math.sin(heading)+(b.z-a.z)*Math.cos(heading)>=0?1:-1;
  const offsets=special?[255,325,390]:[58,82,100,-66,-88];
  for(const offset of offsets){
   const i=special?pointAhead(points,n.index,offset*forward,n.track===circuit):n.index+offset*forward;
   if(i<2||i+2>=points.length)continue;
   const q=points[i],t=points[i+1],angle=Math.atan2(t.x-q.x,t.z-q.z);
   const x=q.x,z=q.z,at={x,z},range=dist(p,at);
   const region=Math.floor(x/config.regionSize)+','+Math.floor(z/config.regionSize);
   const ahead=((x-p.x)*Math.sin(heading)+(z-p.z)*Math.cos(heading))/range;
   if(range<config.sightDistance&&ahead>.95)continue;
   if(riders.some(r=>dist(r,at)<config.minDistance)||range<config.minDistance||range>config.spawnRange||this.recent.has(region)||n.track.width<5||bridgeAt(x,z)||deepWater(x,z))continue;
   const barrierSpan=special?n.track.width+1:span;
   if(pois.some(v=>dist(v,at)<config.clearance)||protectedPoints.some(v=>dist(v,at)<config.clearance)||fixed.some(o=>dist(o,at)<o.r+barrierSpan/2+2))continue;
   // The outer circuit remains reachable in the opposite direction. Keep its junctions open.
   const otherRoads=n.track===circuit?sideRoads:tracks;
   if(otherRoads.some(track=>track!==n.track&&track.points.some(p=>(p.x-x)**2+(p.z-z)**2<junctionClearanceSq)))continue;
   if(trafficNear?.(x,z,config.closureTrafficClearance))continue;
   if(special){
    const before=points[i-2],after=points[i+2];
    const approach=Math.atan2(q.x-before.x,q.z-before.z),exit=Math.atan2(after.x-q.x,after.z-q.z);
    if(Math.cos(approach-exit)<.98||
      [before,q,after].some(point=>bridgeAt(point.x,point.z)||onCreekDeck(point.x,point.z)||deepWater(point.x,point.z)))continue;
   }
   const kind=special??otherKinds[(this.sequence++ + Math.floor(Math.abs(q.x+q.z)/config.regionSize))%otherKinds.length];
   const notice:RoadNotice={kind,x,z,angle,region,...(special?{width:n.track.width}:{})};
   if(kind!=='animals'&&kind!=='accident'&&!clearShoulder(notice,fixed,n.track,i,1)){
    // Rotate the entire layout so signs, cones and traffic share one bypass.
    notice.angle=angle<0?angle+Math.PI:angle-Math.PI;
    if(!clearShoulder(notice,fixed,n.track,i,-1))continue;
   }
   this.next=this.elapsed+nextInterval();
   if(kind==='tree')this.treeUntil=0;
   this.recent.set(region,this.elapsed+config.regionCooldown);
   if(propose)propose(notice);else this.place(notice,this.elapsed+config.lifetime+Math.random()*config.extraLifetime);
   return;
  }
 }
 private place(notice:RoadNotice,until:number,now=this.elapsed*1000){
   const {kind,x,z,angle,region}=notice;
   const width=notice.width??circuit.width,span=width+1;
   const group=this.object(kind,width);group.position.set(x,ground(x,z),z);group.rotation.y=angle;this.scene.add(group);
   if(kind==='closure'||kind==='accident')for(const child of group.children){
    const q=local(notice,child.position.x,child.position.z);
    child.userData.baseY??=child.position.y;
    child.position.y=child.userData.baseY+ground(q.x,q.z)-group.position.y;
   }
   const hits:Obstacle[]=[];
   const hit=(lx:number,lz:number,r:number)=>hits.push({x:x+lx*Math.cos(angle)+lz*Math.sin(angle),z:z+lz*Math.cos(angle)-lx*Math.sin(angle),r});
   const sections=Math.ceil(span/.7);
   if(kind==='accident'){
    for(let i=-3.5;i<=1;i+=.75)hit(width/4+.2,i,1.04);
    for(let i=3;i<=5;i+=.5)hit(width/4+.45,i,.87);
   }else if(kind==='animals'){
    for(const radius of [.52,.39,.39])hit(0,0,radius);
   }else for(let i=0;i<=sections;i++){
    const lateral=(i/sections-.5)*span;
    if(kind==='log'||kind==='tree')hit(lateral,0,.4);
    else {hit(lateral,-1.8,.4);hit(lateral,1.8,.4)}
   }
   const event={kind,group,hits,until,region,notice};
   this.animate(event,now);
   this.active.push(event);
   this.notices.push(notice);
   if(kind==='closure')this.closures.push(notice);
   this.hits.push(...hits);
 }
 clear(){while(this.active.length)this.remove(0);this.recent.clear();this.storm=false;this.treeUntil=0;this.next=this.elapsed+nextInterval()}
 sync(notices:readonly RoadNotice[],player:Point,objective?:Point,now=Date.now()){
  const visible=notices.filter(e=>dist(e,player)<=config.removeDistance&&(e.width!==undefined||e.kind==='closure'||!objective||dist(e,objective)>=config.clearance));
  for(let i=this.active.length-1;i>=0;i--)if(!visible.some(e=>e.region===this.active[i].region))this.remove(i);
  for(const e of visible){
   const existing=this.active.find(a=>a.region===e.region);
   if(existing)existing.notice.crossingAt=e.crossingAt;
   else if(dist(e,player)>4)this.place({...e},Infinity,now);
  }
 }
 dispose(){
  while(this.active.length)this.remove(0);
  for(const groups of this.pool.values())for(const group of groups){
   for(const child of group.children)if(child instanceof RockBatch)child.dispose();
  }
  this.pool.clear();for(const g of this.geometry.values())g.dispose();for(const m of this.materials.values())m.dispose();
  this.geometry.clear();this.materials.clear();this.recent.clear();
 }
}
