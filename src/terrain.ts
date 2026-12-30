import {roadsideRelief} from './roadside-relief';
import {terrainNoise} from './terrain-noise';
import {inSchool} from './driving-school';
import {inForestFord,onTimberDeck,footbridge,forestFord} from './alem-da-rodovia';
import {ford,fordSection,basins,basinNear,tailwater,shoreDistance,interiorHeight,onFord,railCut,onRailBridge} from './interior-terrain';
import {onCobbles} from './pavement';
import {floors} from './floors';
import {junctionTrack,streamedTracks,shoulderWidth} from './road-junctions';
import {onReservoirBridge,reservoirBridge} from './reservoir-bridge';
import {coastalHeight,shoreline} from './coast';
import {biomeColor} from './biomes';
import {farmland,scrub} from './regional-ground';
import {surfaceMaterial,worldUV} from './graphics';
import * as T from 'three';
import {interior,horizons,tracks,mainPlan,places,villages,stations,viewpoints,specials,lake,bridges,riverX,riverStart,riverEnd,riverBedWidth,riverWidth,creekX,creekWidth,creekHalfLength,waterY,original,MAP_SCALE,BRISA_VIADUCT,type Track} from './map-layout';
export {villages,stations,viewpoints,specials,bridges};
export const SIZE=80000,STEP=8;
export const LOOKOUT={...viewpoints[0],radius:18};
export const lakes=[lake,{x:viewpoints[1].x,z:viewpoints[1].z+270,r:153}];
export const lakeRadius=(r:number,a:number)=>r*(.90+.055*Math.sin(3*a+.6)+.035*Math.cos(5*a));
export const pois=places;
type Segment={a:T.Vector3;b:T.Vector3;index:number;track:Track};
const allSegments=new WeakMap<Map<string,Segment[]>,Segment[]>();
function makeIndex(routes:Track[]){const grid=new Map<string,Segment[]>(),list:Segment[]=[];allSegments.set(grid,list);for(const track of routes)for(let i=0;i<track.points.length-1;i++){const a=track.points[i],b=track.points[i+1],s={a,b,index:i,track};list.push(s);for(let x=Math.floor(Math.min(a.x,b.x)/64);x<=Math.floor(Math.max(a.x,b.x)/64);x++)for(let z=Math.floor(Math.min(a.z,b.z)/64);z<=Math.floor(Math.max(a.z,b.z)/64);z++){const key=x+','+z;if(!grid.has(key))grid.set(key,[]);grid.get(key)!.push(s)}}return grid}
const networkIndex=makeIndex(tracks),indexes=new WeakMap<T.Vector3[],ReturnType<typeof makeIndex>>();
const viaduct=tracks.find(t=>t.id===BRISA_VIADUCT)!;
const viaductIndex=makeIndex([viaduct]);
const viaductBounds=new T.Box3().setFromPoints(viaduct.points).expandByScalar(viaduct.width/2+1);
function query(x:number,z:number,grid:ReturnType<typeof makeIndex>,radius=Infinity,skipViaduct=false){
 let d=radius*radius,index=0,px=x,pz=z,track=tracks[0];
 const cx=Math.floor(x/64),cz=Math.floor(z/64);
 function visit(s:Segment){if(skipViaduct&&s.track===viaduct)return;const {a,b}=s,dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-12,dx*dx+dz*dz),0,1),nx=a.x+dx*t,nz=a.z+dz*t,dd=(x-nx)**2+(z-nz)**2;if(dd<d){d=dd;index=s.index;px=nx;pz=nz;track=s.track}}
 for(let ring=0;ring<=Math.ceil(radius/64)+1;ring++){
  if(ring===5&&!Number.isFinite(radius)){for(const s of allSegments.get(grid)!)visit(s);break}
  for(let gx=cx-ring;gx<=cx+ring;gx++)for(let gz=cz-ring;gz<=cz+ring;gz++){
   if(ring&&Math.abs(gx-cx)!==ring&&Math.abs(gz-cz)!==ring)continue;
   const entries=grid.get(gx+','+gz);if(entries)for(const s of entries)visit(s);
  }
  const edge=Math.min(x-(cx-ring)*64,(cx+ring+1)*64-x,z-(cz-ring)*64,(cz+ring+1)*64-z);
  if(d<=edge*edge)break;
 }
 return {distance:Math.sqrt(d),index,x:px,z:pz,track};
}
export const nearestRoute=(x:number,z:number,radius=Infinity)=>query(x,z,networkIndex,radius);
// The approaches share the lower road grade until both pavements are clear.
const viaductMergeClearance=1;
const viaductStartRoad=tracks.find(t=>t.id==='coast')!;
function firstDetached(points:readonly T.Vector3[],host:Track){
 const clearance=(host.width+viaduct.width)/2+viaductMergeClearance;
 return points.findIndex(p=>nearest(p.x,p.z,host.points).distance>=clearance);
}
const viaductCount=viaduct.points.length-1;
const viaductRiseStart=firstDetached(viaduct.points,viaductStartRoad)/viaductCount;
const viaductRiseEnd=1-firstDetached(viaduct.points.slice().reverse(),tracks[0])/viaductCount;
export function nearestTravelRoute(x:number,z:number,y:number|undefined,radius=Infinity){
 const ramp=viaductPosition(x,z);
 if(ramp && ramp.lift>.35 && y!==undefined){
  if(y>=height(x,z)+ramp.lift-1.15)return ramp.nearest;
  return query(x,z,networkIndex,radius,true);
 }
 return nearestRoute(x,z,radius);
}
export {freightDistance} from './navigation';
export const nearRoute=(x:number,z:number,radius:number)=>nearestRoute(x,z,radius).distance<radius;
export function nearest(x:number,z:number,points=road){let grid=indexes.get(points);if(!grid){grid=makeIndex([{...tracks[0],points}]);indexes.set(points,grid)}return query(x,z,grid)}
const pads=places.filter(p=>!interior.sites.some(s=>s===p)).map(p=>({...p,r:p.kind==='village'?65:p.kind==='farm'?38:p.kind==='camp'?30:22}));
const smooth=T.MathUtils.smoothstep;
const {creek,unit,origin}=horizons;
// Coarse index for the broad canyon profile. Sampling the fine tyre-contact
// index hundreds of metres from a road would dominate chunk construction.
const mountainAxis=horizons.roads[1].points;
const sampled=mountainAxis.filter((_,i)=>i%5===0||i===mountainAxis.length-1);
type ShelfNode={x0:number;x1:number;z0:number;z1:number;lo:number;hi:number;children?:ShelfNode[]};
function splitShelf(lo:number,hi:number):ShelfNode{
 const node:ShelfNode={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity,lo,hi};
 for(let i=lo;i<=hi;i++){const p=sampled[i];node.x0=Math.min(node.x0,p.x);node.x1=Math.max(node.x1,p.x);node.z0=Math.min(node.z0,p.z);node.z1=Math.max(node.z1,p.z)}
 if(hi-lo>6){const mid=(hi+lo)>>1;node.children=[splitShelf(lo,mid),splitShelf(mid,hi)]}
 return node;
}
const shelfTree=splitShelf(0,sampled.length-1);
function shelf(x:number,z:number){
 let distance=720**2,px=x,pz=z;
 function visit(n:ShelfNode){
  const ox=Math.max(0,n.x0-x,x-n.x1),oz=Math.max(0,n.z0-z,z-n.z1);
  if(ox*ox+oz*oz>=distance)return;
  if(n.children){for(const child of n.children)visit(child);return}
  for(let i=n.lo;i<n.hi;i++){
   const a=sampled[i],b=sampled[i+1],dx=b.x-a.x,dz=b.z-a.z;
   const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
   const nx=a.x+t*dx,nz=a.z+t*dz,dd=(x-nx)**2+(z-nz)**2;
   if(dd<distance){distance=dd;px=nx;pz=nz}
  }
 }
 visit(shelfTree);return {distance:Math.sqrt(distance),x:px,z:pz};
}
export {creekX};
export const creekBlend=(z:number)=>1-smooth(Math.abs(z-creek.z),650,920);
export function highlands(x:number){return smooth(origin.x-x,20*unit,26*unit)}
export function plateau(x:number,z:number){
 const hills=55+24*Math.sin(x/800)+18*Math.cos(z/650+x/1800);
 // Layered watersheds behind the highway and the farms, tapering into the old valley.
 const ridge=(crest:number,width:number)=>Math.exp(-(((z-crest)/width)**2));
 const skyline=(125+42*Math.sin(x/1140)+18*Math.cos(x/390))*
  (ridge(5400+560*Math.sin(x/2600),1000)+ridge(-20700+750*Math.cos(x/2900),1400));
 return hills+skyline+highlands(x)*(420+115*Math.sin(z/1700)+64*Math.cos(x/1350+z/2400));
}
function expandedHeight(x:number,z:number){
 const h=plateau(x,z),massif=highlands(x);
 // A graded shelf follows the surveyed axis. Beyond its cut, the uphill
 // wall and the incised valley are continuous parts of the physical ground.
 let relief=0;
 if(massif>0){
  const n=shelf(x,z),d=n.distance;
  const first=mountainAxis[0],last=mountainAxis[mountainAxis.length-1];
  const interior=smooth(Math.min(Math.hypot(n.x-first.x,n.z-first.z),Math.hypot(n.x-last.x,n.z-last.z)),200,900);
  if(d<720&&interior>0){
   const side=Math.tanh((x-n.x+.35*(z-n.z))/30);
   relief=side*(105+35*Math.sin(z/480)+8*Math.sin(x/64+z/49))*smooth(d,10,95)*(1-smooth(d,390,720));
   return T.MathUtils.lerp(h,T.MathUtils.lerp(plateau(n.x,n.z),h,smooth(d,8,38))+relief*massif,interior);
  }
 }
 // Raise the bed back into the banks before the first and last water rows.
 const blend=(1-smooth(Math.abs(z-creek.z),creekHalfLength-60,creekHalfLength-12))*(1-smooth(Math.abs(x-creekX(z)),10,60));
 const bank=T.MathUtils.lerp(h,44,creekBlend(z)*(1-smooth(Math.abs(x-creekX(z)),38,260)));
 return T.MathUtils.lerp(bank,40,blend*(1-smooth(Math.abs(x-creekX(z)),11,28)));
}
for(const b of basins)if(!b.reservoir&&b!==tailwater)b.level=plateau(b.x,b.z)-2.5;
function baseHeight(x:number,z:number){if(x<origin.x-1700)return expandedHeight(x,z);const p=original(x,z),mountain=150*Math.exp(-((p.x-3850)**2/1100000+(p.z+2850)**2/600000));let h=35+15*Math.sin(p.x/600)*Math.cos(p.z/750)+mountain+8*Math.sin(p.z/500);if(z>=riverStart-100&&z<=riverEnd){const d=Math.abs(x-riverX(z));h=T.MathUtils.lerp(waterY(z)+7,h,T.MathUtils.smoothstep(d,85,300))}const ridge=1-T.MathUtils.smoothstep(Math.hypot((x-3650)*.56,z+3080),240,720);
 if(ridge>0){const roadGap=nearestRoute(x,z,140).distance,clear=T.MathUtils.smoothstep(roadGap,23,120);
  if(clear>0){let town=1;for(const v of pads)town=Math.min(town,T.MathUtils.smoothstep(Math.hypot(x-v.x,z-v.z),v.r+30,v.r+100));
   h+=town*ridge*clear*(62+26*Math.sin(x/112+z/74)+18*Math.cos(z/53)+11*Math.sin(x/39));
  }}
 return T.MathUtils.lerp(coastalHeight(x,z,h),x<origin.x-900?expandedHeight(x,z):h,smooth(origin.x-x,900,1700))}
