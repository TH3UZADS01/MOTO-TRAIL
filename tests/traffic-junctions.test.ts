import assert from 'node:assert/strict';
import test from 'node:test';
import {RoomTraffic} from '../server/traffic.mjs';
import {junctionStops} from '../server/traffic-junctions.mjs';
import {trafficShape,TRUCK_TYPE} from '../server/traffic-vehicles.mjs';

test('the beach and Porto legs run directly across the flyover in both directions',()=>{
  const {sections}=new RoomTraffic(0).route;
  for(const [i,s] of sections.entries()){
    const next=sections[(i+1)%sections.length],prev=sections.at(i-1)!;
    if(s.road==='viaduto-da-brisa'){
      assert.deepEqual([prev.road,prev.dir,next.road,next.dir],
        s.dir===1?['coast',1,'main',-1]:['main',1,'coast',-1]);
    }
  }
  const fork=sections.find((s,i)=>s.road==='coast'&&s.dir===1&&sections[(i+1)%sections.length].road==='main')!.node;
  for(const [i,s] of sections.entries()){
    if(s.node!==fork)continue;
    const next=sections[(i+1)%sections.length];
    if(s.road===next.road)assert.equal(s.dir,next.dir);
    else assert.ok((s.road==='coast'&&s.dir===1&&next.road==='main'&&next.dir===1)||
      (s.road==='main'&&s.dir===-1&&next.road==='coast'&&next.dir===-1));
  }
});

function setup(){
  const sim=new RoomTraffic(0),route=sim.route;
  const zone=route.junctions.find(ms=>ms.some(m=>m.section.road==='viaduto-da-brisa'&&m.exit.road==='main'));
  const ramp=zone.find(m=>m.section.road==='viaduto-da-brisa');
  const main=[...ramp.conflicts].find(m=>m.section.road==='main'&&m.exit.road==='main')!;
  sim.last=1000;
  function place(id:number,d:number,type:number,speed=10){
    const i=route.path.starts.findLastIndex(st=>st<=d);
    const a=route.lane[i],b=route.lane[(i+1)%route.lane.length],offset=d-route.path.starts[i],t=offset/route.lengths[i];
    return {id,type,segment:i,offset,x:a[0]+t*(b[0]-a[0]),y:a[1]+t*(b[1]-a[1]),z:a[2]+t*(b[2]-a[2]),
      heading:Math.atan2(b[0]-a[0],b[2]-a[2]),speed,preference:.95,acceleration:1.4,braking:2.6,headway:1.4,seen:1000};
  }
  return {sim,ramp,main,place,station:c=>route.path.starts[c.segment]+c.offset};
}
function separated(a,b){
  const axes=c=>[[Math.sin(c.heading),Math.cos(c.heading)],[Math.cos(c.heading),-Math.sin(c.heading)]];
  const radius=(c,axis)=>axes(c).reduce((r,v,i)=>r+Math.abs(v[0]*axis[0]+v[1]*axis[1])*(i?trafficShape(c.type).w:trafficShape(c.type).l),0);
  return [...axes(a),...axes(b)].some(axis=>Math.abs((a.x-b.x)*axis[0]+(a.z-b.z)*axis[1])>=radius(a,axis)+radius(b,axis));
}
test('both ends of Beira-Mar clear opposing traffic and a queue with a truck',()=>{
  const {sim,place,station}=setup(),{sections,path}=sim.route;
  for(const access of ['brisa-acesso-0','brisa-acesso-2']){
    const corner=(from:string,to:string)=>{
      const section=sections.find((s,i)=>s.road===from&&sections[i+1]?.road===to);
      return path.starts[section.turn];
    };
    const a=corner(access,'brisa-orla'),b=corner('brisa-orla',access);
    for(const stagger of [-36,-12,0,12,36]){
      const queue=[place(2,a-50,0,6),place(3,b-50-stagger,0,6),
        place(4,a-70,TRUCK_TYPE,6),place(5,a-90,0,6)];
      sim.cars=queue;sim.last=1000;
      for(let i=0;i<230;i++){
        sim.step([queue[0]],sim.last+200,undefined,[]);
        for(const [j,car] of queue.entries())for(const other of queue.slice(j+1))
          assert.ok(separated(car,other),access+' overlap at tick '+i);
      }
      for(const car of queue)assert.ok(station(car)>(car===queue[1]?b:a)+20,
        access+' blocked vehicle '+car.id+' stagger '+stagger);
    }
  }
});
test('secondary traffic brakes, waits for the truck on the main road and resumes without body overlap',()=>{
  for(const dt of [.1,.5]){
    const {sim,ramp,main,place,station}=setup();
    const lead=place(1,ramp.origin+ramp.begin-25,0,8);
    const follower=place(2,station(lead)-16,TRUCK_TYPE,8);
    const truck=place(3,main.origin+main.begin-45,TRUCK_TYPE,13);
    sim.cars=[lead,follower,truck];
    let waited=false;
    for(let t=0;t<38;t+=dt){
      sim.step([lead],sim.last+dt*1000,undefined,[]);
      assert.ok(separated(truck,lead)&&separated(truck,follower)&&separated(lead,follower),'contact at '+t);
      if(station(truck)<main.origin+main.end+trafficShape(truck.type).l){
        assert.ok(station(lead)<ramp.origin+ramp.begin);
        waited ||=lead.brakeLit&&lead.speed<5;
      }
    }
    assert.ok(waited&&station(follower)>ramp.origin+ramp.end+10);
  }
});
test('a secondary vehicle already crossing can clear, and a rider approaching on main has priority',()=>{
  const {sim,ramp,main,place}=setup();
  const minor=place(1,ramp.origin+ramp.begin+1,0,5);
  const car=place(2,main.origin+main.begin-18,0,8);
  sim.cars=[minor,car];
  assert.ok(junctionStops(sim,[],.1).has(car.id));
  const bike={...car,vehicleId:'pop',speed:14};
  sim.cars=[place(1,ramp.origin+ramp.begin-16,0,7)];
  assert.ok(junctionStops(sim,[bike],.1).has(1));
  assert.ok(!junctionStops(sim,[{...bike,y:bike.y+8}],.1).has(1));
});
test('vehicles on different itineraries share a following gap on the same approach',()=>{
  const {sim,place}=setup(),r=sim.route;
  const i=r.sections.findIndex(s=>s.road==='coast'&&s.dir===1&&s.sharedAt!==undefined);
  const at=r.path.starts[r.sections[i].sharedAt],delta=r.otherStation[i];
  sim.cars=[place(1,at,0),place(2,at+delta+20,TRUCK_TYPE)];
  const ahead=sim.following().get(1);
  assert.equal(ahead.car.id,2);assert.ok(Math.abs(ahead.gap-20)<.001);
});

test('trucks clear every conflicting pair of mapped approaches at staggered arrival times',()=>{
  const {sim,place}=setup();
  for(const zone of sim.route.junctions)for(const a of zone)for(const b of a.conflicts){
    if(a.origin>=b.origin)continue;
    for(const stagger of [-12,0,12]){
      const first=place(1,a.origin+a.begin-50,TRUCK_TYPE,13);
      const second=place(2,b.origin+b.begin-50+stagger,TRUCK_TYPE,12);
      sim.cars=[first,second];sim.last=1000;
      for(let tick=0;tick<360;tick++){
        sim.step([first],sim.last+100,undefined,[]);
        assert.ok(separated(first,second),'overlap at junction '+a.section.node+' between '+a.section.road+' and '+b.section.road);
      }
    }
  }
});
