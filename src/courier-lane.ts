import type {MapPoint,RoadPath} from './navigation';
import {blocked,overlapsHeight,type Obstacle} from './obstacle';
import {speedHumps} from './speed-humps';
import {routes} from './terrain';

type Node=MapPoint&{offset:number;limit:number};
const distance=(a:MapPoint,b:MapPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a:MapPoint,b:MapPoint)=>Math.atan2(b.x-a.x,b.z-a.z);
export const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const roads=new WeakMap<MapPoint,typeof routes[number]>();
function samples(from:MapPoint,path:RoadPath){
 if(!roads.has(routes[0].points[0]))
  for(const road of routes)for(const p of road.points)roads.set(p,road);
 const points:Node[]=[];
 let a=from,next=0;
 for(const b of path.points){
  const length=distance(a,b),road=roads.get(a)&&roads.get(b);
  // Same side and spacing as the car lanes. Access drives are slower.
  const offset=(road?.width??6)*.245;
  const limit=!road?8:road.roadClass==='urbana'?13:road.surface==='terra'?15:30;
  for(;next<length;next+=1.5){
   const f=next/length;
   points.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,
    y:a.y===undefined||b.y===undefined?a.y??b.y:a.y+(b.y-a.y)*f,offset,limit});
  }
  next-=length;a=b;
 }
 if(!points.length)points.push({...from,offset:0,limit:0});
 if(points.length>1&&distance(points.at(-1)!,a)<.5)points.pop();
 points.push({...a,offset:0,limit:0});
 return points;
}

// Smooth uniformly spaced samples before offsetting the lane, then round the
// inside of junctions. The two terminal positions remain at the loading bays.
function smooth(points:Node[],passes:number){
 const n=points.length-1;
 for(let k=0;k<passes;k++){
  let x=points[0].x,z=points[0].z;
  for(let i=1;i<n;i++){
   const p=points[i],q=points[i+1],oldX=p.x,oldZ=p.z;
   p.x=(x+2*p.x+q.x)/4;p.z=(z+2*p.z+q.z)/4;
   x=oldX;z=oldZ;
  }
 }
}

// Index fixed walls once, including those outside the player's loaded chunks.
export function wallIndex(walls:readonly Obstacle[]){
 const cells=new Map<number,Obstacle[]>();
 const key=(x:number,z:number)=>x*10000+z;
 for(const o of walls){
  const r=o.r+1;
  for(let i=Math.floor((o.x-r)/16);i<=Math.floor((o.x+r)/16);i++)
   for(let j=Math.floor((o.z-r)/16);j<=Math.floor((o.z+r)/16);j++){
    const id=key(i,j),list=cells.get(id);
    if(list)list.push(o);else cells.set(id,[o]);
   }
 }
 return (p:MapPoint)=>cells.get(key(Math.floor(p.x/16),Math.floor(p.z/16)))?.some(o=>
  blocked(o,p.x,p.z,.85)&&(p.y===undefined||overlapsHeight(o,p.y,p.y+1.6)))??false;
}
type Blocked=ReturnType<typeof wallIndex>;
function obstructed(a:Node,b:Node,hit:Blocked){
 const steps=Math.ceil(distance(a,b)/.6);
 for(let j=1;j<steps;j++){
  const f=j/steps;
  if(hit({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:a.y}))return true;
 }
 return hit(b);
}
function bypass(points:Node[],hit:Blocked){
 const n=points.length-1;
 for(let i=1;i<=n;i++){
  if(!obstructed(points[i-1],points[i],hit))continue;
  let end=i;
  while(end<n&&obstructed(points[end],points[end+1],hit))end++;
  const lo=Math.max(0,i-8),hi=Math.min(n,end+8);
  const h=heading(points[lo],points[hi]);
  // Try the smallest clear deviation. Check every segment, including re-entry.
  let found=false;
  for(const width of [1,-1,2,-2,3,-3,4,-4,6,-6,8,-8]){
   const candidate=[points[lo]];
   for(let j=lo+1;j<=hi;j++){
    const t=Math.min(1,(j-lo)/(i-lo),(hi-j)/Math.max(1,hi-end));
    const offset=width*t*t*(3-2*t),p=points[j];
    const q={...p,x:p.x+Math.cos(h)*offset,z:p.z-Math.sin(h)*offset,limit:Math.min(p.limit,6)};
    if(obstructed(candidate.at(-1)!,q,hit))break;
    candidate.push(q);
   }
   if(candidate.length!==hi-lo+1)continue;
   for(let j=lo+1;j<hi;j++)points[j]=candidate[j-lo];
   found=true;
   break;
  }
  if(!found)return Math.max(0,i-2);
  i=end;
 }
 return n;
}

export function courierLane(from:MapPoint,path:RoadPath,hit?:Blocked){
 const points=samples(from,path),n=points.length-1;
 smooth(points,5);
 const lane=points.map((p,i)=>{
  const h=heading(points[Math.max(0,i-2)],points[Math.min(n,i+2)]);
  const offset=p.offset*Math.min(1,i/9,(n-i)/9);
  return {...p,x:p.x-Math.cos(h)*offset,z:p.z+Math.sin(h)*offset};
 });
 smooth(lane,5);
 const stop=hit?bypass(lane,hit):n;
 const metres=new Float64Array(n+1),angles=new Float64Array(n+1);
 for(let i=0;i<=n;i++){
  if(i)metres[i]=metres[i-1]+distance(lane[i-1],lane[i]);
  angles[i]=heading(lane[Math.max(0,i-1)],lane[Math.min(n,i+1)]);
 }
 for(let i=1;i<n;i++){
  const p=lane[i];
  // Limit both lateral acceleration and steering rate on tight junctions.
  for(const j of [i-1,i+1]){
   const bend=Math.abs(angleDelta(angles[i],angles[j]))/Math.max(.001,Math.abs(metres[i]-metres[j]));
   if(bend>0)p.limit=Math.min(p.limit,Math.sqrt(3.6/bend),1.25/bend);
  }
  for(const hump of speedHumps)if(Math.abs(hump.x-p.x)<7&&distance(hump,p)<hump.width/2+1)p.limit=Math.min(p.limit,6);
 }
 return {lane,metres,angles,stop};
}
