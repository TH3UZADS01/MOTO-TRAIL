import assert from 'node:assert/strict';
import test from 'node:test';
import {buildTrafficRoute,TrafficSimulation} from '../server/traffic-core.mjs';
import {overtaking,passAcceleration} from '../server/traffic-overtaking.mjs';
import {TRUCK_TYPE,trafficShape} from '../server/traffic-vehicles.mjs';
import {RoomTraffic} from '../server/traffic.mjs';
import {trafficDensities} from '../src/traffic-density.mjs';

function road({width=9.6,height=()=>0,bend=()=>0,junction=false,towns=[]}={}){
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
  return buildTrafficRoute({lane,sections,towns});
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
  const fast=car(1,500,25,.2);
  const tick=(bikes=[],events=[],players=[fast])=>sim.step(players,sim.last+100,undefined,bikes,events);
  return {route,sim,car,fast,tick};
}

test('overtakes a rolling truck with continuous heading, wheel steering and clearance on all four corners',()=>{
  const {sim,fast,car,tick}=scene(),slow=car(3,530,65/3.6,.25,TRUCK_TYPE);
  const states=new Set();let steering=false;
  for(let i=0;i<460;i++){
    const x=fast.x,h=fast.heading;
    tick();states.add(fast.state);
    assert.ok(Math.abs(fast.x-x)<.55&&Math.abs(fast.heading-h)<.12);
    if(Math.abs(fast.z-slow.z)<trafficShape(0).l+trafficShape(TRUCK_TYPE).l)
      assert.ok(Math.abs(fast.x-slow.x)>trafficShape(0).w+trafficShape(TRUCK_TYPE).w+.2);
    if(fast.state==='RETURNING')assert.ok(fast.z-slow.z>11);
    steering ||=Math.abs(sim.packet().steers[0])>.015;
  }
  assert.ok(steering);
  for(const s of ['FOLLOWING','OVERTAKING','RETURNING','RECOVERING_SPEED','CRUISING'])assert.ok(states.has(s),s);
  assert.ok(fast.z>slow.z+100&&Math.abs(fast.laneOffset)<1e-8);
  assert.equal(fast.speed,fast.desiredSpeed);
});

test('rejects an approaching opponent, occluded crest, tight curve, junction, narrow road, obstacle and occupied return slot',()=>{
  for(const kind of ['oncoming','crest','curve','junction','narrow','obstacle','queue']){
    const {car,fast,tick}=scene({width:kind==='narrow'?6:9.6,junction:kind==='junction',
      height:z=>kind==='crest'?Math.max(0,15-Math.abs(800-z)*.14):0,
      bend:z=>kind==='curve'?Math.max(0,z-800)*1.2:0});
    car(3,530,65/3.6,.25,TRUCK_TYPE);
    if(kind==='queue')car(5,550,65/3.6,.25,TRUCK_TYPE);
    if(kind==='oncoming')for(let i=0;i<4;i++)car(10+i,800+i*100,24,.2,0,true);
    const events=kind==='obstacle'?[{kind:'rocks',x:0,z:705}]:[];
    let checked=false;
    for(let i=0;i<100;i++){tick([],events);checked ||=fast.state==='WAITING_TO_OVERTAKE';assert.ok(!fast.pass,kind);}
    assert.ok(checked,kind+' did not assess');
  }
});

test('passes both slow and stationary riders once the opposing lane is clear',()=>{
  for(const speed of [0,6]){
    const {fast,tick}=scene(),bike={trafficPlayerId:'pilot',vehicleId:'pop',x:fast.x,y:0,z:570,heading:0,speed};
    let passed=false;
    for(let i=0;i<500;i++){
      bike.z+=speed*.1;tick([bike]);
      passed ||=fast.state==='OVERTAKING';
      if(Math.abs(fast.z-bike.z)<3.1)assert.ok(Math.abs(fast.x-bike.x)>1.6);
    }
    assert.ok(passed,`rider speed ${speed}`);
    assert.ok(fast.z>bike.z+50);
  }
});

