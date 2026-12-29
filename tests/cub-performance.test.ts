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
  assert.equal(spec.redlineRpm,9000);
  assert.ok(engine.torqueAtRpm(9000,spec)*2*Math.PI*9000/60<peakPower);
});

test('Super Cub C125 reaches 105 km/h upright and 120 km/h tucked in fourth',()=>{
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
    let time90=0;
    for(let tick=1;tick<=60*100;tick++){
      ride.x=x;
      ride.z=z;
      ride.step(1/60,1,0,0,[],false,tuck,true);
      if(!time90&&ride.speed*3.6>=90)time90=tick/60;
      if(ride.gear===4)assert.equal(ride.engine.limiting,false);
    }
    const speed=ride.speed*3.6;
    assert.equal(ride.fallen,false);
    assert.equal(ride.gear,4);
    assert.ok(time90>10&&time90<25,`0–90 km/h: ${time90}s`);
    assert.ok(Math.abs(speed-(tuck?120:105))<1,`top speed: ${speed} km/h`);
    return time90;
  }
  const upright=run(0);
    const tucked=run(1);
    assert.ok(tucked<upright,`tucked: ${tucked}s, upright: ${upright}s`);
});
