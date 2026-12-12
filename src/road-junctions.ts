import {horizons,interior,type Track} from './map-layout';
import {besideTrack} from './alem-da-rodovia';

type Point={x:number;z:number};
type Polygon=Point[];
type Segment={track:Track;index:number};
type Join={
 pavement:Polygon[];
 shoulder:Polygon[];
 crosswalk:boolean;
};
export const streamedTracks=[...horizons.roads,horizons.bypass,...interior.roads];
export const shoulderWidth=1.3;

export function roadQuad(track:Track,index:number,left:number,right:number):Polygon{
 return [besideTrack(track,index,left),besideTrack(track,index+1,left),
         besideTrack(track,index+1,right),besideTrack(track,index,right)];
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
 const surface=t.surface==='terra'?0:t.cobbles?1:2;
 return surface*100+(t.privateAccess?0:20)+t.width;
}
function footprint({track,index}:Segment){
 const h=track.width/2,full=roadQuad(track,index,-h-shoulderWidth,h+shoulderWidth);
 const xs=full.map(p=>p.x),zs=full.map(p=>p.z);
 return {track,index,full,paved:roadQuad(track,index,-h,h),
  minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
}

function planJunctions(){
 const joins=new Map<Track,Map<number,Join>>();
 // The original highway uses arc-length interpolation, whose endpoint can
 // differ from the next road's start by a few floating point digits.
 const key=(p:Point)=>Math.round(p.x*1000)+','+Math.round(p.z*1000);
 const nodes=new Map<string,Segment[]>();
 for(const p of interior.junctions)nodes.set(key(p),[]);
 for(const track of streamedTracks){
  nodes.set(key(track.points[0]),[]);
  nodes.set(key(track.points.at(-1)!),[]);
  joins.set(track,new Map());
 }
 for(const track of streamedTracks)track.points.forEach((p,index)=>nodes.get(key(p))?.push({track,index}));

 for(const arms of nodes.values()){
  if(arms.length<2)continue;
  const nearby:ReturnType<typeof footprint>[]=[];
  for(const {track,index} of arms){
   const center=track.points[index];
   for(const dir of [-1,1]){
    for(let i=index;track.points[i+dir]&&center.distanceToSquared(track.points[i])<40**2;i+=dir){
     nearby.push(footprint({track,index:Math.min(i,i+dir)}));
    }
   }
  }
  for(const a of nearby){
   const own=joins.get(a.track)!;
   for(const b of nearby){
    if(a.track===b.track||a.maxX<b.minX||a.minX>b.maxX||a.maxZ<b.minZ||a.minZ>b.maxZ)continue;
    const join:Join=own.get(a.index)??{pavement:[],shoulder:[],crosswalk:false};
    const otherWins=priority(b.track)>priority(a.track)||
     (priority(b.track)===priority(a.track)&&b.track.id<a.track.id);
    if(otherWins)join.pavement.push(b.paved);
    join.shoulder.push(otherWins?b.full:b.paved);
    own.set(a.index,join);
   }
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
