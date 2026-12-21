import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fuel,capacities,kmPerLiter,formatLiters,pumpQuote,pumpCents,fuelCents} from '../src/fuel';
import {vehicles,economySpeed} from '../src/vehicles';
import {Ride} from '../src/riding';
import {validateCareer} from '../src/save-schema';
test('pump accepts reais and cents, rounding only the displayed volume',async()=>{
 assert.equal(pumpCents('20,50'),2050);
 assert.equal(pumpCents('20.5'),2050);
 for(const value of ['','-2','0','1,234','1e2','3.4.5'])assert.equal(pumpCents(value),0);
 const fuel=new Fuel(),state={...validateCareer({money:25,tanks:{pop:0}}),job:null,cooldowns:[]};
 fuel.bind({state,async change(edit,done){edit(state);done?.()}} as Parameters<Fuel['bind']>[0]);
 const q=pumpQuote(capacities.pop,state.money,pumpCents('20'));
 assert.equal(q.limit,2500);
 assert.equal(formatLiters(q.liters),'2,86 L');
 assert.equal(await fuel.buy('pop',q.liters),20/7);
 assert.equal(state.money,5);
 assert.equal(formatLiters(1),'1,00 L');
});
test('quick amounts and full tank use the same limits without confusing available cash with a full tank',()=>{
 for(const cents of [1000,2000,5000]){
  const q=pumpQuote(10,50,cents);
  assert.equal(q.valid,true);
  assert.equal(fuelCents(q.liters),cents);
  assert.equal(pumpQuote(1,50,cents).valid,false);
  assert.equal(pumpQuote(10,9,cents).valid,false);
 }
 const space=3.1234;
 const partial=pumpQuote(space,20,2000);
 assert.equal(partial.fullCents,2187);
 assert.ok(partial.fullCents>partial.limit);
 assert.equal(pumpQuote(space,20,partial.fullCents).valid,false);
 assert.equal(pumpQuote(space,21.87,partial.fullCents).liters,space);
});
test('pump respects balance and tank space including fractional last cents',()=>{
 const room=1.23456;
 const {limit,liters}=pumpQuote(room,100,865);
 assert.equal(limit,865);
 assert.equal(liters,room);
 assert.equal(formatLiters(liters),'1,23 L');
 assert.equal(pumpQuote(room,100,866).valid,false);
 assert.equal(pumpQuote(room,2,201).valid,false);
 assert.equal(pumpQuote(0,100,1).valid,false);
 for(let cents=1;cents<=limit;cents++)assert.equal(fuelCents(pumpQuote(room,100,cents).liters),cents);
});
test('nominal autonomy follows tank and economy at reference cruise',()=>{for(const v of vehicles){
 const f=new Fuel(1);f.consume(v.id,capacities[v.id]*kmPerLiter[v.id]*1000,1,.4,economySpeed(v)*.55,0,false,v.redlineRpm*.5);
 assert.ok(f.get(v.id)<1e-10);
}});
test('fuel empty disables acceleration; refill, capacity and rescue are bounded',()=>{const r=new Ride();r.fuel.consume('pop',1000000,1,1,20,0,false);assert.equal(r.fuel.get('pop'),0);r.step(1/60,1,0,0,[]);assert.ok(r.speed<.1);assert.equal(r.fuel.rescue('pop'),true);assert.equal(r.fuel.rescue('pop'),false);assert.ok(Math.abs(r.fuel.get('pop')-.7)<1e-10);assert.equal(r.fuel.get('cub'),capacities.cub)});
test('pushing does not consume fuel and faster hard riding uses more',()=>{const a=new Fuel(),b=new Fuel();a.consume('pop',1000,60,.4,10,0,false);b.consume('pop',1000,60,1,27,.1,false);assert.ok(a.get('pop')>b.get('pop'));const before=a.get('pop');a.consume('pop',100,1000,0,-1,0,true);assert.equal(a.get('pop'),before)});
test('Pop uses 30% less fuel per distance while idle consumption stays unchanged',()=>{
 const fuel=new Fuel(1),spec=vehicles.find(v=>v.id==='pop')!,start=fuel.get('pop');
 const throttle=.65,speed=20,pitch=.05,load=4,rpm=spec.redlineRpm*.6;
 fuel.consume('pop',1000,1,throttle,speed,pitch,false,rpm,load);
 const used=start-fuel.get('pop');
 const effort=.58+.30*throttle+.36*(rpm/spec.redlineRpm)+.12*(Math.abs(speed)/(economySpeed(spec)*.55))**2+load*.014+Math.max(-.15,Math.sin(pitch))*1.4;
 assert.ok(Math.abs(used-effort/62.4)<1e-10);
 assert.ok(Math.abs(used*1.3-effort/48)<1e-10);
 assert.ok(Math.abs(1-fuel.ratio('pop')-used/capacities.pop)<1e-10);
 const idle=new Fuel(1),idleStart=idle.get('pop'),idleSeconds=60,idleRpm=spec.idleRpm;
 idle.consume('pop',0,idleSeconds,0,0,0,false,idleRpm);
 const expectedIdle=idleSeconds/3600*(.12+capacities.pop*.018);
 assert.ok(Math.abs((idleStart-idle.get('pop'))-expectedIdle)<1e-10);
});
