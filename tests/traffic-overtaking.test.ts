import assert from 'node:assert/strict';
import test from 'node:test';
import {buildTrafficRoute,TrafficSimulation} from '../server/traffic-core.mjs';
import {overtaking} from '../server/traffic-overtaking.mjs';
import {TRUCK_TYPE,trafficShape} from '../server/traffic-vehicles.mjs';
import {RoomTraffic} from '../server/traffic.mjs';

function road({width=9.6,height=()=>0,bend=()=>0,junction=false}={}){
  const lane=[],sections=[];
  for(const dir of [1,-1]){
    const start=lane.length;
    for(let i=0;i<=250;i++){
      const z=dir===1?i*10:(250-i)*10;
      lane.push([bend(z)-dir*width*.245,height(z),z]);
    }
    const end=lane.length-1;
    if(junction&&dir===1)sections.push({road:'a',start,end:79,dir,width},{road:'b',start:80,end,dir,width});
    else sections.push({road:'a',start,end,dir,width});
  }
  return buildTrafficRoute({lane,sections});
}
function scene(options){
  const route=road(options),sim=new TrafficSimulation(route,0);
  sim.last=1000;
  const car=(id,z,speed,preference,type=0,opposing=false)=>{
    const segment=opposing?251+(250-z/10):z/10;
    const [x,y,actualZ]=route.lane[segment];
    const c={id,type,segment,offset:0,x,y,z:actualZ,heading:opposing?Math.PI:0,pitch:0,
      speed,preference,acceleration:1.45,braking:2.7,headway:1.3,seen:1000,state:'CRUISING'};
    sim.cars.push(c);return c;
  };
  const fast=car(1,500,13,.99);
  const tick=(bikes=[],events=[],players=[fast])=>sim.step(players,sim.last+100,undefined,bikes,events);
  return {route,sim,car,fast,tick};
}

test('overtakes a rolling truck with continuous heading, wheel steering and clearance on all four corners',()=>{
  const {sim,fast,car,tick}=scene(),slow=car(3,530,9,.48,TRUCK_TYPE);
  const states=new Set();let steering=false;
  for(let i=0;i<460;i++){
    const x=fast.x,h=fast.heading;
    tick();states.add(fast.state);
    assert.ok(Math.abs(fast.x-x)<.45&&Math.abs(fast.heading-h)<.12);
    if(Math.abs(fast.z-slow.z)<trafficShape(0).l+trafficShape(TRUCK_TYPE).l)
      assert.ok(Math.abs(fast.x-slow.x)>trafficShape(0).w+trafficShape(TRUCK_TYPE).w+.2);
    if(fast.state==='RETURNING_TO_LANE')assert.ok(fast.z-slow.z>11);
    steering ||=Math.abs(sim.packet().steers[0])>.015;
  }
  assert.ok(steering);
  for(const s of ['FOLLOWING','CHANGING_LANE','OVERTAKING','RETURNING_TO_LANE','CRUISING'])assert.ok(states.has(s),s);
  assert.ok(fast.z>slow.z+100&&Math.abs(fast.laneOffset)<1e-8);
  assert.equal(fast.speed,fast.desiredSpeed);
});

test('rejects an approaching opponent, occluded crest, tight curve, junction, narrow road, obstacle and occupied return slot',()=>{
  for(const kind of ['oncoming','crest','curve','junction','narrow','obstacle','queue']){
    const {car,fast,tick}=scene({width:kind==='narrow'?6:9.6,junction:kind==='junction',
      height:z=>kind==='crest'?Math.max(0,15-Math.abs(800-z)*.14):0,
      bend:z=>kind==='curve'?Math.max(0,z-800)*1.2:0});
    car(3,530,9,.48,TRUCK_TYPE);
    if(kind==='queue')car(5,550,9,.48);
    if(kind==='oncoming')car(4,990,18,.98,0,true);
    const events=kind==='obstacle'?[{kind:'rocks',x:0,z:705}]:[];
    let checked=false;
    for(let i=0;i<148;i++){tick([],events);checked ||=fast.state==='CHECKING_OVERTAKE';assert.ok(!fast.pass,kind);}
    assert.ok(checked,kind+' did not assess');
  }
});

