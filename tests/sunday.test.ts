import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sundayAction,journal,readSunday,original,preservesSunday,type Sunday} from '../src/sunday';
import {destinations,SundayWorld} from '../src/sunday-world';
import {checkpointSites} from '../src/police';
import {enforcementSites} from '../src/radars';
import {roadPath} from '../src/navigation';
import * as T from 'three';

test('sunday: both finishes survive reload, one local Pop per player, real map access',()=>{
 const p=destinations(checkpointSites(enforcementSites()));
 for(const [from,to] of [[p.workshop,p.coffee],[p.coffee,p.lookout],[p.register,p.officer]]){
  const path=roadPath(from,to);
  assert.ok(path,from.name);console.log(to.name,path.metres);
 }
 for(const paint of [original,'#113377']){
  const c={money:0,sunday:{step:4,paused:false} as Sunday};
  for(const a of ['papers','register','officer','paint','optional','invite'] as const)sundayAction(c,a,paint);
  const s=readSunday(c.sunday)!;
  assert.equal(s.paint,paint);assert.ok(s.souvenir);assert.equal(s.step,9);assert.equal(c.money,0);
  assert.equal(preservesSunday(s,{...s,paint:'#cccccc'}),false);
  const scene=new T.Scene(),world=new SundayWorld(scene,p);
  world.draw(undefined,p.workshop,p.workshop,0,0,0);
  const pop=world.pop!;
  assert.ok(pop.dirt.value>0);
  world.draw(s,p.workshop,p.workshop,0,0,0);
  assert.equal(pop.dirt.value,0);assert.equal(world.pop,pop);
  assert.ok(pop.paintMaterials.length);
 }
});

import {Outing} from '../src/sunday-ride';
import {rejectPhoto} from '../src/sunday-photo';
import {makeWorld,obstacles} from '../src/world';
import {blocked,overlapsHeight} from '../src/obstacle';
import {ground,nearestRoute} from '../src/terrain';
import {createBike} from '../src/vehicle-models';

test('sunday: both legs traverse scenery with detours, overtakes, stops and reconnects',()=>{
 const p=destinations(checkpointSites(enforcementSites()));
 const context=new Proxy({},{get:()=>()=>{}});
 (globalThis as any).document={createElement:()=>({getContext:()=>context})};
 try{makeWorld(new T.Scene())}finally{delete (globalThis as any).document}
 for(const [step,from,to] of [[10,p.workshop,p.coffee],[12,p.coffee,p.lookout]] as const){
  let ride=new Outing(step,from,to);
  const free=()=>false;
  for(let i=0;i<100;i++)ride.tick(.1,{x:0,z:999999},free,free);
  assert.equal(ride.metres,0);
  for(let i=0;i<200;i++)ride.tick(.1,to,free,free);
  assert.ok(ride.metres>50);
  const {x,z}=ride.position,centre=nearestRoute(x,z);
  assert.ok((z-centre.z)*Math.sin(ride.yaw)-(x-centre.x)*Math.cos(ride.yaw)>.5,
   'Firmino keeps right on leg '+step);
  ride=new Outing(step,from,to,Math.floor(ride.metres));
  let near:typeof obstacles=[],cx=Infinity,cz=Infinity;
  const hit=(x:number,z:number)=>{
   if(Math.hypot(cx-x,cz-z)>25){
    cx=x;cz=z;near=obstacles.filter(o=>Math.hypot(o.x-x,o.z-z)<o.r+35);
   }
   const y=ground(x,z);
   return near.some(o=>blocked(o,x,z,.4)&&overlapsHeight(o,y,y+1.7));
  };
  let done=false;
  for(let i=0;i<16000&&!done;i++)done=ride.tick(.08,{x:ride.position.x+6,z:ride.position.z},free,hit);
  assert.ok(done,JSON.stringify([step,ride.metres,ride.position,near.filter(o=>blocked(o,ride.position.x,ride.position.z,3))]).slice(0,500));
 }
});

test('sunday: shutter rejects movement, occlusion and framing on real Pop models',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1.6,.1,60);
 const bike=createBike('pop').root,pop=createBike('pop').root;
 scene.add(bike,pop);bike.position.x=-1;pop.position.x=1;
 camera.position.set(0,2,5);camera.lookAt(0,.6,0);camera.updateMatrixWorld();scene.updateMatrixWorld();
 const c={scene,camera,bike,speed:0,parked:true,player:bike.position};
 assert.equal(rejectPhoto(c,pop,true),undefined);
 assert.ok(rejectPhoto({...c,speed:2},pop,true));
 camera.lookAt(0,2,10);camera.updateMatrixWorld();assert.ok(rejectPhoto(c,pop,true));
 camera.lookAt(0,.6,0);camera.updateMatrixWorld();
 const wall=new T.Mesh(new T.BoxGeometry(10,10,.2),new T.MeshBasicMaterial());
 wall.position.z=2;scene.add(wall);scene.updateMatrixWorld();assert.ok(rejectPhoto(c,pop,true));
});

import {script} from '../src/sunday-dialogue';

test('sunday: independent starts, pause, resume, reservations and unique repair',()=>{
 const ids=Object.values(script).flat().map(l=>l.id);
 assert.equal(new Set(ids).size,ids.length);
 const c:{money:number;sunday?:Sunday}={money:0};
 sundayAction(c,'install');assert.equal(c.money,0);
 for(const a of ['start','meet','offer','offer','pause','part'] as const)sundayAction(c,a);
 assert.equal(journal(c.sunday).reserve,180);
 assert.equal(c.money,0);
 sundayAction(c,'resume');sundayAction(c,'part');
 c.sunday=readSunday(JSON.parse(JSON.stringify(c.sunday)));
 assert.ok(journal(c.sunday).part);assert.equal(journal(c.sunday).reserve,0);
 sundayAction(c,'install');sundayAction(c,'install');
 assert.equal(c.money,150);assert.ok(!journal(c.sunday).part);
 assert.ok(!preservesSunday(c.sunday,undefined));
});