test('a 90 km/h car accelerates around an 80 km/h car and resumes its cruise',()=>{
  const {fast,car,tick}=scene();
  const slow=car(7,550,80/3.6,0);
  let peak=0,returned=false;
  for(let i=0;i<600;i++){
    const before=fast.speed;
    tick();
    peak=Math.max(peak,fast.speed);
    const acceleration=fast.state==='OVERTAKING'?passAcceleration(fast):fast.acceleration;
    assert.ok(fast.speed-before<=acceleration*.1+1e-8);
    if(fast.state==='RETURNING')returned=true;
    if(returned&&fast.state==='CRUISING')break;
  }
  assert.ok(returned&&fast.z>slow.z);
  assert.ok(peak*3.6>93&&peak*3.6<=130);
  assert.ok(Math.abs(fast.speed*3.6-90)<.01);
});

test('a car follows at a shorter gap while waiting and can then pass',()=>{
  const {sim,fast,car,tick}=scene();
  const lead=car(7,550,80/3.6,0);
  fast.nextPassAt=sim.last+12000;
  for(let i=0;i<119;i++){
    tick();
    assert.ok(!fast.pass);
    assert.ok(lead.z-fast.z>=sim.minGap);
  }
  const gap=lead.z-fast.z;
  assert.ok(gap>=18&&gap<=24,`following at 80 km/h with ${gap.toFixed(1)} m between centres`);
  let completed=false;
  for(let i=0;i<240;i++){
    tick();
    if(!fast.pass&&fast.state==='RECOVERING_SPEED'){
      completed=true;
      assert.ok(fast.z-lead.z>trafficShape(0).l*2);
      break;
    }
  }
  assert.ok(completed);
});

// Use surveyed coordinates so new junctions can reorder the traffic itinerary.
function sampleAt(lane:number[][],x:number,z:number){
  const index=lane.findIndex(p=>p[0]===x&&p[2]===z);
  assert.ok(index>=0);
  return index;
}
test('a faster car initially brakes behind a moving car, then overtakes it on the mapped roads',()=>{
  const sim=new RoomTraffic(0),{lane,path,sections,sectionIndex}=sim.route;
  for(const [road,start] of [['main',210],['rodovia-poente',sampleAt(lane,-3954.45,1534.86)]] as const){
    assert.equal(sections[sectionIndex[start]].road,road);
    let leadSegment=start+1;
    while(path.starts[leadSegment+1]-path.starts[start]<=36)leadSegment++;
    function actor(segment:number,id:number,kmh:number,preference:number){
      const [x,y,z]=lane[segment],next=lane[segment+1];
      return {id,segment,offset:0,x,y,z,heading:Math.atan2(next[0]-x,next[2]-z),
        speed:kmh/3.6,preference,type:0,pitch:0,acceleration:1.22,braking:2.45,headway:1.4,
        seen:1000,state:'CRUISING'};
    }
    const fast=actor(start,2,90,.2),lead=actor(leadSegment,7,80,0);
    sim.cars=[fast,lead];
    sim.last=1000;
    let slowed=false,completed=false,peak=0;
    for(let i=0;i<420;i++){
      sim.step([fast],sim.last+100,undefined,[]);
      const gap=(path.starts[lead.segment]+lead.offset)-(path.starts[fast.segment]+fast.offset);
      if(Math.abs(gap)<4)assert.ok(Math.hypot(fast.x-lead.x,fast.z-lead.z)>1.75,road);
      if(!fast.pass&&fast.speed<89/3.6)slowed=true;
      if(fast.pass)peak=Math.max(peak,fast.speed);
      if(fast.state==='RECOVERING_SPEED'&&gap< -4){
        completed=true;
        break;
      }
    }
    assert.ok(slowed&&completed,`${road}: slowed=${slowed}, completed=${completed}`);
    if(road==='rodovia-poente')assert.ok(peak>95/3.6,road);
  }
});

