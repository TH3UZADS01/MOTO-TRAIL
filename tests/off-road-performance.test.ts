import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {rainGrip,WheelContact,surfaces,type ContactSurface} from '../src/traction';
import {getVehicle,type VehicleId} from '../src/vehicles';

const dt=1/60;
function flatRide(id:VehicleId,surface:ContactSurface){
 const ride=new Ride(()=>0);
 ride.spec=getVehicle(id);
 ride.heading=0;
 ride.sampleContact=()=>surface;
 ride.contact();
 return ride;
}

// Repeat a level patch so route curvature, water and boundaries do not influence the measurement.
function accelerate(ride:Ride,seconds:number){
 const {x,z}=ride;
 for(let step=0;step<seconds*60;step++){
  ride.x=x;ride.z=z;ride.heading=0;
  ride.step(dt,1,0,0,[]);
 }
 assert.equal(ride.fallen,false,ride.spec.id);
 return ride.speed*3.6;
}

test('dry dirt rewards off-road bikes and keeps road bikes below their paved pace',()=>{
 const ranges:[VehicleId,number,number][]=[
  ['sahara',95,155],['africaTwin',105,175],['ktm450',115,180],
  ['pop',63,92],['biz',65,95],['cg150',73,105],['cub',66,98],['urban',58,88],
  ['r1200gs',90,185],['gsx750',55,105],['r15',55,90],['harley',50,92],['xj6',58,110],
 ];
 for(const [bike,min,max] of ranges){
  const speed=accelerate(flatRide(bike,'terra'),40);
  assert.ok(speed>=min&&speed<=max,`${bike} sustained ${speed.toFixed(1)} km/h`);
 }
 assert.ok(accelerate(flatRide('gsx750','asfalto'),40)>=265);
});

test('surface grip uses the relaxed target coefficients and wet grip multipliers',()=>{
 const relative=(surface:ContactSurface,key:'long'|'lat'|'brake')=>surfaces[surface][key]/surfaces.asfalto[key];
 for(const [surface,target] of [['terra',.92],['cascalho',.78],['areia',.68],['lama',.58],['grama',.82]] as const){
  assert.ok(Math.abs(relative(surface,'long')-target)<1e-8,`${surface} longitudinal`);
  assert.ok(Math.abs(relative(surface,'lat')-target)<1e-8,`${surface} lateral`);
 }
 for(const [surface,target] of [['terra',.92],['cascalho',.78]] as const)
  assert.ok(Math.abs(relative(surface,'brake')-target)<1e-8,`${surface} braking`);
 for(const surface of ['areia','lama'] as const)
  assert.ok(Math.abs(relative(surface,'brake')-.70)<1e-8,`${surface} braking`);
 assert.equal(surfaces.terra.roll,.04);
 assert.equal(surfaces.cascalho.roll,.08);
 assert.equal(surfaces.areia.roll,.30);
 assert.equal(surfaces.lama.roll,.18);
 assert.equal(surfaces.grama.roll,.08);
 assert.equal(rainGrip('asfalto',1),.75);
 assert.ok(Math.abs(.82*rainGrip('grama',1)-.568)<.01);
});

test('Pop sustains 55 km/h on flat dirt and CG/GSX stay upright through a 40 km/h bend',()=>{
 const pop=flatRide('pop','terra');
 pop.speed=55/3.6;
 for(let i=0;i<10*60;i++){
  pop.x=-310;pop.z=0;pop.heading=0;
  pop.step(dt,1,0,0,[]);
 }
 assert.ok(pop.speed*3.6>=55,`Pop settled at ${(pop.speed*3.6).toFixed(1)} km/h`);
 assert.equal(pop.fallen,false);

 for(const id of ['cg150','gsx750'] as const){
  const ride=flatRide(id,'terra');
  ride.x=-310;ride.z=0;ride.speed=40/3.6;ride.gear=2;
  for(let i=0;i<180&&!ride.fallen;i++)ride.step(dt,0,0,.4,[]);
  assert.equal(ride.fallen,false,`${id} washed out at 40 km/h`);
 }
});

test('the GSX carries momentum across the surface boundary and recovers on pavement',()=>{
 const ride=flatRide('gsx750','asfalto');
 ride.speed=150/3.6;
 ride.gear=3;
 ride.sampleContact=(_x,z)=>z>=ride.z?'terra':'asfalto';
 ride.step(dt,1,0,0,[]);
 assert.equal(ride.frontContact.surface,'terra');
 assert.equal(ride.rearContact.surface,'asfalto');
 assert.ok(ride.speed*3.6>149);

 ride.sampleContact=()=> 'terra';
 const firstSecond=accelerate(ride,1);
 assert.ok(firstSecond>125&&firstSecond<150,`entry speed after 1 s: ${firstSecond}`);
 const settled=accelerate(ride,15);
 assert.ok(settled<100&&settled>55,`settled dirt speed: ${settled}`);

 ride.sampleContact=()=> 'asfalto';
 assert.ok(accelerate(ride,4)>settled+30);
});

