import {BRISA_VIADUCT,horizons,interior,tracks,type Track} from './map-layout';
import {besideTrack} from './alem-da-rodovia';

type Point={x:number;z:number};
type Polygon=Point[];
type Segment={track:Track;index:number};
type Join={
 pavement:Polygon[];
 shoulder:Polygon[];
 crosswalk:boolean;
 borders?:Polygon[];
};
export const streamedTracks=[...horizons.roads,horizons.bypass,...interior.roads];
export const shoulderWidth=1.3;

// Curved turning apron inside the fork at km 0. It shares the clipping
// and tyre-contact code but never enters tracks, the GPS or traffic routes.
export const ipeApron:Track={
 id:'trevo-ipe',name:'Trevo do Ipê',width:7.6,surface:'asfalto',
 points:Array.from({length:41},(_,i)=>{
  const z=(i-20)*1.2;
  return horizons.origin.clone().set(horizons.origin.x-32-.033*z*z,0,horizons.origin.z+z-.8);
 })
};

// Join each pair of consecutive mountain roads with one tangent and one
// shared width. The original survey remains the GPS and distance reference.
type Station=Point&{angle:number;half:number};
const bends=new Map<Track,Map<number,Station>>();
for(const t of horizons.roads)bends.set(t,new Map());
for(let k=1;k<horizons.roads.length;k++){
 const left=horizons.roads[k-1],right=horizons.roads[k],end=left.points.length-1;
 const n=3,a=left.points[end-n],b=left.points[end],c=right.points[n];
 for(let i=0;i<=2*n;i++){
  const u=i/(2*n),v=1-u;
  const x=v*v*a.x+2*v*u*b.x+u*u*c.x,z=v*v*a.z+2*v*u*b.z+u*u*c.z;
  const angle=Math.atan2(v*(b.x-a.x)+u*(c.x-b.x),v*(b.z-a.z)+u*(c.z-b.z));
  // The outside of the arc must still cover the surveyed wheel paths.
  const sx=(a.x+c.x-2*b.x)*.25,sz=(a.z+c.z-2*b.z)*.25;
  const blend=16*u*u*v*v;
  const half=(v*left.width+u*right.width)/2;
  const station={x:x-.32*sx*blend,z:z-.32*sz*blend,angle,
   half:half+(.68*Math.hypot(sx,sz)+Math.abs(left.width-right.width)*.25)*blend};
  if(i===0||i===2*n)station.angle=besideTrack(i===0?left:right,i===0?end-n:n,0).angle;
  if(i<=n)bends.get(left)!.set(end-n+i,station);
  if(i>=n)bends.get(right)!.set(i-n,station);
 }
}
export function bendStation(t:Track,i:number){return bends.get(t)?.get(i)}

// The first and last station of the ring share a single cross section.
export function roadSide(track:Track,i:number,offset:number){
 const turn=bendStation(track,i);
 if(turn){
  const {x,z,angle,half}=turn;
  const side=Math.sign(offset)*(Math.min(1,Math.abs(offset)*2/track.width)*half+Math.max(0,Math.abs(offset)-track.width/2));
  return {x:x+Math.cos(angle)*side,z:z-Math.sin(angle)*side,angle};
 }
 const pts=track.points;
 if(track.id!=='main'||i!==0&&i!==pts.length-1)return besideTrack(track,i,offset);
 const a=pts[pts.length-2],b=pts[1],angle=Math.atan2(b.x-a.x,b.z-a.z);
 return {x:pts[0].x+Math.cos(angle)*offset,z:pts[0].z-Math.sin(angle)*offset,angle};
}

export function roadQuad(track:Track,index:number,left:number,right:number):Polygon{
 return [roadSide(track,index,left),roadSide(track,index+1,left),
         roadSide(track,index+1,right),roadSide(track,index,right)];
}

// Both ribbons share their surveyed knot. Cut the minor road at the exact
// edges of the through road, even if the two segments belong to separate tiles.
function subtract(poly:Polygon,mask:Polygon):Polygon[]{
 // Avoid splitting an untouched face on the extensions of the mask edges.
 for(let i=0;i<mask.length;i++){
  const a=mask[i],b=mask[(i+1)%mask.length];
  if(poly.every(p=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)>=-1e-9))return [poly];
 }
 const outside:Polygon[]=[];
 for(let k=0;k<mask.length;k++){
  const a=mask[k],b=mask[(k+1)%mask.length];
  const side=(p:Point)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
  const inside:Polygon=[],piece:Polygon=[];
  let p=poly[poly.length-1],u=side(p);
  for(const q of poly){
   const v=side(q);
   if((u>0)!==(v>0)){
    const t=u/(u-v),hit={x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t};
    inside.push(hit);piece.push(hit);
   }
   (v>0?piece:inside).push(q);
   p=q;u=v;
  }
  if(piece.length>=3)outside.push(piece);
  if(inside.length<3)break;
  poly=inside;
 }
 return outside;
}

export function clipRoad(poly:Polygon,masks:Polygon[]){
 let parts=[poly];
 for(const mask of masks){
  parts=parts.flatMap(part=>subtract(part,mask));
  if(!parts.length)break;
 }
 // Coincident edges can leave three vertices at the same corner. Exclude
 // these fragments before triangulating to avoid zero-length normals.
 return parts.filter(part=>{
  const a=part[0];
  let area=0;
  for(let i=2;i<part.length;i++){
   const b=part[i-1],c=part[i];
   area+=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
  }
  return area>1e-7;
 });
}

