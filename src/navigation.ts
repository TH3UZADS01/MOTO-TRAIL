import {routes,nearestTravelRoute,deepWater,cliffAt} from './terrain';
import type {Vector3} from 'three';
import {interior} from './map-layout';

export type MapPoint={x:number;z:number;y?:number};
export type Destination=MapPoint&{name:string};
export type RoadPath={points:MapPoint[];metres:number};
export type RoutePreference='curta'|'rápida'|'trilha';
const distance=(a:MapPoint,b:MapPoint)=>Math.hypot(a.x-b.x,a.z-b.z);

function makeGraph(){
 const nodes:Vector3[]=[],edges:number[][]=[],starts=new Map<string,number>(),fast:number[]=[],trail:number[]=[];
 const cells=new Map<string,number[]>();
 for(const track of routes){
  const start=nodes.length;starts.set(track.id,start);
  for(const p of track.points){
   const index=nodes.length;nodes.push(p);edges.push([]);
   fast.push(track.roadClass==='trilha'?4:track.surface==='terra'?2.25:track.roadClass==='urbana'?1.6:1);
   trail.push(track.roadClass==='trilha'?1:track.surface==='terra'?1.45:2.6);
   if(index>start){edges[index].push(index-1);edges[index-1].push(index)}
   const x=Math.floor(p.x/8),z=Math.floor(p.z/8);
   for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
    for(const other of cells.get(i+','+j)??[]){
     if(other>=start&&index-other<4)continue;
     if(nodes[other].distanceTo(p)<3.7){edges[index].push(other);edges[other].push(index)}
    }
   }
   const key=x+','+z;if(!cells.has(key))cells.set(key,[]);
   cells.get(key)!.push(index);
  }
 }
 return {nodes,edges,starts,fast,trail};
}
let graph:ReturnType<typeof makeGraph>;
export function roadPath(from:MapPoint,to:MapPoint,preference:RoutePreference='curta',forestKnown=true):RoadPath|null{
 const a=nearestTravelRoute(from.x,from.z,from.y,220),b=nearestTravelRoute(to.x,to.z,to.y,220);
 if(a.distance>=220||b.distance>=220||deepWater(to.x,to.z)||cliffAt(to.x,to.z))return null;
 // Check the short approach from pavement to the selected point as well.
 const steps=Math.ceil(b.distance/5);
 for(let i=1;i<steps;i++){
  const t=i/steps,x=b.x+(to.x-b.x)*t,z=b.z+(to.z-b.z)*t;
  if(deepWater(x,z)||cliffAt(x,z))return null;
 }
 const {nodes,edges,starts,fast,trail}=graph??=makeGraph();
 const weights=preference==='rápida'?fast:preference==='trilha'?trail:undefined;
 const snap=(s:typeof a)=>starts.get(s.track.id)!+s.index+(distance(s,s.track.points[s.index+1])<distance(s,s.track.points[s.index])?1:0);
 const start=snap(a),goal=snap(b);
 // Keep the optional shortcut out of freight quotes and undiscovered GPS routes.
 const forestStart=starts.get(interior.forest.id)!,forestEnd=forestStart+interior.forest.points.length;
 const hidden=!forestKnown&&a.track.id!==interior.forest.id&&b.track.id!==interior.forest.id;
 const costs=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1);
 // A* with a binary min-heap. Entries superseded by a shorter path are skipped.
 const heap:{id:number;score:number}[]=[];
 function push(id:number,score:number){
  let i=heap.length;heap.push({id,score});
  while(i>0){const parent=(i-1)>>1;if(heap[parent].score<=score)break;heap[i]=heap[parent];i=parent}
  heap[i]={id,score};
 }
 function pop(){
  const first=heap[0],last=heap.pop()!;
  if(heap.length){let i=0;
   while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;
    if(heap[child].score>=last.score)break;heap[i]=heap[child];i=child}
   heap[i]=last;
  }
  return first;
 }
 costs[start]=0;push(start,distance(nodes[start],nodes[goal]));
 while(heap.length){
  const {id,score}=pop();if(id===goal)break;
  if(score>costs[id]+distance(nodes[id],nodes[goal])+.001)continue;
  for(const next of edges[id]){
   if(hidden&&next>=forestStart&&next<forestEnd)continue;
   const cost=costs[id]+nodes[id].distanceTo(nodes[next])*(weights?(weights[id]+weights[next])/2:1);
   if(cost>=costs[next])continue;
   costs[next]=cost;prev[next]=id;push(next,cost+distance(nodes[next],nodes[goal]));
  }
 }
 if(!Number.isFinite(costs[goal]))return null;
 const points:MapPoint[]=[to];
 let metres=distance(from,nodes[start])+distance(nodes[goal],to);
 for(let i=goal;i!==-1;i=prev[i]){points.push(nodes[i]);if(prev[i]>=0)metres+=nodes[i].distanceTo(nodes[prev[i]])}
 points.reverse();
 return {points,metres};
}
// A depot computes the same few paths for eligibility, pricing and dispatch.
const freightPaths=new Map<string,RoadPath>();
export function freightPath(a:MapPoint,b:MapPoint){
 const key=[Math.round(a.x*100),Math.round(a.z*100),a.y,Math.round(b.x*100),Math.round(b.z*100),b.y].join('/');
 const cached=freightPaths.get(key);
 if(cached)return cached;
 const path=roadPath(a,b,'curta',false);
 if(path){
  if(freightPaths.size>=8)freightPaths.delete(freightPaths.keys().next().value!);
  path.points[path.points.length-1]={x:b.x,z:b.z,y:b.y};
  freightPaths.set(key,path);
 }
 return path;
}
export const freightDistance=(a:MapPoint,b:MapPoint)=>freightPath(a,b)?.metres??Infinity;