test('can pass a slow rider but waits behind a parked motorcycle',()=>{
  for(const speed of [0,6]){
    const {fast,tick}=scene(),bike={trafficPlayerId:'pilot',vehicleId:'pop',x:fast.x,y:0,z:536,heading:0,speed};
    let passed=false;
    for(let i=0;i<500;i++){
      bike.z+=speed*.1;tick([bike]);
      passed ||=fast.state==='OVERTAKING';
      if(Math.abs(fast.z-bike.z)<3.1)assert.ok(Math.abs(fast.x-bike.x)>1.6);
    }
    assert.equal(passed,speed>0);
    if(speed)assert.ok(fast.z>bike.z+50);
    else assert.ok(fast.speed<.1&&bike.z-fast.z>9);
  }
});

test('an unexpected oncoming rider triggers a safe retreat early and a safe finish late',()=>{
  for(const late of [false,true]){
    const {fast,car,tick}=scene(),slow=car(3,530,8,.43,TRUCK_TYPE);
    const incoming={trafficPlayerId:'opposite',vehicleId:'gsx750',x:-fast.x,y:0,z:0,speed:25,heading:Math.PI};
    let injected=false,retreated=false,finished=false;
    for(let i=0;i<380;i++){
      if(!injected&&fast.pass&&(late?fast.z>slow.z+3:fast.laneOffset>.3)){
        injected=true;incoming.z=fast.z+(late?235:180);
      }
      if(injected)incoming.z-=incoming.speed*.1;
      tick(injected?[incoming]:[]);
      retreated ||=fast.state==='ABORTING_OVERTAKE';
      if(injected&&!fast.pass){finished=true;assert.equal(fast.z>slow.z,late);break;}
      if(injected&&Math.abs(fast.z-incoming.z)<3)assert.ok(Math.abs(fast.x-incoming.x)>1.7);
    }
    assert.ok(injected&&finished);
    assert.equal(retreated,!late);
  }
});

test('competing drivers reserve one passing corridor, and trucks wait longer',()=>{
  const start=[];
  for(const type of [0,TRUCK_TYPE]){
    const {sim,fast,car,tick}=scene();fast.type=type;
    car(3,530,8,.43,TRUCK_TYPE);const rear=car(4,470,13,.99);
    for(let i=0;i<450;i++){
      tick();
      assert.ok(!(fast.pass&&rear.pass),'conflicting reservations');
      if(fast.pass&&start.length===(type?1:0))start.push(sim.last);
    }
  }
  assert.equal(start.length,2);
  assert.ok(start[1]-start[0]>overtaking.patience*1000);
});

test('completes a pass on the original route and on Rodovia do Poente using the actual opposing pavement',()=>{
  for(const [road,offset] of [['main',105],['rodovia-poente',5]]){
    const sim=new RoomTraffic(0),{lane,path,sections}=sim.route;
    const section=sections.find(s=>s.dir===1&&s.road===road);
    const start=section.start+offset;
    sim.last=1000;
    sim.cars=[false,true].map(truck=>{
      let i=start;
      while(truck&&path.starts[i]-path.starts[start]<24)i++;
      const [x,y,z]=lane[i],b=lane[i+1];
      return {id:truck?3:2,type:truck?TRUCK_TYPE:0,preference:truck ? .50 : .97,segment:i,offset:0,x,y,z,
        heading:Math.atan2(b[0]-x,b[2]-z),pitch:0,speed:10,acceleration:1.4,braking:2.7,headway:1.3,seen:1000,state:'CRUISING'};
    });
    const [fast,slow]=sim.cars;let crossed=false;
    for(let i=0;i<500;i++){
      sim.step([fast],sim.last+100,undefined,[]);
      if(fast.state!=='OVERTAKING')continue;
      const rev=fast.pass.opposite;
      assert.equal(rev.section.dir,-1);
      assert.equal(rev.section.road,road);
      const a=lane[rev.i],b=lane[rev.i+1],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=Math.max(0,Math.min(1,((fast.x-a[0])*dx+(fast.z-a[2])*dz)/(dx*dx+dz*dz)));
      assert.ok(Math.hypot(fast.x-a[0]-t*dx,fast.z-a[2]-t*dz)<.3);
      assert.ok(Math.abs(fast.y-a[1]-t*(b[1]-a[1]))<.02);
      crossed=true;
    }
    assert.ok(crossed&&!fast.pass&&path.starts[fast.segment]+fast.offset>path.starts[slow.segment]+slow.offset,road);
  }
});
