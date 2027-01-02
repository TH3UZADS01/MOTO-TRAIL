import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkpointSites,deployed,TrafficStop,witness,patrolYaw} from '../src/police';
import {nearestTravelRoute} from '../src/terrain';
import {tracks} from '../src/map-layout';
import {activeRadar,enforcementSites} from '../src/radars';
import {penalty,price,readTickets,type Ticket} from '../src/fines';
import {school} from '../src/driving-school';
import {readFileSync} from 'node:fs';
import {Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareTrafficCar} from '../src/traffic-car';
import {TrafficView} from '../src/traffic-view';

const sites=checkpointSites(enforcementSites());
test('checkpoint rotation roughly halves deployments without changing mobile radar shifts',()=>{
 let before=0,after=0;
 for(let day=0;day<112;day++)for(const site of sites){
  const active=deployed(site,day);
  if(activeRadar(site.r,day)){assert.equal(active,false);continue}
  const slot=Math.abs(site.id)+day;
  if(day%7>=5?slot%5<3:slot%4===0)before++;
  if(active)after++;
 }
 assert.ok(after>before*.45&&after<before*.55);
});
test('shared traffic identifies patrols by vehicle id and clears reused slots',async()=>{
 const data=readFileSync(new URL('../public/models/classic_muscle_car.glb',import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
 const view=new TrafficView(new Scene());
 Object.assign(view,{template:prepareTrafficCar(scene)});
 const car=(id:number,x:number)=>[id,0,x,0,0,0,0,12];
 view.receive({at:100,cars:[car(1,8),car(2,16)]});view.render(220,new Vector3());
 assert.deepEqual(view.patrols,[{id:1,x:8,y:0,z:0}]);
 view.receive({at:200,cars:[car(2,17),car(1,9)]});view.render(320,new Vector3());
 assert.deepEqual(view.patrols,[{id:1,x:9,y:0,z:0}]);
 view.clear();assert.equal(view.patrols.length,0);
});
const driver=(r:typeof sites[number]['r'],side:number,meters=10)=>({
 x:r.x-side*r.dx*meters,z:r.z-side*r.dz*meters,y:r.y,heading:Math.atan2(side*r.dx,side*r.dz),speed:8,wheelie:0
});

test('both approaches see the same daily checkpoints with no active mobile radar there',()=>{
 for(const day of [0,1,2]){
  const active=sites.filter(s=>deployed(s,day));
  assert.ok(active.length>0&&active.length<sites.length);
  for(const s of active){
   assert.ok(!activeRadar(s.r,day));
   assert.ok(!deployed(s,day+1));
   for(const side of [1,-1]){
    assert.equal(witness(driver(s.r,side,13),'pop',[],sites,day),undefined);
    assert.equal(witness(driver(s.r,side,11.9),'pop',[],sites,day)?.id,s.id);
    const ride=driver(s.r,side);
    assert.equal(witness(ride,'pop',[],sites,day)?.id,s.id);
    assert.equal(witness(ride,'pop',[],sites,day+1),undefined);
    assert.equal(witness(ride,'caloi',[],sites,day),undefined);
    assert.equal(witness({...ride,heading:ride.heading+Math.PI},'pop',[],sites,day),undefined);
   }
  }
 }
});
test('diagonal patrol cars stay clear of the pavement at every checkpoint',()=>{
 for(const s of sites){
  const angle=s.angle+patrolYaw;
  for(const x of [-.9,.9])for(const z of [-2,2]){
   const p=nearestTravelRoute(s.x+x*Math.cos(angle)+z*Math.sin(angle),s.z-x*Math.sin(angle)+z*Math.cos(angle),s.y);
   assert.ok(p.distance>p.track.width/2,s.r.name);
  }
 }
});
test('patrols fine competition bikes only while ridden on public roads',()=>{
 const r=sites[0].r,ride=driver(r,1),car={...ride,id:1};
 for(const bike of ['ktm450','yz450f','crf450r'] as const){
  const order=witness(ride,bike,[car],[],0)!;
  assert.equal(order.reason,'competition');
  assert.equal(order.bike,bike);
  assert.equal(witness(ride,bike,[],[],0),undefined);
  assert.equal(witness(ride,bike,[{...car,y:car.y+10}],[],0),undefined);
  assert.equal(witness({...ride,speed:0},bike,[car],[],0),undefined);
  assert.equal(witness({...ride,pushing:true},bike,[car],[],0),undefined);
  for(const id of ['motocross-ida','enduro-acesso','fields','vale-milho']){
   const track=tracks.find(t=>t.id===id)!;
   const {x,y,z}=track.points[Math.floor(track.points.length/2)];
   const seen=witness({...ride,x,y,z},bike,[{id:1,x,y,z}],[],0);
   assert.equal(seen?.reason,id==='vale-milho'?'competition':undefined,id);
  }
  const ticket={...order,time:1,mobile:true,violation:order.reason};
  assert.deepEqual(penalty(ticket),{amount:35000,points:7});
  assert.equal(readTickets([ticket])?.[0].violation,'competition');
  assert.equal(readTickets([{...ticket,bike:'saveiro'}]),undefined);
 }
 assert.equal(witness(ride,'saveiro',[car],[],0),undefined);
});

test('patrols only stop wheelies on the same paved road, even at high speed',()=>{
 const r=sites[0].r,ride=driver(r,1),car={...ride,id:1};
 assert.equal(witness(ride,'pop',[car],[],0),undefined);
 assert.equal(witness({...ride,wheelie:.5},'pop',[car],[],0)?.reason,'wheelie');
 ride.speed=(r.limit+5)/3.6;
 assert.equal(witness(ride,'pop',[car],[],0),undefined);
 ride.speed+=1;
 assert.equal(witness(ride,'pop',[car],[],0),undefined);
 ride.wheelie=.5;
 assert.equal(witness(ride,'pop',[{...car,y:car.y+10}],[],0),undefined);
 assert.equal(witness(ride,'pop',[{...car,x:car.x+100}],[],0),undefined);
 assert.equal(witness({...ride,...school},'pop',[{...car,...school}],[],0),undefined);
});
test('checkpoints ignore patrol cooldown and speed, but clear only once per passage',()=>{
 const site=sites.find(s=>[0,1,2,3,4,5,6].some(d=>deployed(s,d)))!,day=[0,1,2,3,4,5,6].find(d=>deployed(site,d))!;
 const stop=new TrafficStop(),r=site.r,ride=driver(r,1); 
 assert.equal(witness(ride,'crf450r',[],sites,day)?.reason,'competition');
 assert.equal(witness(ride,'saveiro',[],sites,day)?.reason,undefined);
 const patrol=witness({...ride,wheelie:.5},'pop',[{...ride,id:1}],[],day)!;
 assert.ok(stop.start(patrol));
 stop.tick(3,true);
 assert.ok(!stop.start(patrol));
 const order=witness({...ride,speed:60},'pop',[],sites,day)!;
 assert.equal(order.reason,undefined);
 assert.ok(stop.start(order));
 stop.tick(3,true);
 stop.updatePosition(ride);
 assert.ok(!stop.start(order));
 stop.updatePosition({...ride,x:r.x+120});
 assert.ok(stop.start(witness({...ride,speed:.2},'pop',[],sites,day)!));
});
test('the order expires once, requires three continuous seconds stopped and gives time to leave',()=>{
 const site=sites.find(s=>[0,1,2,3,4,5,6].some(d=>deployed(s,d)))!,day=[0,1,2,3,4,5,6].find(d=>deployed(site,d))!;
 const stop=new TrafficStop(),order=witness(driver(site.r,1),'pop',[],sites,day)!; 
 assert.ok(stop.start(order));
 assert.ok(!stop.start(order));
 stop.tick(2,true);stop.tick(1,false);
 assert.equal(stop.stopped,0);
 for(let i=0;i<179;i++)assert.equal(stop.tick(1/60,true),undefined);
 assert.equal(stop.tick(1/60,true)?.escaped,false);
 assert.ok(!stop.start(order));
 stop.tick(61,false);assert.ok(!stop.start(order));
 stop.updatePosition({x:site.x+150,z:site.z});assert.ok(stop.start(order)); 
 for(let i=0;i<1199;i++)assert.equal(stop.tick(1/60,false),undefined);
 assert.equal(stop.tick(1/60,false)?.escaped,true);
 assert.equal(stop.tick(1,false),undefined);
});
test('police citations round-trip and retain the 14-day payment rules',()=>{
 const t:Ticket={time:123,bike:'pop',road:'Avenida',limit:40,speed:20,mobile:true};
 for(const [violation,amount,points] of [['wheelie',35000,7],['escape',150000,10],['suspended',200000,0]] as const){
  const ticket={...t,violation};
  assert.deepEqual(readTickets([ticket]),[ticket]);
  assert.deepEqual(penalty(ticket),{amount,points});
  assert.equal(price(ticket,13),amount*.8);
  assert.equal(price(ticket,14),amount);
 }
 assert.equal(readTickets([{...t,violation:'unknown'}]),undefined);
});