test('water, gravel and cargo increase resistance while trail tyres help on loose ground',()=>{
 const dry=accelerate(flatRide('sahara','terra'),35);
 const gravel=accelerate(flatRide('sahara','cascalho'),35);
 const wet=flatRide('sahara','terra');wet.wetness=.8;
 const wetSpeed=accelerate(wet,35);
 const mud=accelerate(flatRide('sahara','lama'),35);
 assert.ok(dry>gravel&&gravel>wetSpeed&&wetSpeed>mud);

 const loaded=flatRide('sahara','terra');loaded.cargoLoad=28;
 const trail=flatRide('sahara','terra');trail.equipment.tyre='trilha';
 assert.ok(accelerate(loaded,35)<dry-1);
 assert.ok(accelerate(trail,35)>dry+1);
});

test('Sahara ABS stops from 60 progressively farther on dirt, sand and mud',()=>{
 function stop(surface:ContactSurface,wet=0){
  const r=flatRide('sahara',surface);
  r.wetness=wet;r.speed=60/3.6;r.engine.stop();
  for(let i=0;i<600&&r.speed>0;i++){
   r.step(dt,0,1,0,[]);
   assert.equal(r.frontBrakeSlip,0);
  }
  assert.equal(r.fallen,false);
  assert.equal(r.speed,0);
  return r.distance;
 }
 const paved=stop('asfalto'),dirt=stop('terra');
 const sand=stop('areia'),mud=stop('lama');
 assert.ok(stop('asfalto',1)>paved*1.15);
 assert.ok(dirt>paved&&dirt<=paved*1.4,`dirt stopping distance ${dirt.toFixed(1)} m vs asphalt ${paved.toFixed(1)} m`);
 assert.ok(sand>dirt&&sand<=paved*1.7,`sand stopping distance ${sand.toFixed(1)} m vs asphalt ${paved.toFixed(1)} m`);
 assert.ok(mud>dirt&&mud<=paved*1.7,`mud stopping distance ${mud.toFixed(1)} m vs asphalt ${paved.toFixed(1)} m`);
});

test('sand bogs the Pop and sustained front lock gives time to release',()=>{
 const pop=flatRide('pop','areia');
 assert.ok(accelerate(pop,40)<accelerate(flatRide('pop','terra'),40)-5); 
 for(const release of [true,false]){
  const r=flatRide('gsx750','areia');r.speed=60/3.6;r.engine.stop();
  for(let i=0;i<24;i++)r.step(dt,0,1,0,[]);
  assert.ok(r.frontBrakeSlip>.75&&!r.fallen);
  for(let i=0;i<60&&!r.fallen;i++)r.step(dt,0,release?0:1,0,[]);
  assert.equal(r.fallen,false); 
 }
});

test('same loose bend washes out GSX progressively while Sahara and KTM hold their line',()=>{
 function bend(id:VehicleId){
  const r=flatRide(id,'cascalho');r.x=-310;r.z=0;r.speed=65/3.6;r.gear=2;
  let slip=0,spin=0;
  for(let i=0;i<90&&!r.fallen;i++){
   r.step(dt,.8,0,.85,[]);
   slip=Math.max(slip,Math.abs(r.frontContact.lateralSlip));
   spin=Math.max(spin,r.rearContact.slipRatio);
   if(i<30)assert.equal(r.fallen,false);
  }
  return {slip,spin,fallen:r.fallen};
 }
 const sport=bend('gsx750');
 assert.ok(sport.spin>.3,JSON.stringify(sport));
 for(const id of ['sahara','ktm450'] as const){
  const trail=bend(id);
  assert.ok(!trail.fallen&&trail.slip<sport.slip&&trail.spin<sport.spin);
 }
 assert.ok(accelerate(flatRide('ktm450','cascalho'),40)>accelerate(flatRide('gsx750','cascalho'),40));
});

test('load and headwind cost proportionally more speed on the Pop',()=>{
 const loss=(id:VehicleId,cargo:number,wind:number)=>{
  const ride=flatRide(id,'asfalto');
  ride.cargoLoad=cargo;ride.windZ=-wind;
  return 1-accelerate(ride,50)/accelerate(flatRide(id,'asfalto'),50);
 };
 for(const [kg,wind] of [[28,0],[0,5]]){
  const small=loss('pop',kg,wind),sport=loss('gsx750',kg,wind);
  assert.ok(small>.05&&small>sport&&sport>0,JSON.stringify({kg,wind,small,sport}));
 }
});

test('tread and wear change grip differently on loose and wet surfaces',()=>{
 const grip=(surface:ContactSurface,tyre:'pista'|'trilha',wetness:number,health=1)=>{
  const wheel=new WheelContact();wheel.wetness=wetness;
  wheel.update(1,surface,tyre,health,1000,0,0,16);
  return wheel.lateralGrip;
 };
 assert.ok(grip('areia','trilha',0)>grip('areia','pista',0));
 assert.ok(grip('asfalto','trilha',1)<grip('asfalto','pista',1));
 const retained=(soil:ContactSurface,wet:number)=>grip(soil,'pista',wet,.6)/grip(soil,'pista',wet);
 assert.ok(retained('asfalto',1)<retained('asfalto',0));
 assert.ok(retained('cascalho',0)<retained('asfalto',0));
});
