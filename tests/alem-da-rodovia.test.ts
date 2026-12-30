import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene,Vector3} from 'three';
import {interior,horizons,places,villages} from '../src/map-layout';
import {makeInterior,dam} from '../src/alem-da-rodovia';
import {basins,railSpan} from '../src/interior-terrain';
import {interiorScenery} from '../src/interior-scenery';
import {contactSurface,deepWater,ground,height,nearest,routes,stations} from '../src/terrain';
import {roadPath,Navigation} from '../src/navigation';
import {pavementRelief} from '../src/pavement';
import {makeWorld,obstacles} from '../src/world';
import {blocked,overlapsHeight,type Obstacle} from '../src/obstacle';
import {Ride} from '../src/riding';
import {OnFoot} from '../src/on-foot';
import {eligibleFreight,offer} from '../src/career';
import {context} from './canvas-stub';
(globalThis as any).document={createElement:()=>({width:0,height:0,getContext:()=>context})};

test('survey is deterministic, entirely within the existing highway and has dry continuous roadbeds',()=>{
 const other=makeInterior(horizons.roads,horizons.bypass);
 const loop=horizons.roads.flatMap(t=>t.points);
 function inside(p:Vector3){
  let crossings=0;
  for(let i=1;i<loop.length;i++){const a=loop[i-1],b=loop[i];
   if((a.z>p.z)!==(b.z>p.z)&&p.x<a.x+(b.x-a.x)*(p.z-a.z)/(b.z-a.z))crossings++;
  }
  return crossings%2===1;
 }
 assert.deepEqual(other.sites,interior.sites);
 assert.equal(new Set(places.map(s=>s.name)).size,places.length);
 for(const [index,t] of interior.roads.entries()){
  assert.deepEqual(other.roads[index].points,t.points);
  const r=routes.find(r=>r.id===t.id)!;
  for(let i=1;i<r.points.length;i++){const p=r.points[i],a=r.points[i-1],length=Math.hypot(p.x-a.x,p.z-a.z);
   assert.ok(length>0&&length<8,t.id+' gap '+length);
   assert.ok(Math.abs(p.y-a.y)/length<(t.roadClass==='trilha'?.36:.25),t.id+' grade at '+i);
   assert.equal(deepWater(p.x,p.z),false,t.id+' flooded at '+i);
   if(i%43===0&&i<r.points.length-1)assert.ok(inside(p),t.id+' outside the ring');
  }
 }
});

test('every signed destination routes from the old map; freight and route preferences use actual road distance',()=>{
 const start=villages[0],nav=new Navigation();
 for(const to of interior.sites){
  const path=roadPath(start,to);assert.ok(path?.metres&&path.metres>600,to.name);
  if(interior.freight.includes(to)){
   assert.ok(eligibleFreight(start,to));const job=offer('Documentos',start,to,1,'pop');
   assert.ok(Math.abs(job.referenceKm!-path.metres/1000)<.01,to.name);
  }
 }
 const to=interior.sites.find(s=>s.name==='Mirante do Alto da Pedra')!;
 const [short,paved,trail]=(['curta','rápida','trilha'] as const).map(mode=>roadPath(start,to,mode)!);
 assert.ok(paved.metres>short.metres&&trail.metres>short.metres);
 assert.notDeepEqual(paved.metres,trail.metres);
 const distance=offer('Documentos',start,to,1,'pop').referenceKm!;
 assert.ok(Math.abs(distance-short.metres/1000)<.01);
 const {markets,dealers,townStops}=interiorScenery();
 for(const site of [...markets,...dealers,...townStops,...stations.slice(-2)])assert.ok(roadPath(start,site),site.name);
 nav.mark(to,'trilha');nav.update(start);assert.equal(nav.remaining>0,true);nav.cancel();assert.equal(nav.goal,null);
 assert.equal(roadPath(start,basins[0]),null);
});

