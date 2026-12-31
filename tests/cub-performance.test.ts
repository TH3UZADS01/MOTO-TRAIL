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
  assert.equal(engine.torqueAtRpm(5000,spec),10.4);
  assert.equal(spec.redlineRpm,9200);
  assert.ok(engine.torqueAtRpm(9200,spec)*2*Math.PI*9200/60<peakPower);
  assert.deepEqual(spec.gearRatios,[2.500,1.550,1.150,0.923]);
  for(const [rpm,speeds] of [[5000,[25,41,55,69]],[7500,[38,61,83,103]]] as const){
    speeds.forEach((speed,index)=>assert.ok(
      Math.abs(engine.speedAtRpm(rpm,spec,index+1)*3.6-speed)<1
    ));
  }
});

test('Super Cub C125 goes faster tucked than upright without cutting in fourth',()=>{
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
    return {speed,time90};
  }
  const upright=run(0);
    const tucked=run(1);
  assert.ok(tucked.speed>upright.speed&&tucked.time90<upright.time90);
});