export class Navigation{
 constructor(readonly forestKnown=()=>true){}
 manual:Destination|null=null;
 goal:Destination|null=null;
 path:RoadPath|null=null;
 index=0;remaining=0;
 private suppressed='';private missionKey='';private previous:MapPoint|null=null;
 private suffix:number[]=[];
 preference:RoutePreference='curta';
 mark(site:Destination,preference:RoutePreference='curta'){this.manual=site;this.preference=preference;this.goal=null}
 cancel(){this.manual=null;this.suppressed=this.missionKey;this.goal=null;this.path=null;this.remaining=0}
 update(here:MapPoint,mission?:Destination|null,missionId=''){
  const key=mission?[missionId,mission.name,mission.x,mission.z].join('/'): '';
  if(key!==this.missionKey){this.suppressed='';this.missionKey=key}
  if(this.manual&&distance(here,this.manual)<8)this.manual=null;
  const dest=this.manual??(this.suppressed!==key?mission:null)??null;
  if(!dest){this.goal=null;this.path=null;this.remaining=0;return}
  const changed=this.goal?.x!==dest.x||this.goal?.z!==dest.z;
  if(!changed&&this.previous&&distance(here,this.previous)<3&&Math.abs((here.y??0)-(this.previous.y??0))<3)return;
  this.previous={x:here.x,z:here.z,y:here.y};
  let best=Infinity,nearest=this.index,onOtherLevel=false;
  if(!changed&&this.path){
   const p=this.path.points;
   for(let i=Math.max(0,this.index-6);i<Math.min(p.length,this.index+85);i++){
    const dy=here.y!==undefined&&p[i].y!==undefined?here.y-p[i].y!:0;
    const horizontal=distance(here,p[i]),d=Math.hypot(horizontal,dy);
    if(d<best){best=d;nearest=i;onOtherLevel=horizontal<8&&Math.abs(dy)>3.5}
   }
  }
  if(changed||onOtherLevel||best>35&&(!this.lastSearch||distance(here,this.lastSearch)>22)){
   this.goal=dest;this.path=roadPath(here,dest,this.manual?this.preference:'curta',this.forestKnown());this.lastSearch={x:here.x,z:here.z};
   this.suffix=[];nearest=0;
   if(this.path){const p=this.path.points;this.suffix[p.length-1]=0;
    for(let i=p.length-2;i>=0;i--)this.suffix[i]=this.suffix[i+1]+distance(p[i],p[i+1]);}
  }
  this.index=nearest;this.remaining=this.path?this.suffix[nearest]+distance(here,this.path.points[nearest]):0;
 }
 private lastSearch:MapPoint|null=null;
}
