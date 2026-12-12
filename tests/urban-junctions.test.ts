import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene} from 'three';
import {town,besideTrack} from '../src/alem-da-rodovia';
import {interior,type Track} from '../src/map-layout';
import {minimapView} from '../src/minimap';
import {clipRoad,junctions,roadQuad,shoulderWidth} from '../src/road-junctions';
import {interiorScenery} from '../src/interior-scenery';
import {contactSurface,nearestRoute} from '../src/terrain';
import {pavementRelief} from '../src/pavement';
import {makeWorld} from '../src/world';
import {blocked,type Obstacle} from '../src/obstacle';
import {context} from './canvas-stub';

(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};

test('minimap keeps forward up and right on the right in town and on the highway',()=>{
 for(const {x,z} of [town,{x:town.x+956,z:town.z},{x:0,z:0}]){
  for(const h of [0,Math.PI/2,Math.PI,1.5*Math.PI,-.7,2*Math.PI+.35]){
   const {point,radius}=minimapView(x,z,h,220,160);
   assert.deepEqual(point(x,z),[110,80]);
   const [frontX,frontY]=point(x+Math.sin(h)*100,z+Math.cos(h)*100);
   const [rightX,rightY]=point(x-Math.cos(h)*100,z+Math.sin(h)*100);
   assert.ok(Math.abs(frontX-110)<1e-8&&frontY<80);
   assert.ok(Math.abs(rightY-80)<1e-8&&rightX>110);
   assert.ok(Math.abs((rightX-110)-(80-frontY))<1e-8);
   assert.ok(radius*(rightX-110)/100>=Math.hypot(110,80));
  }
 }
});

type Point={x:number;z:number};
function contains(poly:Point[],p:Point){
 return poly.every((a,i)=>{
  const b=poly[(i+1)%poly.length];
  return (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)<=1e-8;
 });
}

test('each approach has exactly one continuous riding surface and no shoulder across it',()=>{
 const faces:{poly:Point[];shoulder:boolean;track:Track}[]=[];
 const samples:Point[]=[];
 for(const [track,joins] of junctions)for(const [i,join] of joins){
  const h=track.width/2;
  for(const [lo,hi,shoulder] of [[-h,h,false],[-h-shoulderWidth,-h,true],[h,h+shoulderWidth,true]] as const){
   const masks=shoulder?join.shoulder:join.pavement;
   for(const poly of clipRoad(roadQuad(track,i,lo,hi),masks))faces.push({poly,shoulder,track});
  }
  for(const f of [-.91,-.47,.04,.742,.94]){
   const a=besideTrack(track,i,h*f),b=besideTrack(track,i+1,h*f);
   for(const t of [.173,.637])samples.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
  }
 }
 assert.ok(samples.length>1000);
 for(const p of samples){
  const hits=faces.filter(f=>contains(f.poly,p));
  const label=hits.map(f=>f.track.id).join(', ')+' at '+p.x+', '+p.z;
  assert.equal(hits.length,1,label);
  assert.equal(hits[0].shoulder,false,label);
  if(Math.abs(p.x-town.x)<600&&Math.abs(p.z-town.z)<550){
   const track=hits[0].track;
   const stone=!!track.cobbles;
   if(track.surface==='asfalto')assert.equal(contactSurface(p.x,p.z),stone?'paralelepipedo':'asfalto',label);
   assert.equal(pavementRelief(p.x,p.z)!==0,stone,label);
  }
 }
});

test('zebras are on unobstructed avenue approaches, never past a street end',()=>{
 const crossings=new Set<number>();
 for(const [track,joins] of junctions)for(const [i,join] of joins){
  if(!join.crosswalk)continue;
  assert.ok(track===interior.rows[2]||track===interior.columns[2]);
  assert.equal(join.shoulder.length,0);
  const p=track.points[i].clone().lerp(track.points[i+1],.5);
  const index=interior.junctions.findIndex(q=>p.distanceTo(q)<24);
  assert.ok(index>=0&&!crossings.has(index));
  crossings.add(index);
  for(const j of [i,i+1])for(const side of [-1,1]){
   const q=besideTrack(track,j,side*(track.width/2-.72));
   assert.equal(contactSurface(q.x,q.z),'asfalto');
  }
 }
 assert.equal(crossings.size,9);
});

test('the visible material determines tyre grip and cobble vibration at every town junction',()=>{
 for(const [i,p] of interior.junctions.entries()){
  const stone=interior.rows[Math.floor(i/5)].cobbles&&interior.columns[i%5].cobbles;
  assert.equal(contactSurface(p.x,p.z),stone?'paralelepipedo':'asfalto','junction '+i);
  assert.equal(pavementRelief(p.x,p.z)!==0,!!stone,'junction '+i);
 }
});

test('route boards are spaced, outside town and off the carriageway, with no second sign generator',()=>{
 const {entranceSigns,build}=interiorScenery();
 const publicRoads=interior.roads.filter(t=>!t.privateAccess&&t.roadClass!=='urbana'&&t.roadClass!=='trilha');
 assert.equal(entranceSigns.length,2*publicRoads.length);
 for(const road of publicRoads){
  const signs=entranceSigns.filter(p=>p.name===road.name);
  for(const end of [road.points[0],road.points.at(-1)!]){
   assert.equal(signs.filter(p=>Math.hypot(p.x-end.x,p.z-end.z)<350).length,1,road.name);
  }
 }
 for(const p of entranceSigns){
  assert.ok(Math.abs(p.x-town.x)>=650||Math.abs(p.z-town.z)>=640,p.name);
  assert.ok(!entranceSigns.some(q=>q!==p&&Math.hypot(p.x-q.x,p.z-q.z)<40),p.name);
  for(let i=-5;i<=5;i++){
   const x=p.x+Math.cos(p.angle)*p.width*i/10,z=p.z-Math.sin(p.angle)*p.width*i/10;
   const n=nearestRoute(x,z);
   assert.ok(n.distance>n.track.width/2+shoulderWidth,p.name);
  }
 }
 const scene=new Scene();
 makeWorld(scene);
 scene.traverse(o=>{
  const label=o.userData.label;
  if(label)assert.ok(!interior.roads.some(t=>label.startsWith(t.name+' · ')),label);
 });
 let shops=0;
 const group=new Group(),hits:Obstacle[]=[];
 for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){
  for(const _ of build(Math.round(town.x/256)+gx,Math.round(town.z/256)+gz,group,hits)){}
 }
 group.traverse(o=>{
  const label=o.userData.label;
  if(!label)return;
  if(label==='Casa de Ração')shops++;
  const {x,z}=o.position;
  if(interior.roads.some(t=>label===t.name)){
   // A border tile can also include the start of the highway outside town.
   assert.ok(entranceSigns.some(s=>s.name===label&&Math.hypot(s.x-x,s.z-z)<.06),label);
  }
  for(let i=-5;i<=5;i++){
   const px=x+Math.cos(o.rotation.y)*o.scale.x*i/10,pz=z-Math.sin(o.rotation.y)*o.scale.x*i/10;
   assert.ok(!hits.some(h=>h.r>1&&blocked(h,px,pz,.05)),label+' overlaps a building');
  }
 });
 assert.ok(shops>0);
});