test('a car leaves five metres before pulling out and accelerating past a truck at 65 km/h',()=>{
  const sim=new RoomTraffic(0),{lane,path,sectionIndex,sections}=sim.route;
  const start=sampleAt(lane,-3954.45,1534.86);
  assert.equal(sections[sectionIndex[start]].road,'rodovia-poente');
  let truckSegment=start+1;
  while(path.starts[truckSegment+1]-path.starts[start]<=36)truckSegment++;
  function driver(segment:number,id:number,type:number,kmh:number,preference:number){
    const [x,y,z]=lane[segment],next=lane[segment+1];
    return {id,segment,offset:0,x,y,z,heading:Math.atan2(next[0]-x,next[2]-z),speed:kmh/3.6,
      preference,type,pitch:0,acceleration:1.22,braking:2.45,headway:1.4,seen:1000,state:'CRUISING'};
  }
  const car=driver(start,2,0,90,.2),truck=driver(truckSegment,7,TRUCK_TYPE,65,.25);
  sim.cars=[car,truck];
  sim.last=1000;
  const bumpers=trafficShape(car.type).l+trafficShape(truck.type).l;
  let approaching=false,launched=false,returned=false,strongAcceleration=false;
  for(let i=0;i<200;i++){
    const previousSpeed=car.speed;
    const gap=path.starts[truck.segment]+truck.offset-path.starts[car.segment]-car.offset;
    sim.step([car],sim.last+100,undefined,[]);
    if(car.state==='APPROACHING_PASS'){
      approaching=true;
      assert.ok(gap>=bumpers+4.95);
    }
    if(car.pass&&!launched){
      launched=true;
      assert.ok(gap-bumpers>=4.95&&gap-bumpers<=5.5);
      assert.ok(Math.abs(truck.speed*3.6-65)<.1);
    }
    if(car.state==='OVERTAKING'&&car.speed-previousSpeed>car.acceleration*.15)strongAcceleration=true;
    if(car.state==='RECOVERING_SPEED'&&gap< -bumpers){returned=true;break;}
  }
  assert.ok(approaching&&launched&&returned&&strongAcceleration);
});

test('traffic brakes for a stationary truck, queues while blocked and passes after clearance',()=>{
  const {sim,fast,car,tick}=scene();
  const stopped=car(3,640,0,.25,TRUCK_TYPE);
  stopped.acceleration=0;
  const rear=car(2,450,22,.1);
  const obstruction={kind:'rocks',x:0,y:0,z:655};
  for(let i=0;i<250;i++){
    tick([],[obstruction]);
    assert.ok(stopped.z-fast.z>=sim.minGap+trafficShape(TRUCK_TYPE).l-2-1e-6);
    assert.ok(fast.z-rear.z>=sim.minGap-1e-6);
    assert.ok(!fast.pass&&!rear.pass);
  }
  assert.ok(fast.speed<.1&&rear.speed<.1);
  assert.ok(stopped.z-fast.z>=10&&fast.z-rear.z>=8,
    `stopped gaps: ${stopped.z-fast.z} m and ${fast.z-rear.z} m`);
  for(let i=0;i<300&&(fast.pass||fast.z<=stopped.z+12);i++){
    tick();
    if(Math.abs(fast.z-stopped.z)<5.7)
      assert.ok(Math.abs(fast.x-stopped.x)>trafficShape(0).w+trafficShape(TRUCK_TYPE).w);
  }
  assert.ok(!fast.pass&&fast.z>stopped.z+12);
});