// Cut service terraces to the elevation of their approach, including fill on the valley side.
const terraces=pads.map(p=>{
 const n=highlands(p.x)>.1?nearestRoute(p.x,p.z):p;
 return {...p,r:p.kind==='waterfall'?62:p.r,level:interiorHeight(n.x,n.z,baseHeight(n.x,n.z),()=>nearestRoute(n.x,n.z,24))};
});
const terraceCells=new Map<string,typeof terraces>();
for(const p of terraces){const r=p.r+65;
 for(let gx=Math.floor((p.x-r)/256);gx<=Math.floor((p.x+r)/256);gx++)for(let gz=Math.floor((p.z-r)/256);gz<=Math.floor((p.z+r)/256);gz++){
  const key=gx+','+gz,list=terraceCells.get(key)??[];list.push(p);terraceCells.set(key,list);
 }
}
export function terrainRelief(x:number,z:number){
 const relief=roadsideRelief(x,z,STEP);
 if(!relief)return 0;
 const basin=basinNear(x,z,165);
 let fade=basin?smooth(shoreDistance(basin,x,z),45,155):1;
 if(z>riverStart-160&&z<riverEnd+160)fade*=smooth(Math.max(Math.abs(x-riverX(z)),riverStart-z,z-riverEnd),55,155);
 if(Math.abs(z-creek.z)<creekHalfLength+170)fade*=smooth(Math.max(Math.abs(x-creekX(z)),Math.abs(z-creek.z)-creekHalfLength),62,160);
 for(const l of lakes)if(Math.abs(x-l.x)<l.r+175&&Math.abs(z-l.z)<l.r+175)
  fade*=smooth(Math.hypot(x-l.x,z-l.z)-l.r,70,165);
 return relief*fade;
}
function raw(x:number,z:number){let h=interiorHeight(x,z,baseHeight(x,z),()=>nearestRoute(x,z,24));for(const p of terraceCells.get(Math.floor(x/256)+','+Math.floor(z/256))??[]){const d=Math.hypot(x-p.x,z-p.z);if(d<p.r+65)h=T.MathUtils.lerp(p.level,h,T.MathUtils.smoothstep(d,p.r,p.r+65))}
 for(const l of lakes){const dx=x-l.x,dz=z-l.z;if(Math.abs(dx)>l.r+70||Math.abs(dz)>l.r+70)continue;
  const d=Math.hypot(dx,dz)-lakeRadius(l.r,Math.atan2(dz,dx));
  if(d<65)h=d<=0?12+Math.max(-5,d*.14):T.MathUtils.lerp(12,h,T.MathUtils.smoothstep(d,0,65));
 }
 if(z>=riverStart&&z<=riverEnd){const d=Math.abs(x-riverX(z));if(d<42)h=T.MathUtils.lerp(waterY(z)-3,h,T.MathUtils.smoothstep(d,riverBedWidth/2,42))}
 h+=terrainRelief(x,z);
 const cut=railCut(x,z);
 if(!cut)return h;
 // Protect every lattice vertex that can contribute to the adjacent road
 // or its shoulders, including the far corner of a ground triangle.
 const n=nearestRoute(x,z,32);
 const clearance=n.track.width/2+shoulderWidth+STEP*Math.SQRT2;
 return h-cut*smooth(n.distance,clearance,clearance+3);
}
// Road ribbons, streamed terrain and physics sample the same eight-metre lattice.
// A sliding 4096 m window covers the active cells. Distant samples replace
// only their own slot instead of flushing the whole cache during a trip.
const heightKeys=new Int32Array(512*512).fill(-1);
const heightValues=new Float64Array(heightKeys.length);
function gridHeight(x:number,z:number){
 const i=x/STEP,j=z/STEP,slot=((i&511)<<9)|(j&511);
 const key=(i+8192)*16384+j;
 if(heightKeys[slot]===key)return heightValues[slot];
 const h=raw(x,z);
 heightKeys[slot]=key;
 return heightValues[slot]=h;
}
export function height(x:number,z:number):number{
 const a=Math.floor(x/STEP)*STEP,b=Math.floor(z/STEP)*STEP,u=(x-a)/STEP,v=(z-b)/STEP;
 if(u===0&&v===0)return gridHeight(a,b);
 const h10=gridHeight(a+STEP,b),h01=gridHeight(a,b+STEP);
 if(u+v<=1){
  const h00=gridHeight(a,b);
  return h00+(h10-h00)*u+(h01-h00)*v;
 }
 const h11=gridHeight(a+STEP,b+STEP);
 return h11+(h01-h11)*(1-u)+(h10-h11)*(1-v);
}
export function bridgeAt(x:number,z:number){return bridges.find(b=>Math.abs((x-b.x)*b.dx+(z-b.z)*b.dz)<=b.halfLength&&Math.abs((x-b.x)*b.dz-(z-b.z)*b.dx)<=b.width/2)}
export function onCreekDeck(x:number,z:number){return Math.abs(x-creek.x)<=30&&Math.abs(z-creek.z)<=4.4}
// Small ridges and worn wheel lines are sampled by both the dirt ribbon and the tyres.
export function forestBed(x:number,z:number){
 if(x<-21000||x>-16320||z<-12500||z>-9900)return 0;
 const n=nearestRoute(x,z,2);
 if(n.track!==interior.forest)return 0;
 const fade=smooth(Math.min(n.index,n.track.points.length-2-n.index),9,23)
  *smooth(Math.min(Math.abs(x-footbridge.x),Math.abs(x-forestFord.x)),16,46);
 const ribs=.04*terrainNoise(x/5,z/5)+.025*terrainNoise((x+z)/2,(z-x)/2);
 const rut=.043*Math.exp(-(((n.distance-.59)/.26)**2));
 return fade*(1-smooth(n.distance,1.05,1.78))*(.096+ribs-rut);
}
export function roadBed(x:number,z:number){return onTimberDeck(x,z)?footbridge.level:onReservoirBridge(x,z)?reservoirBridge.level:onCreekDeck(x,z)?44:bridgeAt(x,z)?waterY(z)+7:onRailBridge(x,z)?plateau(x,z):height(x,z)+forestBed(x,z)}
function viaductPosition(x:number,z:number){
 if(x<viaductBounds.min.x||x>viaductBounds.max.x||z<viaductBounds.min.z||z>viaductBounds.max.z)return;
 const n=query(x,z,viaductIndex,viaduct.width/2+1);
 if(n.track!==viaduct)return;
 const a=viaduct.points[n.index],b=viaduct.points[n.index+1];
 const t=(n.index+Math.hypot(n.x-a.x,n.z-a.z)/Math.hypot(b.x-a.x,b.z-a.z))/(viaduct.points.length-1);
 const lift=7.6*smooth(t,viaductRiseStart,.42)*(1-smooth(t,.48,viaductRiseEnd));
 return {lift,nearest:n};
}
export function viaductRoadBed(x:number,z:number){return roadBed(x,z)+(viaductPosition(x,z)?.lift??0)}
export const pavementLift=.102;
const streamedIds=new Set(streamedTracks.map(track=>track.id));
export const groundOnRoute=(x:number,z:number,track:string)=>(track===BRISA_VIADUCT?viaductRoadBed(x,z):roadBed(x,z))+(streamedIds.has(track)?pavementLift:.06);
export const road=mainPlan.map(p=>new T.Vector3(p.x,roadBed(p.x,p.z),p.z));
export const routes=tracks.map(t=>({...t,points:t.id==='main'?road:t.points.map(p=>new T.Vector3(p.x,t.id===BRISA_VIADUCT?viaductRoadBed(p.x,p.z):roadBed(p.x,p.z),p.z))}));
export const roadLength=road.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(road[i]),0);
export const dirtLength=routes.filter(t=>t.surface==='terra').reduce((sum,t)=>sum+t.points.slice(1).reduce((d,p,i)=>d+p.distanceTo(t.points[i]),0),0);
function wheelTrack(x:number,z:number){
 const crossing=junctionTrack(x,z);
 if(crossing)return crossing;
 const n=nearestRoute(x,z,12);
 return n.distance<n.track.width/2?n.track:undefined;
}
export function surface(x:number,z:number){
 if(inSchool(x,z))return 'asfalto';
 if(bridgeAt(x,z)||onCobbles(x,z))return 'asfalto';
 return wheelTrack(x,z)?.surface??(pads.some(p=>Math.hypot(x-p.x,z-p.z)<p.r)?'terra':'grama');
}
export function contactSurface(x:number,z:number):import('./traction').ContactSurface{
 if(inSchool(x,z))return 'asfalto';
 if(bridgeAt(x,z))return 'asfalto';
 if(onCobbles(x,z))return 'paralelepipedo';
 const t=wheelTrack(x,z);
 if(t){
  return t.cobbles?'paralelepipedo':t.surface==='terra'?'terra':'asfalto';
 }
 if(pads.some(p=>Math.hypot(x-p.x,z-p.z)<p.r))return 'terra';
 return x>shoreline(z)-28?'areia':'grama';
}
export function cliffAt(x:number,z:number){
 if(Math.hypot(height(x+1,z)-height(x-1,z),height(x,z+1)-height(x,z-1))<=2.4)return false;
 // A steep bank under a bridge must not stop traffic on its deck.
 return !(onTimberDeck(x,z)||onReservoirBridge(x,z)||onCreekDeck(x,z)||bridgeAt(x,z)||onRailBridge(x,z));
}
export function ground(x:number,z:number,referenceY?:number){
 return floors.at(x,z,terrainGround(x,z,referenceY));
}
function terrainGround(x:number,z:number,referenceY?:number){
 if(x<origin.x-800){
  const n=nearestRoute(x,z,12);
  // Blend the two pavement heights across the streaming boundary.
  const blend=smooth(origin.x-x,800,900);
  if(streamedIds.has(n.track.id)){
   const edge=n.track.width/2+(n.track===interior.forest?.23:shoulderWidth);
   return roadBed(x,z)+T.MathUtils.lerp(.06,pavementLift*(1-smooth(n.distance,edge,edge+1.5)),blend);
  }
  if(n.distance===12&&!onRailBridge(x,z))return height(x,z)+.06*(1-blend);
 }
 const base=roadBed(x,z)+.06;
 if(referenceY===undefined)return base;
 const ramp=viaductPosition(x,z);
 return ramp&&ramp.nearest.distance<=viaduct.width/2&&referenceY>=base+ramp.lift-1.15?base+ramp.lift:base;
}
// Visible water at a tyre, including shallows outside the deep-water mask.
export function waterSurfaceAt(x:number,z:number):number|undefined{
 if(inForestFord(x,z))return height(x,z)+pavementLift+.095;
 if(onFord(x,z)&&Math.abs(z-ford.z)<13){
  const {center,radius}=fordSection(z-ford.z);
  if(Math.abs(x-ford.x-center)<radius)return height(x,z)+.14;
 }
 if(x>6200&&Math.abs(z)<=8500&&x>=shoreline(z)&&height(x,z)<=0)return 0;
 const basin=basinNear(x,z);
 if(basin&&shoreDistance(basin,x,z)<=0&&!onReservoirBridge(x,z)&&height(x,z)<=basin.level)return basin.level;
 if(Math.abs(z-creek.z)<=creekHalfLength&&Math.abs(x-creekX(z))<creekWidth/2&&!onCreekDeck(x,z)&&height(x,z)<=42)return 42;
 if(z>=riverStart&&z<=riverEnd&&Math.abs(x-riverX(z))<riverWidth/2&&!bridgeAt(x,z)&&height(x,z)<=waterY(z))return waterY(z);
 for(const l of lakes)if((x-l.x)**2+(z-l.z)**2<(l.r+6)**2&&height(x,z)<=12)return 12;
}
export function deepWater(x:number,z:number){
 if(onReservoirBridge(x,z))return false;
 const basin=basinNear(x,z);
 if(basin&&shoreDistance(basin,x,z)<0&&height(x,z)<basin.level-.35)return true;
 if(onCreekDeck(x,z))return false;
 if(Math.abs(z-creek.z)<=creekHalfLength&&Math.abs(x-creekX(z))<creekWidth/2&&height(x,z)<42)return true;
 if(x>shoreline(z)+8)return true;
 if(bridgeAt(x,z))return false;
 if(lakes.some(l=>Math.abs(x-l.x)<l.r+10&&Math.abs(z-l.z)<l.r+10&&height(x,z)<12))return true;
 return z>=riverStart&&z<=riverEnd&&Math.abs(x-riverX(z))<riverWidth/2&&height(x,z)<waterY(z);
}
export const terrainSurface=(cx:number,cz:number)=>cx>shoreline(cz)-200?'sand':'grass';
const tileTemplate=new T.PlaneGeometry(256,256,256/STEP,256/STEP).rotateX(-Math.PI/2);
export function* terrainSteps(cx=0,cz=0,size=256,material?:T.MeshStandardMaterial){
 const g=size===256?tileTemplate.clone():new T.PlaneGeometry(size,size,size/STEP,size/STEP).rotateX(-Math.PI/2);
 g.translate(cx,0,cz);
 let complete=false;
 try{
  const p=g.attributes.position,colors=new Float32Array(p.count*3),tint=new T.Color();
  const region=new Uint8Array(p.count*2);
  const aligned=(cx-size/2)%STEP===0&&(cz-size/2)%STEP===0&&size%STEP===0;
  const clay=new T.Color(0xaa735a),stone=new T.Color(0x766b59),peak=new T.Color(0x898982);
  for(let i=0;i<p.count;i++){
   const x=aligned?Math.round(p.getX(i)):p.getX(i),z=aligned?Math.round(p.getZ(i)):p.getZ(i);
   const sample=aligned?gridHeight:height,h=sample(x,z);
   p.setY(i,h);
   const c=biomeColor(x,z,tint),basin=basinNear(x,z,25);
   if(basin&&shoreDistance(basin,x,z)<25)c.setHex(0xcbb782);
   else if(h<17&&lakes.some(l=>Math.abs(x-l.x)<l.r+35&&Math.abs(z-l.z)<l.r+35))c.setHex(0xc8b782);
   else if((z>=riverStart&&z<=riverEnd&&h<waterY(z)+3&&Math.abs(x-riverX(z))<riverWidth/2+6)||
           (Math.abs(z-creek.z)<=creekHalfLength&&h<42&&Math.abs(x-creekX(z))<creekWidth/2))
    c.setHex(0xa79a80);
   else{
    const slope=Math.abs(sample(x+STEP,z)-h)+Math.abs(sample(x,z+STEP)-h);
    region[i*2]=Math.round(255*farmland(x,z)*(1-smooth(slope,2.6,6)));
    region[i*2+1]=Math.round(255*scrub(x,z));
    if(h>145)c.lerp(peak,.53);
    if(slope>3)c.lerp(highlands(x)>.2?clay:stone,smooth(slope,3,15));
   }
   c.toArray(colors,i*3);
   if(i%16===15)yield;
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  g.setAttribute('region',new T.BufferAttribute(region,2,true));
  yield;g.computeVertexNormals();yield;worldUV(g,6);
  const mesh=new T.Mesh(g,material??surfaceMaterial(terrainSurface(cx,cz),0xffffff,true));
  mesh.receiveShadow=true;complete=true;
  return mesh;
 }finally{if(!complete)g.dispose()}
}
export function terrain(cx=0,cz=0,size=256){const work=terrainSteps(cx,cz,size);let step=work.next();while(!step.done)step=work.next();return step.value}
export function ribbon(points:T.Vector3[],width:number,color:number,offset=.055,bed=roadBed,roundEnds?:{start:number;end:number}){
  points=points.filter((p,i)=>i===0||p.distanceToSquared(points[i-1])>1e-10);
  const vertices:number[]=[],indices:number[]=[],columns=Math.max(2,Math.ceil(width/.5));
  for(let i=0;i<points.length;i++){const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,len=Math.max(1e-8,Math.hypot(dx,dz));
    // Round the outside corner within the cross street's half-width.
    const cap=roundEnds?(i===0?-roundEnds.start:i===points.length-1?roundEnds.end:0):0;
    for(let j=0;j<=columns;j++){
      const side=(j/columns-.5)*width;
      const along=cap?Math.sign(cap)*Math.min(Math.abs(cap),Math.sqrt(Math.max(0,width*width/4-side*side))):0;
      const x=p.x+dz/len*side+dx/len*along,z=p.z-dx/len*side+dz/len*along;
      vertices.push(x,bed(x,z)+offset,z);
    }
    if(i<points.length-1)for(let j=0;j<columns;j++){const n=i*(columns+1)+j;indices.push(n,n+columns+1,n+1,n+1,n+columns+1,n+columns+2)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();worldUV(g,4);const kind=color===0x555d59?'asphalt':'dirt';const material=(color===0xe8d5a0||color===0xf0d9a0)?new T.MeshStandardMaterial({color,roughness:1}):surfaceMaterial(kind,color);const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;return mesh;
}
// Copy terrain triangles inside a disk: no floating flat disk, no mismatched contact plane.
export function terrainPatch(cx:number,cz:number,r:number,color:number){
  const positions:number[]=[];
  for(let x=Math.floor((cx-r)/STEP)*STEP;x<cx+r;x+=STEP)for(let z=Math.floor((cz-r)/STEP)*STEP;z<cz+r;z+=STEP){
    const triangles=[[[x,z],[x,z+STEP],[x+STEP,z]],[[x,z+STEP],[x+STEP,z+STEP],[x+STEP,z]]];
    for(const tri of triangles){const mx=(tri[0][0]+tri[1][0]+tri[2][0])/3,mz=(tri[0][1]+tri[1][1]+tri[2][1])/3;if(Math.hypot(mx-cx,mz-cz)>r)continue;for(const [px,pz] of tri)positions.push(px,height(px,pz)+.055,pz);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();worldUV(g,4);const kind=color===0x555d59?'asphalt':'dirt';const material=(color===0xe8d5a0||color===0xf0d9a0)?new T.MeshStandardMaterial({color,roughness:1}):surfaceMaterial(kind,color);const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;return mesh;
}