test('streamed props leave the travel lanes, service counters and farm gates clear',()=>{
 const props=interiorScenery(),byCell=new Map<string,Obstacle[]>();
 function hits(x:number,z:number){
  const gx=Math.round(x/256),gz=Math.round(z/256),key=gx+','+gz;
  let local=byCell.get(key);
  if(!local){
   local=[];for(let a=gx-1;a<=gx+1;a++)for(let b=gz-1;b<=gz+1;b++){
    const group=new Group();for(const _ of props.build(a,b,group,local)){}
    group.traverse(o=>{if('isInstancedMesh' in o)(o as import('three').InstancedMesh).dispose()});
   }
   byCell.set(key,local);
  }
  return local;
 }
 for(const r of interior.roads)for(let i=0;i<r.points.length;i+=2){
  const p=r.points[i],y=ground(p.x,p.z);
  assert.ok(!hits(p.x,p.z).some(o=>overlapsHeight(o,y,y+3.3)&&blocked(o,p.x,p.z,.55)),r.id+' obstructed at '+i);
 }
 for(const p of interior.rail){
  for(const o of hits(p.x,p.z)){
   if(o.r<3||Math.hypot(o.x-p.x,o.z-p.z)>o.r+12)continue;
   const n=nearest(o.x,o.z,interior.rail);
   assert.ok(!blocked(o,n.x,n.z,1.25),'railway obstructed at '+n.index);
  }
 }
 for(const s of interior.sites.filter(s=>s.feature==='station')){
  assert.ok(hits(s.x,s.z).some(o=>o.halfX===6.5&&o.halfZ===4.5&&Math.hypot(o.x-s.x,o.z-s.z)<42),s.name);
 }
 assert.ok(props.dealers.length&&props.markets.length);
 for(const p of [...props.dealers,...props.markets,...interior.freight])assert.ok(!hits(p.x,p.z).some(o=>blocked(o,p.x,p.z,.5)),p.name);
});

test('reservoir, dam, rail deck and enduro use physical heights and rideable surfaces',()=>{
 for(const t of interior.roads.filter(t=>t.roadClass==='urbana')){
  const p=t.points[21];
  assert.equal(contactSurface(p.x,p.z),t.cobbles?'paralelepipedo':'asfalto');
  assert.equal(pavementRelief(p.x,p.z)!==0,!!t.cobbles);
 }
 assert.ok(deepWater(basins[0].x,basins[0].z));
 assert.ok(ground(dam.x,dam.z)>dam.level+4&&!deepWater(dam.x,dam.z));
 assert.ok(ground(railSpan.x,railSpan.z)-height(railSpan.x,railSpan.z)>3);
 const mx=routes.find(t=>t.id==='motocross-ida')!,b=new Ride();
 const soils=new Set<string>();let articulation=0;
 for(let i=2;i<mx.points.length-3;i++){
  const p=mx.points[i],q=mx.points[i+1];soils.add(contactSurface(p.x,p.z));
  b.x=p.x;b.z=p.z;b.heading=Math.atan2(q.x-p.x,q.z-p.z);b.contact();
  articulation=Math.max(articulation,Math.abs(b.pitch));assert.ok(Number.isFinite(b.pitch));
 }
 assert.deepEqual(soils,new Set(['terra']));
 assert.ok(articulation>.05);
 const world=makeWorld(new Scene()),old=stations[0],here=interior.sites[0];
 for(const site of [here,old,here]){
  for(let i=0;i<3500;i++){world.update(site.x,site.z,i*16.7);if(!world.queue.pending)break}
  assert.ok(world.ready&&world.chunkCount<=101);
 }
 const site=interior.freight[1],foot=new OnFoot();
 foot.restore(b,{id:b.spec.id,bx:site.x,bz:site.z,bh:1,x:site.x,z:site.z,walking:false,side:1},obstacles);
 assert.equal(b.x,site.x);
 const previous={id:b.spec.id,bx:basins[0].x,bz:basins[0].z,bh:1,x:basins[0].x,z:basins[0].z,walking:false,side:1 as const};
 foot.restore(b,previous,[]);
 // Since water became traversable, even a submerged save retains its exact position.
 assert.deepEqual([b.x,b.z,b.heading],[previous.bx,previous.bz,previous.bh]);
});
