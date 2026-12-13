import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Powertrain} from '../src/powertrain';
import {Ride} from '../src/riding';
import {routes} from '../src/terrain';
import {getVehicle} from '../src/vehicles';

test('Super Cub C125 reproduces the Honda power and torque figures',()=>{
  const spec=getVehicle('cub');
  const engine=new Powertrain();
  const peakPower=engine.torqueAtRpm(7500,spec)*2*Math.PI*7500/60;
  assert.ok(Math.abs(peakPower-7200)<1);
  assert.equal(engine.torqueAtRpm(6250,spec),10.4);
  assert.deepEqual(spec.gearRatios,[2.5,1.55,1.15,.923]);
  assert.ok(engine.speedAtRedline(spec,4)>spec.maxSpeed);
});

test('Super Cub C125 pulls past 105 km/h to 8500 RPM in fourth and gets there faster when tucked',()=>{
  const spec=getVehicle('cub');
  const road=routes.find(route=>route.id==='rodovia-poente')!;
  const {x,z}=road.points[400];
  function run(handling:'arcade'|'simcade',realistic:boolean,tuck:number){
    const ride=new Ride();
    ride.spec=spec;
    ride.setHandlingMode(handling);
    ride.sampleGround=()=>0;
    ride.sampleContact=()=> 'asfalto';
    ride.x=x;
    ride.z=z;
    ride.contact();
    let time90=0,timeToCut=0;
    for(let tick=1;tick<=60*50;tick++){
      ride.x=x;
      ride.z=z;
      ride.step(1/60,1,0,0,[],false,tuck,true,realistic);
      if(!time90&&ride.speed*3.6>=90)time90=tick/60;
      if(ride.gear===4&&ride.engine.limiting){timeToCut=tick/60;break}
    }
    const speed=ride.speed*3.6;
    assert.equal(ride.fallen,false);
    assert.equal(ride.gear,4);
    assert.ok(time90>10&&time90<25,`0–90 km/h: ${time90}s`);
    assert.ok(timeToCut>time90&&speed>119&&speed<120,`top speed: ${speed} km/h`);
    assert.ok(Math.abs(ride.engine.rpm-8500)<1e-6);
    return timeToCut;
  }
  for(const handling of ['arcade','simcade'] as const){
    for(const realistic of [false,true]){
      const upright=run(handling,realistic,0);
      const tucked=run(handling,realistic,1);
      assert.ok(tucked<upright,`tucked: ${tucked}s, upright: ${upright}s`);
    }
  }
});
