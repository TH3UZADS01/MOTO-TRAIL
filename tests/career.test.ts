import {WheelContact} from '../src/traction';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arrive,bikePrices,buyVehicle,capacity,equipment,factory,offer,purchase,conditionFactor,type Career} from '../src/career';
const home={x:1,z:1,name:'Moto'},station={x:500,z:20,name:'Posto'};
const fresh=():Career=>({money:0,owned:['pop'],garage:{},pet:true,job:null,cooldowns:[]});
test('dealership charges once and only unlocks an affordable bike',()=>{
 const s=fresh();
 assert.throws(()=>buyVehicle(s,'cg150'),/Saldo insuficiente/);
 assert.deepEqual(s.owned,['pop']);
 s.money=bikePrices.cg150+27;
 buyVehicle(s,'cg150');
 assert.throws(()=>buyVehicle(s,'cg150'),/garagem/);
 assert.deepEqual(s.owned,['pop','cg150']);
 assert.equal(s.money,27);
 assert.equal(s.garage.cg150?.km,0);
});
test('assistance pays once on return after pickup in the same session',()=>{
 const s=fresh(),job=offer('Gasolina',home,station,2,'pop',true);s.job={...job,session:'solo'};
 assert.equal(arrive(s,job.id,home,'solo'),'');arrive(s,job.id,station,'solo');assert.equal(s.money,0);
 arrive(s,job.id,home,'solo');arrive(s,job.id,home,'solo');
 assert.equal(s.money,job.pay);assert.equal(s.job,null);
});
test('equipment spending and storage are isolated by vehicle',()=>{
 const s=fresh(),g=equipment(s,'pop');assert.equal(capacity(g),2);
 assert.throws(()=>purchase(s,180,()=>{g.box=true}));assert.equal(g.box,false);
 s.money=180;purchase(s,180,()=>{g.box=true});assert.equal(s.money,0);assert.equal(capacity(g),12);assert.equal(capacity(equipment(s,'cub')),2);
});
test('tyres modify grip and directional slip with surface and wear',()=>{
 function sample(tyre:'pista'|'trilha',surface:'terra'|'asfalto',health=100){
  const c=new WheelContact();
  c.update(1,surface,tyre,conditionFactor('pneus',health),900,0,850,18);
  return c;
 }
 const pista=sample('pista','terra'),trail=sample('trilha','terra');
 assert.equal(sample('trilha','asfalto').tireGripMultiplier,.98);
 assert.ok(trail.lateralGrip>pista.lateralGrip && trail.lateralSlip<pista.lateralSlip);
 assert.ok(sample('trilha','terra',10).lateralGrip<trail.lateralGrip);
});
