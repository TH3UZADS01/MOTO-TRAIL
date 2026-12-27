import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Powertrain} from '../src/powertrain';
import {Ride} from '../src/riding';
import {getVehicle} from '../src/vehicles';

const spec=getVehicle('cg150');

test('neutral releases the lever immediately, including during shift cooldown',()=>{
  for(const running of [true,false]){
    const e=new Powertrain();
    if(!running)e.stop();
    const tick=()=>e.update(1/60,0,spec,spec.maxSpeed,0,0,false,false);
    tick();
    assert.equal(e.assistedLever,1);
    assert.ok(e.requestShift(-1,0,spec,spec.maxSpeed));
    assert.equal(e.assistedLever,0);
    for(let i=0;i<30;i++){
      tick();
      assert.equal(e.assistedLever,0);
      assert.equal(e.wheelForce(spec,0),0);
    }
    assert.ok(e.requestShift(1,0,spec,spec.maxSpeed));
    assert.equal(e.assistedLever,1);
  }
});

test('a refused shift leaves drive intact and a manual pull outlasts the shift',()=>{
  const e=new Powertrain();
  const speed=e.speedAtRpm(7000,spec);
  const tick=(lever:number)=>e.update(1/60,speed,spec,spec.maxSpeed,1,0,false,false,lever);
  tick(0);
  assert.equal(e.requestShift(-1,speed,spec,spec.maxSpeed),false);
  assert.equal(e.assistedLever,0);
  assert.equal(e.clutch,1);
  assert.ok(e.requestShift(1,speed,spec,spec.maxSpeed));
  assert.equal(e.clutch,0);
  for(let i=0;i<30;i++){
    tick(1);
    assert.equal(e.clutch,0);
  }
  assert.equal(e.assistedLever,0);
  tick(0);
  assert.equal(e.clutch,1);
});

for(const hz of [30,60,120]){
  test(`clutch squeezes progressively on approach to a stop at ${hz} Hz`,()=>{
    const e=new Powertrain();
    let last=0;
    for(let i=0;i<=hz;i++){
      const speed=4*(1-i/hz);
      e.update(1/hz,speed,spec,spec.maxSpeed,0,.5,false,false);
      assert.ok(e.assistedLever>=last && e.assistedLever-last<.06);
      if(i===hz/2)assert.equal(e.assistedLever,.5);
      last=e.assistedLever;
    }
    assert.equal(last,1);
    for(let i=0;i<hz/2;i++)e.update(1/hz,1,spec,spec.maxSpeed,1,0,false,false);
    const bite=e.assistedLever;
    e.update(1/hz,1,spec,spec.maxSpeed,0,0,false,false);
    assert.ok(e.assistedLever>bite && e.assistedLever-bite<.15);
  });

  test(`clutch holds at rest and releases progressively with road speed at ${hz} Hz`,()=>{
    const ride=new Ride(()=>0);
    ride.spec=spec;
    ride.sampleContact=()=> 'asfalto';
    const step=(gas:number,brake=0)=>ride.step(1/hz,gas,brake,0,[],false,-1,false);
    step(0);
    assert.equal(ride.engine.assistedLever,1);
    assert.equal(ride.engine.clutch,0);
    let previous=1;
    for(let i=0;i<hz*3&&previous>0;i++){
      step(1);
      const pull=ride.engine.assistedLever;
      assert.ok(pull<=previous && previous-pull<.2);
      assert.equal(ride.engine.releaseImpulse,0);
      assert.equal(ride.wheelie,0);
      previous=pull;
    }
    assert.equal(previous,0);
    assert.ok(ride.speed>=3);
    for(let i=0;i<hz*2;i++)step(0,1);
    assert.equal(ride.speed,0);
    assert.equal(ride.engine.assistedLever,1);
    assert.equal(ride.engine.clutch,0);
  });

  for(const automatic of [true,false])for(const direction of [1,-1] as const){
    test(`shift ${direction} opens clutch and restores drive at ${hz} Hz, automatic=${automatic}`,()=>{
      const e=new Powertrain();
      e.gear=direction===1?1:2;
      const speed=e.speedAtRpm(direction===1?spec.redlineRpm-80:spec.idleRpm+700,spec);
      const tick=(auto=false,lever=0)=>e.update(1/hz,speed,spec,spec.maxSpeed,1,0,false,auto,lever);
      tick();
      assert.equal(e.assistedLever,0);
      if(!automatic)assert.ok(e.requestShift(direction,speed,spec,spec.maxSpeed));
      tick(automatic);
      assert.equal(e.gear,direction===1?2:1);
      assert.equal(e.assistedLever,1);
      assert.equal(e.wheelForce(spec,speed),0);
      let partial=false;
      for(let i=0;i<hz/3;i++){
        tick();
        if(e.assistedLever>0&&e.assistedLever<1)partial=true;
      }
      assert.ok(partial);
      assert.equal(e.assistedLever,0);
      assert.ok(e.wheelForce(spec,speed)>0);
      tick(false,1);
      assert.equal(e.clutch,0);
    });
  }
}
