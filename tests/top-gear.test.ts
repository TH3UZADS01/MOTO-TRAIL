import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adventure,originalPrep} from '../src/adventure-tuning';
import {Ride} from '../src/riding';
import {routes} from '../src/terrain';
import {vehicles} from '../src/vehicles';

// Run the same flat stretch repeatedly so a bend or hill cannot affect a run.
const {x,z}=routes.find(route=>route.id==='rodovia-poente')!.points[400];
for(const spec of vehicles)test(spec.name+' reaches full RPM and cuts ignition in its last gear',()=>{
 assert.equal(spec.gearRatios.length,spec.gears);
 for(const handling of ['arcade','simcade'] as const)for(const realistic of [false,true]){
  for(const setup of ['automatic','original','short','long'] as const){
   const automatic=setup==='automatic',gearing=automatic?'original':setup;
   const context=[spec.id,handling,realistic?'realistic':'arcade',setup].join(' / ');
   const ride=new Ride(()=>0);
   ride.spec=spec;
   ride.setHandlingMode(handling);
   ride.sampleContact=()=> 'asfalto';
   ride.x=x;ride.z=z;ride.contact();
   ride.equipment.prep={...originalPrep(),gearing};
   const ratio=spec.gearRatios[spec.gears-1]*spec.finalDrive*adventure.gearing[gearing];
   const target=spec.redlineRpm*2*Math.PI*spec.wheelRadius/(60*ratio);
   // Automatic starts from rest with the rider tucked. Manual must pull
   // through the last quarter of the rev range with the rider upright.
   if(!automatic){ride.gear=spec.gears;ride.speed=target*.75}
   let peak=0,top=0,cuts=0,reopened=false;
   for(let i=0;i<60*75;i++){
    ride.x=x;ride.z=z;ride.heading=0;
    ride.step(1/60,1,0,0,[],false,automatic?1:0,automatic,realistic);
    if(ride.fallen)break;
    if(ride.gear!==spec.gears)continue;
    peak=Math.max(peak,ride.engine.rpm);
    top=Math.max(top,ride.speed);
    if(ride.engine.cutting)cuts++;
    else if(cuts>0)reopened=true;
    if(cuts>=6&&reopened)break;
   }
   assert.equal(ride.fallen,false,context);
   assert.equal(ride.gear,spec.gears,context);
   assert.ok(Math.abs(ride.topSpeed-target)<1e-8,context+' incorrect speed limit');
   assert.ok(Math.abs(peak-spec.redlineRpm)<1e-6,context+' peaked at '+peak+' rpm');
   assert.ok(top>=target-.025&&top<=target+1e-8,context+' reached '+top*3.6+' km/h');
   assert.ok(cuts>=6&&reopened,context+' did not pulse the limiter');
  }
 }
});
