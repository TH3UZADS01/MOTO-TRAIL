import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BRISA_VIADUCT,brisaBeachEntrance,brisaPortoEntrance} from '../src/map-layout';
import {deepWater,ground,nearest,nearestTravelRoute,roadBed,routes,viaductRoadBed,villages,viewpoints} from '../src/terrain';
import {Navigation,roadPath} from '../src/navigation';
import {Ride} from '../src/riding';
import {OnFoot} from '../src/on-foot';
import {buildBrisaViaduct} from '../src/brisa-viaduct';
import {blocked,overlapsHeight,type Obstacle} from '../src/obstacle';
import {VerticalPhysics} from '../src/vertical-physics';
import {SoloTraffic} from '../src/solo-traffic.mjs';
import {RoomTraffic} from '../server/traffic.mjs';

const main=routes[0],coast=routes.find(r=>r.id==='coast')!,ramp=routes.find(r=>r.id===BRISA_VIADUCT)!;
const crossing=ramp.points.slice(5,-5).find(p=>nearest(p.x,p.z,main.points).distance<1.5)!;

test('the Brisa connector is a dry, gradual shortcut with separate levels at the crossing',()=>{
 assert.ok(crossing);
 const lower=ground(crossing.x,crossing.z);
 const upper=ground(crossing.x,crossing.z,crossing.y);
 assert.ok(upper-lower-.85>=5.5);
 assert.equal(nearestTravelRoute(crossing.x,crossing.z,lower).track.id,'main');
 assert.equal(nearestTravelRoute(crossing.x,crossing.z,upper).track.id,BRISA_VIADUCT);
 for(let i=1;i<ramp.points.length;i++){
  const a=ramp.points[i-1],b=ramp.points[i];
  assert.ok(!deepWater(b.x,b.z));
  assert.ok(Math.abs(b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z)<.09);
 }
 const porto=villages.find(v=>v.name==='Porto do Sol')!;
 const path=roadPath(coast.points[brisaBeachEntrance-22],porto);
 assert.ok(path?.points.some(p=>ramp.points.includes(p as typeof crossing)));
});

test('GPS uses the Brisa shortcut in both directions and reroutes between levels',()=>{
 const porto=villages.find(v=>v.name==='Porto do Sol')!,beach=viewpoints.find(v=>v.name==='Praia da Brisa')!;
 const rampPoints=new Set(ramp.points);
 const usesRamp=(path:ReturnType<typeof roadPath>)=>path?.points.some(p=>rampPoints.has(p as typeof crossing));
 assert.ok(usesRamp(roadPath(beach,porto)));
 assert.ok(usesRamp(roadPath(porto,beach)));
 const below={x:crossing.x,z:crossing.z,y:ground(crossing.x,crossing.z)};
 const gps=new Navigation();
 gps.mark(porto);
 gps.update(below);
 assert.ok(gps.path&&!usesRamp(gps.path));
 gps.update(crossing);
 assert.ok(usesRamp(gps.path));
 gps.update(below);
 assert.ok(gps.path&&!usesRamp(gps.path));
});

test('solo traffic follows the shared NPC lanes across the Brisa deck in both directions',()=>{
 const {route}=new RoomTraffic();
 const sections=route.sections.filter(s=>s.road===BRISA_VIADUCT);
 assert.deepEqual(new Set(sections.map(s=>s.dir)),new Set([1,-1]));
 const observed=new Set<number>();
 for(const [track,index] of [[coast,brisaBeachEntrance-22],[main,brisaPortoEntrance-22]] as const){
  const solo=new SoloTraffic(route),bike=new Ride();
  const p=track.points[index],next=track.points[index+1];
  bike.x=p.x;bike.y=p.y;bike.z=p.z;
  bike.heading=Math.atan2(next.x-p.x,next.z-p.z);
  for(let i=0;i<900&&observed.size<2;i++){
   solo.update(.1,{receive(){}},bike,bike,true);
   for(const car of solo.simulation.cars){
    const section=sections.find(s=>car.segment>=s.start&&car.segment<=s.end);
    if(section&&car.y-ground(car.x,car.z)>5)observed.add(section.dir);
   }
  }
 }
 assert.deepEqual(observed,new Set([1,-1]));
});

