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
  assert.deepEqual(spec.gearRatios,[2.5,1.55,1.15,1.10]);
  assert.ok(Math.abs(engine.speedAtRedline(spec,4)*3.6-100.28)<.05);
});

test('Super Cub C125 pulls past 95 km/h in fourth and gets there faster when tucked',()=>{
  const spec=getVehicle('cub');
  const road=routes.find(route=>route.id==='rodovia-poente')!;
  const {x,z}=road.points[400];
  function run(tuck:number){
    const ride=new Ride();
    ride.spec=spec;

    ride.sampleGround=()=>0;
    ride.sampleContact=()=> 'asfalto';
    ride.x=x;
    ride.z=z;
    ride.contact();
    let time90=0,timeToCut=0;
    for(let tick=1;tick<=60*50;tick++){
      ride.x=x;
      ride.z=z;
      ride.step(1/60,1,0,0,[],false,tuck,true);
      if(!time90&&ride.speed*3.6>=90)time90=tick/60;
      if(ride.gear===4&&ride.engine.limiting){timeToCut=tick/60;break}
    }
    const speed=ride.speed*3.6;
    assert.equal(ride.fallen,false);
    assert.equal(ride.gear,4);
    assert.ok(time90>10&&time90<25,`0–90 km/h: ${time90}s`);
    assert.ok(speed>=95&&speed<=105,`top speed: ${speed} km/h`);
    return time90;
  }
  const upright=run(0);
    const tucked=run(1);
    assert.ok(tucked<upright,`tucked: ${tucked}s, upright: ${upright}s`);
});
