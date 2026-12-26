import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adventure,originalPrep} from '../src/adventure-tuning';
import {Ride} from '../src/riding';
import {routes} from '../src/terrain';
import {vehicles} from '../src/vehicles';

const bands:Record<import('../src/vehicles').VehicleId,[number,number]>={
 caloi:[55,65],urban:[70,80],pop:[93,100],cub:[95,105],biz:[100,110],cg150:[125,135],
 r15:[145,155],twister:[140,150],sahara:[145,155],ktm450:[160,180],harley:[170,185],
 xj6:[200,215],africaTwin:[205,225],r1200gs:[200,208],gsx750:[265,275]
};
// Run the same flat stretch repeatedly so a bend or hill cannot affect a run.
const {x,z}=routes.find(route=>route.id==='rodovia-poente')!.points[400];
const measured:Record<string,Record<string,number>>={};
for(const spec of vehicles)test(spec.name+' reaches its asphalt band and cuts ignition under forced overrun',()=>{
 assert.equal(spec.gearRatios.length,spec.gears);
 measured[spec.id]={};
 for(const setup of ['automatic','original','short','long','xlong'] as const){
  const automatic=setup==='automatic',gearing=automatic?'original':setup;
  const context=[spec.id,setup].join(' / ');
  const ride=new Ride(()=>0);
  ride.spec=spec;

  ride.sampleContact=()=> 'asfalto';
  ride.x=x;ride.z=z;ride.contact();
  ride.equipment.prep={...originalPrep(),gearing};
  const ratio=spec.gearRatios[spec.gears-1]*spec.finalDrive*adventure.gearing[gearing];
  const target=spec.redlineRpm*2*Math.PI*spec.wheelRadius/(60*ratio);
  {
   let peak=0;
   for(let i=0;i<60*45;i++){
    ride.x=x;ride.z=z;ride.heading=0;
    ride.step(1/60,1,0,0,[]);
    if(ride.fallen)break;
    peak=Math.max(peak,ride.speed);
   }
   if(automatic)assert.equal(ride.fallen,false,context);else ride.speed=peak;
   if(automatic)assert.ok(ride.gear>=(spec.id==='africaTwin'?5:spec.gears),context+' gear '+ride.gear);
   const [min,max]=bands[spec.id],speed=ride.speed*3.6;
   measured[spec.id][setup]=Math.round(speed*10)/10;
   if(automatic)assert.ok(speed>=min&&speed<=max,context+' reached '+speed+' km/h');
   if(setup==='xlong'){const m=measured[spec.id];console.log(spec.id,'curta',m.short,'original',m.original,'longa',m.long,'extra',m.xlong);assert.ok(m.short<m.original+1,spec.id+' curta nao encurtou '+JSON.stringify(m));assert.ok(m.long>m.short,spec.id+' longa nao alongou '+JSON.stringify(m));assert.ok(m.long>=m.original+1,spec.id+' longa nao ganhou final '+JSON.stringify(m));assert.ok(m.xlong>m.long,spec.id+' extra longa nao ganhou da longa '+JSON.stringify(m))}
  }
  // A long ratio can run out of power before redline. Drive the wheel
  // externally to test ignition cut independently of level-road drag.
  if(ride.fallen){ride.liftHere();ride.engine.ignition='running';ride.engine.rpm=spec.idleRpm}
  ride.gear=spec.gears;
  let cuts=0,reopened=false;
  for(let i=0;i<120;i++){
   ride.x=x;ride.z=z;ride.heading=0;ride.speed=target*1.02;
   ride.step(1/60,1,0,0,[],false,0,false);
   assert.ok(ride.speed>target,context+' clipped momentum');
   if(ride.engine.cutting)cuts++;
   else if(cuts)reopened=true;
  }
  assert.ok(Math.abs(ride.topSpeed-target)<1e-8,context);
  assert.ok((spec.id==='africaTwin'||setup==='xlong'||(spec.id==='r1200gs'&&setup==='long')?cuts>=1:cuts>=6&&reopened),context+' did not pulse the limiter'); 
 }
});