function priority(t:Track){
 if(t.id===BRISA_VIADUCT||t===ipeApron)return 210; // the ramp yields to its host pavement
 const surface=t.surface==='terra'?0:t.cobbles?1:2;
 return surface*100+(t.privateAccess?0:20)+t.width;
}
function footprint({track,index}:Segment){
 const h=track.width/2,edge=streamedTracks.includes(track)?shoulderWidth:0;
 const full=roadQuad(track,index,-h-edge,h+edge);
 const xs=full.map(p=>p.x),zs=full.map(p=>p.z);
 return {track,index,full,paved:roadQuad(track,index,-h,h),
  minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
}

function planJunctions(){
 const joins=new Map<Track,Map<number,Join>>();
 // Look for overlapping footprints, including crossings between survey
 // vertices and long, nearly parallel merges. No change to the GPS graph.
 const grid=new Map<number,Segment[]>();
 const cache=new WeakMap<Segment,ReturnType<typeof footprint>>();
 function shape(seg:Segment){
  let f=cache.get(seg);
  if(!f){f=footprint(seg);cache.set(seg,f)}
  return f;
 }
 function mask(a:ReturnType<typeof footprint>,b:ReturnType<typeof footprint>){
  const own=joins.get(a.track)!;
  const join:Join=own.get(a.index)??{pavement:[],shoulder:[],crosswalk:false};
  const otherWins=priority(b.track)>priority(a.track)||
   (priority(b.track)===priority(a.track)&&b.track.id<a.track.id);
  if(otherWins)join.pavement.push(b.paved);
  join.shoulder.push(otherWins?b.full:b.paved);
  // Near-parallel ramps can cover both painted margins, while the
  // outermost asphalt edge remains exposed. Test at the edge itself.
  const inset=b.track.width/2-.28;
  (join.borders??=[]).push(roadQuad(b.track,b.index,-inset,inset));
  own.set(a.index,join);
 }
 for(const track of [...tracks,ipeApron]){
  joins.set(track,new Map());
  for(let index=0;index<track.points.length-1;index++){
   // The centre span passes OVER the ring. Only the two ends merge.
   if(track.id===BRISA_VIADUCT&&Math.min(index,track.points.length-2-index)>24)continue;
   const p=track.points[index],q=track.points[index+1],seg={track,index};
   const x=Math.floor((p.x+q.x)/48),z=Math.floor((p.z+q.z)/48);
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const candidates=grid.get((x+dx)*8192+z+dz);
    if(!candidates)continue;
    for(const other of candidates){
     if(track===other.track)continue;
     const a=shape(seg),b=shape(other);
     if(a.maxX<=b.minX||a.minX>=b.maxX||a.maxZ<=b.minZ||a.minZ>=b.maxZ)continue;
     mask(a,b);mask(b,a);
    }
   }
   const key=x*8192+z;
   let bucket=grid.get(key);
   if(!bucket)grid.set(key,bucket=[]);
   bucket.push(seg);
  }
 }
 for(const node of interior.junctions){
  const arms:Segment[]=[];
  for(const track of [interior.rows[2],interior.columns[2]]){
   const index=track.points.findIndex(p=>p.distanceToSquared(node)<1e-6);
   if(index>=0)arms.push({track,index});
  }
  // Paint only a real, unobstructed approach on the two town avenues.
  // Use the actual starting and ending edges rather than extrapolating past
  // a terminal node, which used to put the crossing on the grass.
  const avenue=arms.find(a=>a.track===interior.rows[2])??arms.find(a=>a.track===interior.columns[2]);
  if(!avenue)continue;
  const {track,index}=avenue,own=joins.get(track)!;
  const dir=index===track.points.length-1?-1:1;
  for(let i=index;track.points[i+dir];i+=dir){
   const dist=track.points[index].distanceTo(track.points[i]);
   if(dist>20)break;
   const start=Math.min(i,i+dir);
   if(dist<8||own.has(start)||track.points[start].distanceTo(track.points[start+1])<3)continue;
   own.set(start,{pavement:[],shoulder:[],crosswalk:true});
   break;
  }
 }
 const turn=joins.get(ipeApron)!;
 for(let i=0;i<ipeApron.points.length-1;i++)if(!turn.has(i))turn.set(i,{pavement:[],shoulder:[],crosswalk:false});
 for(const [t,stations] of bends)for(const i of stations.keys())if(stations.has(i+1))joins.get(t)!.set(i,{pavement:[],shoulder:[],crosswalk:false});
 return joins;
}

export const junctions=planJunctions();

// The nearest centreline can belong to a narrower street that ends just
// before the wheel. Query the actual road faces at junctions instead.
const contactCells=new Map<string,{track:Track;poly:Polygon}[]>();
for(const [track,joins] of junctions)for(const i of joins.keys()){
 const half=track.width/2,poly=roadQuad(track,i,-half,half);
 const xs=poly.map(p=>Math.floor(p.x/16)),zs=poly.map(p=>Math.floor(p.z/16));
 for(let x=Math.min(...xs);x<=Math.max(...xs);x++)for(let z=Math.min(...zs);z<=Math.max(...zs);z++){
  const key=x+','+z,faces=contactCells.get(key)??[];
  faces.push({track,poly});contactCells.set(key,faces);
 }
}
export function junctionTrack(x:number,z:number){
 const faces=contactCells.get(Math.floor(x/16)+','+Math.floor(z/16));
 if(!faces)return;
 let top:Track|undefined;
 for(const {track,poly} of faces){
  if(top&&priority(track)<=priority(top))continue;
  if(poly.every((a,k)=>{
   const b=poly[(k+1)%poly.length];
   return (b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x)<=1e-8;
  }))top=track;
 }
 return top;
}
