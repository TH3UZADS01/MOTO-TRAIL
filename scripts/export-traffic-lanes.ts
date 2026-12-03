import { routes, ground } from '../src/terrain';
import { Vector3 } from 'three';
import { writeFileSync } from 'node:fs';

// Split only at surveyed junctions. An endpoint can meet an interior sample of
// another road. The camping road also passes through a surveyed main-road anchor.
const roads=routes.map(r=>({...r,points:r.points.filter((p,i)=>!i||p.distanceTo(r.points[i-1])>.01)}));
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
const main=roads.find(r=>r.id==='main')!,camp=roads.find(r=>r.id==='camp')!;
for(const p of camp.points){
 if(main.points.some(q=>Math.abs(q.x-p.x)<2 && q.distanceTo(p)<2)){register(p);break;}
}
type Edge={road:string;dir:number;width:number;from:number;to:number;points:Vector3[]};
const outgoing=junctions.map(()=>[] as Edge[]);
for(const [r,road] of roads.entries()){
 const nodes=[...cuts[r]].sort(([a],[b])=>a-b);
 for(let i=1;i<nodes.length;i++){
  const [lo,from]=nodes[i-1],[hi,to]=nodes[i],points=road.points.slice(lo,hi+1);
  if(points.length<3)throw Error('Degenerate junction on '+road.id);
  outgoing[from].push({road:road.id,dir:1,width:road.width,from,to,points});
  outgoing[to].push({road:road.id,dir:-1,width:road.width,from:to,to:from,points:[...points].reverse()});
 }
}
// Pair arrivals and departures in angular order, so only a dead end requires
// a U-turn. Merge the resulting loops via real junctions into one itinerary.
const edges=outgoing.flat();
const bearing=(e:Edge)=>Math.atan2(e.points[1].x-e.points[0].x,e.points[1].z-e.points[0].z);
const reverse=(e:Edge)=>outgoing[e.to].find(n=>n.points[0]===e.points.at(-1) && n.points[1]===e.points.at(-2))!;
const successor=new Map<Edge,Edge>();
for(const branches of outgoing){
 branches.sort((a,b)=>bearing(a)-bearing(b));
 branches.forEach((branch,i)=>successor.set(reverse(branch),branches[(i+Math.max(1,Math.floor(branches.length/2)))%branches.length]));
}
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
  const penalty=Number(reverse(a)===nextA)+Number(reverse(b)===nextB);
  if(penalty<score){score=penalty;pair=[a,b];}
 }
 if(!pair)throw Error('Disconnected traffic network');
 const [a,b]=pair,tmp=successor.get(a)!;
 successor.set(a,successor.get(b)!);successor.set(b,tmp);
 cycles=circuits();
}
const tour=cycles[0];
const lane:number[][]=[],sections:{road:string;dir:number;start:number;end:number;width:number}[]=[];
function append(x:number,z:number){
 const p=[x,ground(x,z),z].map(n=>Math.round(n*100)/100),prev=lane.at(-1);
 if(!prev || Math.hypot(p[0]-prev[0],p[2]-prev[2])>.02)lane.push(p);
}
for(const [index,edge] of tour.entries()){
 const start=lane.length;
 // Leave one sample of pavement on either side of each junction for the turn.
 for(let i=1;i<edge.points.length-1;i++){
  const p=edge.points[i],a=edge.points[i-1],b=edge.points[i+1],dx=b.x-a.x,dz=b.z-a.z;
  const offset=edge.width*.245/Math.hypot(dx,dz);
  append(p.x-dz*offset,p.z+dx*offset);
 }
 // Round the turn between the two lane centres inside the junction. At a
 // terminus the handles approach the road end, then turn onto the return lane.
 const next=tour[(index+1)%tour.length];
 if(edge.to!==next.from)throw Error('Invalid road connection');
 const incoming=edge.points.at(-1)!.clone().sub(edge.points.at(-2)!).setY(0).normalize();
 const forward=next.points[1].clone().sub(next.points[0]).setY(0).normalize();
 const tangent=next.points[2].clone().sub(next.points[0]).setY(0).normalize();
 const startPoint=lane.at(-1)!;
 const end=next.points[1].clone().add(new Vector3(-tangent.z,0,tangent.x).multiplyScalar(next.width*.245));
 const endDistance=next.points[1].distanceTo(next.points[0]);
 const startDistance=edge.points.at(-1)!.distanceTo(edge.points.at(-2)!);
 const x0=startPoint[0],z0=startPoint[2];
 for(const t of [.2,.4,.6,.8]){
  const u=1-t;
  const curve=(a:number,b:number,v:number,w:number)=>u*u*u*a+3*u*u*t*(a+v*startDistance*.8)+3*u*t*t*(b-w*endDistance*.8)+t*t*t*b;
  append(curve(x0,end.x,incoming.x,forward.x),curve(z0,end.z,incoming.z,forward.z));
 }
 sections.push({road:edge.road,dir:edge.dir,start,end:lane.length-1,width:edge.width});
}
writeFileSync(new URL('../server/traffic-lanes.json',import.meta.url),JSON.stringify({lane,sections}));
console.log(roads.length,'roads,',tour.length,'directed sections,',lane.length,'lane samples');