test('the suspension follows both ramps and the lower road at riding speed',()=>{
 const crossIndex=nearest(crossing.x,crossing.z,main.points).index;
 for(const points of [ramp.points,main.points.slice(crossIndex-18,crossIndex+19)]){
  const physics=new VerticalPhysics(),wheelbase=1.28;
  physics.align(points[0].y+.06,points[0].y+.06,wheelbase);
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z;
   const steps=Math.ceil(Math.hypot(dx,dz)/.23),heading=Math.atan2(dx,dz);
   for(let j=1;j<=steps;j++){
    const t=j/steps,x=a.x+t*dx,z=a.z+t*dz;
    physics.step(1/60,x-dx/steps,z-dz/steps,x,z,heading,wheelbase,0,'simcade',
     (x,z)=>ground(x,z,physics.y));
    assert.ok(Math.abs(physics.y-(a.y+(b.y-a.y)*t+.06))<.25);
   }
  }
 }
});

test('the rider stays on the selected road level and a saved bike can return to the deck',()=>{
 const bike=new Ride(),foot=new OnFoot();
 const lower=ground(crossing.x,crossing.z);
 bike.x=crossing.x;bike.z=crossing.z;bike.y=lower;bike.contact();
 assert.ok(Math.abs(bike.y-lower)<.12);
 for(const p of ramp.points){
  bike.x=p.x;bike.z=p.z;bike.contact();
  assert.ok(Math.abs(bike.y-p.y-.06)<.12);
 }
 bike.x=crossing.x;bike.y=crossing.y;bike.z=crossing.z;bike.contact();
 assert.ok(foot.mount(bike,[]));
 for(let i=0;i<90;i++)foot.step(1/60,bike,0,0,[]);
 assert.equal(foot.mode,'WALKING');
 assert.ok(foot.y>lower+6);
 const saved=foot.snapshot(bike),restored=new Ride();
 new OnFoot().restore(restored,saved,[]);
 assert.ok(Math.abs(restored.y-bike.y)<.12);
});

test('parapets block vehicles on the deck and leave a clear lower highway',()=>{
 const obstacles:Obstacle[]=[];
 buildBrisaViaduct(ramp,coast,obstacles);
 const lower=nearest(crossing.x,crossing.z,main.points);
 const p=main.points[lower.index];
 for(const point of main.points.slice(lower.index-5,lower.index+6)){
  assert.ok(!obstacles.some(o=>overlapsHeight(o,point.y,point.y+1.6)&&blocked(o,point.x,point.z,1)));
 }
 const rail=obstacles.find(o=>o.halfX===.13&&Math.hypot(o.x-p.x,o.z-p.z)<7);
 assert.ok(rail&&overlapsHeight(rail,crossing.y,crossing.y+1.6));
 assert.ok(!overlapsHeight(rail,p.y,p.y+1.6));
});

test('both merges stay flush across the full pavement and the flyover clears the lower lanes',()=>{
 const obstacles:Obstacle[]=[];
 buildBrisaViaduct(ramp,coast,obstacles);
 for(const lower of [coast,main]){
  const join=lower===coast?ramp.points[0]:ramp.points.at(-1)!;
  const index=nearest(join.x,join.z,lower.points).index;
  for(let i=index-24;i<index+25;i++){
   const a=lower.points[i],b=lower.points[i+1],dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
   for(const t of [0,.25,.5,.75])for(const fraction of [-.95,-.65,-.3,0,.3,.65,.95]){
    const lateral=lower.width/2*fraction;
    const x=a.x+dx*t+dz/span*lateral,z=a.z+dz*t-dx/span*lateral;
    const y=ground(x,z);
    assert.ok(Math.abs(viaductRoadBed(x,z)-roadBed(x,z))<.01,lower.id+' merge has a raised edge');
    assert.ok(Math.abs(ground(x,z,y)-y)<.01,lower.id+' original lane launches the rider');
    assert.ok(!obstacles.some(o=>overlapsHeight(o,y,y+1.6)&&blocked(o,x,z,.24)),lower.id+' merge is obstructed');
   }
  }
 }
});
