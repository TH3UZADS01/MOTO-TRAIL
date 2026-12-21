import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ride} from '../src/riding';
import {WheelContact,type ContactSurface} from '../src/traction';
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
  ['sahara',95,115],['africaTwin',105,120],['ktm450',115,140],
  ['pop',63,77],['biz',65,78],['cg150',73,85],['cub',66,80],['urban',58,72],
  ['r1200gs',90,115],['gsx750',55,73],['r15',55,65],['harley',50,65],['xj6',58,72],
 ];
 for(const [bike,min,max] of ranges){
  const speed=accelerate(flatRide(bike,'terra'),40);
  assert.ok(speed>=min&&speed<=max,`${bike} sustained ${speed.toFixed(1)} km/h`);
 }
 assert.ok(accelerate(flatRide('gsx750','asfalto'),40)>=265);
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
 assert.ok(settled<75&&settled>55,`settled dirt speed: ${settled}`);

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
 assert.ok(stop('asfalto',1)>paved*1.35);
 assert.ok(dirt>paved&&stop('areia')>dirt&&stop('lama')>dirt);
});

test('sand bogs the Pop and sustained front lock gives time to release',()=>{
 const pop=flatRide('pop','areia');
 assert.ok(accelerate(pop,40)<accelerate(flatRide('pop','terra'),40)-10);
 for(const release of [true,false]){
  const r=flatRide('gsx750','areia');r.speed=60/3.6;r.engine.stop();
  for(let i=0;i<24;i++)r.step(dt,0,1,0,[]);
  assert.ok(r.frontBrakeSlip>.75&&!r.fallen);
  for(let i=0;i<60&&!r.fallen;i++)r.step(dt,0,release?0:1,0,[]);
  assert.equal(r.fallen,!release);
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
 assert.ok(sport.fallen&&sport.spin>.5);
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