test('cars and trucks slow before a village, respect its limit and recover their own cruise',()=>{
  for(const [type,highway,town] of [[0,130,60],[TRUCK_TYPE,80,50]]){
    const {fast,tick}=scene({towns:[{x:0,z:1200}]});
    Object.assign(fast,{type,preference:1,speed:highway/3.6,acceleration:type===TRUCK_TYPE ? .95 : 1.45});
    let entered=false,brakedBeforeTown=false,recovered=false;
    for(let i=0;i<700;i++){
      const before=fast.speed;
      tick();
      assert.ok(fast.speed*3.6<=highway+1e-6);
      assert.ok(fast.speed-before<=fast.acceleration*.1+1e-8);
      assert.ok(before-fast.speed<=fast.braking*.1+1e-8);
      if(fast.z<970&&fast.speed<highway/3.6-.3)brakedBeforeTown=true;
      if(fast.z>=970&&fast.z<=1429){
        entered=true;
        assert.ok(fast.speed*3.6<=town+.2);
      }
      if(fast.z>1430&&Math.abs(fast.speed*3.6-highway)<.01){recovered=true;break;}
    }
    assert.ok(entered&&brakedBeforeTown&&recovered);
  }
});

test('a driver at the limit follows when there is too little speed in reserve',()=>{
  const {fast,car,tick}=scene();
  fast.preference=1;fast.speed=130/3.6;
  const lead=car(7,550,127/3.6,.94);
  for(let i=0;i<250;i++){
    tick();
    assert.ok(!fast.pass&&fast.speed*3.6<=130+1e-6&&lead.z-fast.z>=8);
  }
});

test('an unexpected oncoming rider triggers a safe retreat early and a safe finish late',()=>{
  for(const late of [false,true]){
    const {fast,car,tick}=scene(),slow=car(3,530,65/3.6,.25,TRUCK_TYPE);
    const incoming={trafficPlayerId:'opposite',vehicleId:'gsx750',x:-fast.x,y:0,z:0,speed:25,heading:Math.PI};
    let injected=false,retreated=false,finished=false;
    for(let i=0;i<380;i++){
      if(!injected&&fast.pass&&(late?fast.z>slow.z+3:fast.laneOffset>.3)){
        injected=true;incoming.z=fast.z+(late?290:410);
      }
      if(injected)incoming.z-=incoming.speed*.1;
      tick(injected?[incoming]:[]);
      retreated ||=fast.state==='ABORTING_OVERTAKE';
      if(injected&&!fast.pass){finished=true;assert.equal(fast.z>slow.z,late);break;}
      if(injected&&Math.abs(fast.z-incoming.z)<3)assert.ok(Math.abs(fast.x-incoming.x)>1.7,`late=${late}`);
    }
    assert.ok(injected&&finished);
    assert.equal(retreated,!late);
  }
});

