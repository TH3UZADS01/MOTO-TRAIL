import {placeRadars} from '../src/radars';
import { routes, groundOnRoute, nearest, villages } from '../src/terrain';
import { Vector3 } from 'three';
import { writeFileSync } from 'node:fs';
import {speedHumps} from '../src/speed-humps';
import {BRISA_VIADUCT,interior} from '../src/map-layout';
import {town} from '../src/alem-da-rodovia';

// Split only at surveyed junctions. An endpoint can meet an interior sample of
// another road. The camping road also passes through a surveyed main-road anchor.
const roads=routes.filter(r=>r.roadClass!=='trilha'&&!r.privateAccess).map(r=>({...r,points:r.points.filter((p,i)=>!i||p.distanceTo(r.points[i-1])>.01)}));
function surveyTraffic(roads:typeof routes,urban:boolean){
const cuts=roads.map(()=>new Map<number,number>());
const junctions:Vector3[]=[];
function register(p:Vector3){
 let node=junctions.findIndex(q=>q.distanceTo(p)<3);
 if(node<0){node=junctions.length;junctions.push(p);}
 roads.forEach((road,r)=>{
  let best=-1,d=3;
  road.points.forEach((q,i)=>{const delta=q.distanceTo(p);if(delta<d){best=i;d=delta;}});
  if(best>=0)cuts[r].set(best,node);
  if(road.points[0].distanceTo(p)<3)cuts[r].set(0,node);
  if(road.points.at(-1)!.distanceTo(p)<3)cuts[r].set(road.points.length-1,node);
 });
}
for(const road of roads){register(road.points[0]);register(road.points.at(-1)!);}
if(urban)for(const p of interior.junctions)register(p.clone().setY(groundOnRoute(p.x,p.z,'bento')));
if(urban)for(const road of roads.filter(r=>r.id.startsWith('brisa-acesso-'))){
 const cross=road.points.find(p=>p.x===6150);
 if(cross)register(cross);
}
const main=roads.find(r=>r.id==='main')!,camp=roads.find(r=>r.id==='camp')!;
for(const p of camp.points){
 if(main.points.some(q=>Math.abs(q.x-p.x)<2 && q.distanceTo(p)<2)){register(p);break;}
}
type Edge={road:string;dir:number;width:number;from:number;to:number;points:Vector3[]};
const backwards=new Map<Edge,Edge>();
const outgoing=junctions.map(()=>[] as Edge[]);
for(const [r,road] of roads.entries()){
 const nodes=[...cuts[r]].sort(([a],[b])=>a-b);
 for(let i=1;i<nodes.length;i++){
  const [lo,from]=nodes[i-1],[hi,to]=nodes[i],points=road.points.slice(lo,hi+1);
  if(points.length<3)throw Error('Degenerate junction on '+road.id);
  const forward={road:road.id,dir:1,width:road.width,from,to,points};
  const backward={road:road.id,dir:-1,width:road.width,from:to,to:from,points:[...points].reverse()};
  outgoing[from].push(forward);outgoing[to].push(backward);
  backwards.set(forward,backward);backwards.set(backward,forward);
 }
}
// Pair arrivals and departures in angular order, so only a dead end requires
// a U-turn. Merge the resulting loops via real junctions into one itinerary.
// The three ends of the interchange are Y forks. Each outside approach
// serves two legal movements. Visit it twice rather than joining the two
// diverging arms with a hairpin just to complete an Euler circuit.
const ramp=outgoing.flat().find(e=>e.road===BRISA_VIADUCT&&e.dir===1)!;
const oldFork=outgoing[ramp.from].find(e=>e.road==='coast'&&e.dir===1)!.to;
const trunkAt=new Map([[ramp.from,['coast',-1]],[ramp.to,['main',-1]],[oldFork,['main',1]]] as const);
const shared=new Set<Vector3[]>();
for(const [node,[road,dir]] of trunkAt){
 const trunk=outgoing[node].find(e=>e.road===road&&e.dir===dir)!;
 const back=backwards.get(trunk)!,a={...trunk},b={...back};
 outgoing[node].push(a);outgoing[b.from].push(b);
 backwards.set(a,b);backwards.set(b,a);
 shared.add(a.points);shared.add(b.points);
}
const bearing=(e:Edge)=>Math.atan2(e.points[1].x-e.points[0].x,e.points[1].z-e.points[0].z);
const reverse=(e:Edge)=>backwards.get(e)!;
function legal(a:Edge,b:Edge){
 const trunk=trunkAt.get(a.to);
 if(trunk){
  const onTrunk=(out:Edge)=>out.road===trunk[0]&&out.dir===trunk[1];
  return onTrunk(reverse(a))!==onTrunk(b);
 }
 return true;
}
const successor=new Map<Edge,Edge>();
for(const branches of outgoing){
 branches.sort((a,b)=>bearing(a)-bearing(b));
 const ordered=[...branches.slice(Math.floor(branches.length/2)),...branches.slice(0,Math.floor(branches.length/2))];
 function pair(i:number,free:Edge[]):boolean{
  if(i===branches.length)return true;
  const incoming=reverse(branches[i]);
  for(const exit of [ordered[i],...free]){
   if(!free.includes(exit)||!legal(incoming,exit))continue;
   if(pair(i+1,free.filter(e=>e!==exit))){successor.set(incoming,exit);return true;}
  }
  return false;
 }
 if(!pair(0,branches))throw Error('No legal lane pairing at '+branches[0].from);
}
const edges=outgoing.flat();
function circuits(){
 const visited=new Set<Edge>(),cycles:Edge[][]=[];
 for(const start of edges){
  if(visited.has(start))continue;
  const cycle:Edge[]=[];
  for(let e=start;!visited.has(e);e=successor.get(e)!){cycle.push(e);visited.add(e);}
  cycles.push(cycle);
 }
 return cycles;
}
let cycles=circuits();
while(cycles.length>1){
 let pair:[Edge,Edge]|undefined,score=Infinity;
 for(const a of cycles[0])for(const cycle of cycles.slice(1))for(const b of cycle){
  if(a.to!==b.to)continue;
  const nextA=successor.get(b)!,nextB=successor.get(a)!;
  if(!legal(a,nextA)||!legal(b,nextB))continue;
  const penalty=Number(reverse(a).points===nextA.points)+Number(reverse(b).points===nextB.points);
  if(penalty<score){score=penalty;pair=[a,b];}
 }
 if(!pair)throw Error('Disconnected traffic network');
 const [a,b]=pair,tmp=successor.get(a)!;
 successor.set(a,successor.get(b)!);successor.set(b,tmp);
 cycles=circuits();
}
const tour=cycles[0];
const centerLines=new Map(roads.map(road=>[road.id,road]));
const direction=(a:Vector3,b:Vector3)=>b.clone().sub(a).setY(0).normalize();
const cross=(a:Vector3,b:Vector3)=>a.x*b.z-a.z*b.x;
const lanePoints=tour.map(edge=>edge.points.slice(1,-1).map((p,j)=>{
 const tangent=direction(edge.points[j],edge.points[j+2]);
 return p.clone().setY(0).addScaledVector(new Vector3(-tangent.z,0,tangent.x),edge.width*.245);
}));

function connect(index:number){
 const edge=tour[index],nextIndex=(index+1)%tour.length,next=tour[nextIndex];
 if(edge.to!==next.from)throw Error('Invalid road connection');
 const incoming=lanePoints[index],departure=lanePoints[nextIndex];
 const nearbyRoads=[...new Set(outgoing[edge.to].map(e=>centerLines.get(e.road)!))];
 function onPavement(p:Vector3){
  return nearbyRoads.some(road=>nearest(p.x,p.z,road.points).distance+.88<=road.width/2+.045);
 }
 let best:{from:number;to:number;points:Vector3[];score:number}|undefined;
 for(let trimIn=1;trimIn<=Math.min(5,Math.max(1,Math.floor(incoming.length/3)));trimIn++){
  const from=incoming.length-trimIn,start=incoming[from];
  const approach=from>0?direction(incoming[from-1],start):direction(edge.points[0],edge.points[1]);
  for(let to=0;to<Math.min(5,Math.max(1,Math.floor(departure.length/3)));to++){
   const end=departure[to];
   const exit=to+1<departure.length?direction(end,departure[to+1]):direction(next.points[1],next.points[2]);
   const chord=end.clone().sub(start),distance=chord.length();
   const sweep=Math.atan2(cross(approach,exit),approach.dot(exit));
   const arms=[[.25,.25],[.42,.42],[.65,.65],[.35,.6],[.6,.35]].map(pair=>pair.map(k=>distance*k));
   if(Math.abs(Math.sin(sweep))>.01){
    // The tangent intersection gives the control lengths of a circular fillet.
    const ratio=(4/3)*Math.tan(sweep/4)/Math.tan(sweep/2);
    arms.push([ratio*cross(chord,exit)/Math.sin(sweep),ratio*cross(approach,chord)/Math.sin(sweep)]);
   }
   for(const [lead,tail] of arms){
    if(lead<.15||tail<.15||Math.max(lead,tail)>distance*1.5)continue;
    const a=start.clone().addScaledVector(approach,lead),b=end.clone().addScaledVector(exit,-tail);
    const points=[];
    const steps=Math.max(8,Math.ceil((lead+a.distanceTo(b)+tail)/.55));
    let previous=start,tangent=approach,maxBend=0,totalTurn=0,valid=true;
    for(let i=1;i<=steps;i++){
     const t=i/steps,u=1-t;
     const p=start.clone().multiplyScalar(u**3).addScaledVector(a,3*u*u*t)
      .addScaledVector(b,3*u*t*t).addScaledVector(end,t**3);
     const delta=p.clone().sub(previous),length=delta.length();
     const turn=Math.abs(Math.atan2(cross(tangent,delta),tangent.dot(delta)));
     if(length<.04||turn>.65||!onPavement(p)){valid=false;break;}
     maxBend=Math.max(maxBend,turn/length);
     totalTurn+=turn;
     tangent=delta;
     previous=p;
     if(i<steps)points.push(p);
    }
    if(!valid)continue;
    totalTurn+=Math.abs(Math.atan2(cross(tangent,exit),tangent.dot(exit)));
    // Prefer a broad turn, penalizing an S-bend or overshoot on the way in.
    const score=maxBend+.23*(totalTurn-Math.abs(sweep))+.007*(trimIn+to);
    if(!best||score<best.score)best={from,to,points,score};
   }
  }
 }
 if(!best)throw Error(`No paved turn from ${edge.road} to ${next.road} at junction ${edge.to}`);
 return best;
}
const connections=tour.map((_,i)=>connect(i));
const lane:number[][]=[],sections:{road:string;dir:number;start:number;end:number;width:number;node:number;turn:number;sharedAt?:number;interior?:boolean;sampleOffset?:number}[]=[];
function append(x:number,z:number,road:string){
 const p=[x,groundOnRoute(x,z,road),z].map(n=>Math.round(n*100)/100),prev=lane.at(-1);
 if(!prev || Math.hypot(p[0]-prev[0],p[2]-prev[2])>.02)lane.push(p);
}
for(const [index,edge] of tour.entries()){
 const start=lane.length;
 const connection=connections[index],previous=connections.at(index-1)!;
 for(let i=previous.to;i<=connection.from;i++){
  const p=lanePoints[index][i];
  append(p.x,p.z,edge.road);
 }
 const turn=lane.length-1;
 for(const p of connection.points)append(p.x,p.z,edge.road);
 // A common interior sample identifies the same physical lane on either visit.
 const sharedAt=shared.has(edge.points)?start+Math.floor(lanePoints[index].length/2)-previous.to:undefined;
 sections.push({road:edge.road,dir:edge.dir,start,end:lane.length-1,width:edge.width,node:edge.to,turn,sharedAt,...(centerLines.get(edge.road)?.roadClass?{interior:true}:{})});
}
return {lane,sections};
}
// Preserve the physical spawn grid of the existing roads, even when a new
// turn changes the number or order of samples in the Euler tour. Derive the
// phase offline from a shared lane point, including both visits to Brisa.
const original=surveyTraffic(roads.filter(r=>!r.roadClass),false);
const {lane,sections}=surveyTraffic(roads,true);
const phases=new Map<string,number[]>();
original.lane.forEach((p,i)=>{
 const key=p.join(','),values=phases.get(key)??[];
 values.push(i%8);phases.set(key,values);
});
const visits=new Map<string,number>();
for(const s of sections){
 if(s.interior)continue;
 const key=s.road+'/'+s.dir,visit=visits.get(key)??0;
 if(s.sharedAt!==undefined)visits.set(key,visit+1);
 for(let i=s.start;i<=s.turn;i++){
  const values=phases.get(lane[i].join(','));
  if(!values)continue;
  s.sampleOffset=(i-s.start+8-(values[visit]??values[0]))%8;break;
 }
}
const humps=speedHumps.map(({x,z,angle,width})=>({x,z,angle,width}));
const towns=[...villages.map(({x,z})=>({x,z})),{...town,radius:850}];
const dirtRoads=roads.filter(road=>road.surface==='terra').map(road=>road.id);
const sparseRoads=roads.filter(road=>road.roadClass==='vicinal').map(road=>road.id);
const radars=placeRadars().map(({x,z,limit,track})=>({x,z,limit,road:track.id}));
writeFileSync(new URL('../server/traffic-lanes.json',import.meta.url),JSON.stringify({lane,sections,humps,towns,dirtRoads,sparseRoads,radars}));
console.log(roads.length,'roads,',sections.length,'directed sections,',lane.length,'lane samples');