test('competing drivers reserve one passing corridor, and trucks wait longer',()=>{
  const start=[];
  for(const type of [0,TRUCK_TYPE]){
    const {sim,fast,car,tick}=scene();fast.type=type;fast.preference=1;
    car(3,530,60/3.6,0,TRUCK_TYPE);const rear=car(4,470,25,.35);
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
  for(const [road,offset] of [['main',8],['rodovia-poente',11]]){
    const sim=new RoomTraffic(0),{lane,path,sections}=sim.route;
    const section=sections.find(s=>s.dir===1&&s.road===road);
    const start=section.start+offset;
    sim.last=1000;
    let stop=start;
    while(path.starts[stop]-path.starts[start]<25)stop++;
    const pose=i=>{
      const [x,y,z]=lane[i],b=lane[i+1];
      return {x,y,z,heading:Math.atan2(b[0]-x,b[2]-z)};
    };
    const fast={...pose(start),id:2,type:0,preference:.2,segment:start,offset:0,pitch:0,
      speed:6,acceleration:1.4,braking:2.7,headway:1.3,seen:1000,state:'CRUISING'};
    const bike={...pose(stop),vehicleId:'pop',speed:0};
    sim.cars=[fast];
    let crossed=false;
    for(let i=0;i<240;i++){
      sim.step([fast],sim.last+100,undefined,[bike]);
      if(fast.state!=='OVERTAKING'||fast.pass.motion)continue;
      const rev=fast.pass.opposite;
      assert.equal(rev.section.dir,-1);
      assert.equal(rev.section.road,road);
      const a=lane[rev.i],b=lane[rev.i+1],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=Math.max(0,Math.min(1,((fast.x-a[0])*dx+(fast.z-a[2])*dz)/(dx*dx+dz*dz)));
      assert.ok(Math.hypot(fast.x-a[0]-t*dx,fast.z-a[2]-t*dz)<.3);
      assert.ok(Math.abs(fast.y-a[1]-t*(b[1]-a[1]))<.02);
      crossed=true;
    }
    assert.ok(crossed&&!fast.pass&&path.starts[fast.segment]+fast.offset>path.starts[stop],road);
  }
});

test('a real queue near Posto do Ipê and on Rodovia do Poente clears the stopped rider and picks up speed',()=>{
  const sim=new RoomTraffic(0),{lane,path,sections}=sim.route;
  const scenarios=[
    {road:'main',start:sampleAt(lane,-680.15,-2313.47),approach:75,speed:22},
    {road:'rodovia-poente',start:sampleAt(lane,-2452.45,1075.44),approach:110,speed:25},
  ];
  function segmentAt(station:number){
    let first=0,last=lane.length;
    while(first+1<last){
      const mid=(first+last)>>1;
      if(path.starts[mid]<=station)first=mid;
      else last=mid;
    }
    return first;
  }
  function pose(segment:number){
    const [x,y,z]=lane[segment],next=lane[segment+1];
    return {x,y,z,heading:Math.atan2(next[0]-x,next[2]-z)};
  }
  for(const {road,start,approach,speed} of scenarios){
    assert.equal(sections[sim.route.sectionIndex[start]].road,road);
    const station=path.starts[start];
    const bikeSegment=segmentAt(station+approach);
    const bike={...pose(bikeSegment),vehicleId:'pop',speed:0};
    const drivers=[1,2,4].map((id,index)=>{
      const segment=segmentAt(station-index*24);
      return {...pose(segment),id,segment,offset:0,type:0,speed,preference:.5,
        pitch:0,acceleration:1.22,braking:2.45,headway:1.4,seen:1000,state:'CRUISING'};
    });
    sim.cars=drivers;
    sim.last=1000;
    const passed=new Set();
    let peakAfterPass=0;
    for(let i=0;i<650;i++){
      sim.step([bike],sim.last+100,undefined,[bike]);
      assert.ok(drivers.filter(driver=>driver.pass).length<=1,road);
      for(const driver of drivers){
        const gap=path.starts[driver.segment]+driver.offset-path.starts[bikeSegment];
        if(Math.abs(gap)<3.1)assert.ok(Math.hypot(driver.x-bike.x,driver.z-bike.z)>1.65,road);
        if(driver.state==='RECOVERING_SPEED'&&gap>0)passed.add(driver.id);
      }
      if(passed.has(1))peakAfterPass=Math.max(peakAfterPass,drivers[0].speed*3.6);
    }
    assert.deepEqual([...passed],[1,2,4],road);
    assert.ok(peakAfterPass>=80,road);
  }
});

test('naturally spawned cars overtake another NPC while the player rides through the map',()=>{
  const {regionLimit}=trafficDensities.medium;
  const scenarios=[
    {solo:true,road:'main',speed:22,inFront:true},
    {solo:false,road:'main',speed:18,inFront:false},
    {solo:false,road:'rodovia-poente',speed:22,inFront:true},
  ];
  for(const {solo,road,speed,inFront} of scenarios){
    const sim=new RoomTraffic((solo?2:4)*regionLimit,{regionLimit});
    const {lane,lengths,path,sections}=sim.route;
    const section=sections.find(s=>s.road===road&&s.dir===1)!;
    // The first main-road approach now brakes for a camera. Test the
    // visible solo overtake on the open stretch beyond that camera.
    let segment=solo?sampleAt(lane,-470.25,-830.98):section.start+90,offset=0,completed=false;
    for(let tick=1;tick<=2200&&!completed;tick++){
      offset+=speed*.1;
      while(offset>=lengths[segment]){
        offset-=lengths[segment];
        segment=(segment+1)%lane.length;
      }
      const a=lane[segment],b=lane[(segment+1)%lane.length],fraction=offset/lengths[segment];
      const heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
      const player={x:a[0]+(b[0]-a[0])*fraction,y:a[1]+(b[1]-a[1])*fraction,
        z:a[2]+(b[2]-a[2])*fraction,heading,speed,vehicleId:'pop'};
      const returning=sim.cars.filter(car=>car.state==='RETURNING'&&typeof car.pass?.key==='number')
        .map(car=>({car,leaderId:car.pass.key}));
      sim.step([player],1000+100*tick,solo?heading:undefined,[player]);
      completed=returning.some(({car,leaderId})=>{
        if(car.pass||car.state!=='RECOVERING_SPEED')return false;
        const x=car.x-player.x,z=car.z-player.z;
        if(inFront&&(Math.hypot(x,z)>250||x*Math.sin(heading)+z*Math.cos(heading)<15||
          Math.cos(car.heading-heading)<.8))return false;
        const lead=sim.cars.find(other=>other.id===leaderId);
        if(!lead)return false;
        const advance=(path.starts[car.segment]+car.offset)-(path.starts[lead.segment]+lead.offset);
        return advance>trafficShape(car.type).l+trafficShape(lead.type).l&&advance<100;
      });
    }
    assert.ok(completed,`${solo?'solo':'room'} on ${road}`);
  }
});

test('a player following a real queue on Estrada da Capela sees a car pass a spawned truck',()=>{
  const {regionLimit}=trafficDensities.medium;
  const sim=new RoomTraffic(2*regionLimit,{regionLimit});
  const {lane,lengths,path,sectionIndex,sections}=sim.route;
  // Same southbound approach even when a new branch changes the tour order.
  const start=lane.findIndex(([x,,z])=>Math.abs(x+8110.13)<.02&&Math.abs(z+14379.62)<.02);
  assert.ok(start>=0);
  assert.equal(sections[sectionIndex[start]].road,'estrada-capela');
  const stationOf=car=>path.starts[car.segment]+car.offset;
  let station=path.starts[start],segment=start,speed=18;
  let watchedCar,watchedTruck,finished=false;
  for(let tick=1;tick<=3300&&!finished;tick++){
    if(watchedCar){
      const target=Math.max(0,Math.min(32,watchedCar.speed+(stationOf(watchedCar)-station-22)*.5));
      speed+=Math.max(-.5,Math.min(.4,target-speed));
    }
    station+=speed*.1;
    while(path.starts[(segment+1)%lane.length]>path.starts[segment]&&station>=path.starts[segment+1])segment++;
    const a=lane[segment],b=lane[(segment+1)%lane.length];
    const fraction=(station-path.starts[segment])/lengths[segment];
    const heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
    const player={x:a[0]+(b[0]-a[0])*fraction,y:a[1]+(b[1]-a[1])*fraction,
      z:a[2]+(b[2]-a[2])*fraction,heading,speed,vehicleId:'pop'};
    const wasReturning=watchedCar?.state==='RETURNING'&&watchedCar.pass?.key===watchedTruck?.id;
    sim.step([player],1000+100*tick,heading,[player]);
    if(!watchedCar){
      const following=sim.following();
      for(const car of sim.cars){
        const leader=following.get(car.id),gap=stationOf(car)-station;
        if(car.type===TRUCK_TYPE||leader?.car.type!==TRUCK_TYPE||gap<=18||gap>=155||
          leader.gap>=55||car.desiredSpeed-leader.speed<=2)continue;
        watchedCar=car;
        watchedTruck=leader.car;
        break;
      }
    }else if(wasReturning&&watchedCar.state==='RECOVERING_SPEED'){
      const gap=stationOf(watchedCar)-stationOf(watchedTruck);
      finished=gap>trafficShape(0).l+trafficShape(TRUCK_TYPE).l&&
        Math.hypot(watchedCar.x-player.x,watchedCar.z-player.z)<90;
    }
  }
  assert.ok(watchedCar&&watchedTruck&&finished);
});
