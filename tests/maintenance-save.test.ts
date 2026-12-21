import assert from 'node:assert/strict';
import {test} from 'node:test';
import {editMaintenance,factory} from '../src/career';
import {maintenanceFor} from '../src/maintenance';
import {validateCareer} from '../src/save-schema';
import {LocalProgressStore,legacyBackupKey,progressKey} from '../src/save-store';
import {vehicles} from '../src/vehicles';

function fixture(){
 const legacy=JSON.stringify({money:520.75,owned:['pop','caloi','r15'],
  garage:{pop:{...factory(),km:90000,motor:64},caloi:factory()}});
 const contents=new Map([['moto-trail-career-v2',legacy]]);
 const store=new LocalProgressStore({getItem:key=>contents.get(key)??null,
  setItem:(key,value)=>{contents.set(key,value)}});
 return {store,contents,legacy};
}

test('legacy garage starts freshly serviced without a rewrite or odometer reset',()=>{
 const {store,contents,legacy}=fixture();
 const save=store.read(),raw=contents.get(progressKey);
 assert.equal(JSON.parse(contents.get(legacyBackupKey)!)['moto-trail-career-v2'],legacy);
 const {garage,money}=save.data.career;
 assert.equal(money,520.75);
 assert.equal(garage.pop?.km,90000);
 assert.equal(garage.pop?.motor,64);
 for(const {id} of vehicles){
  assert.deepEqual(maintenanceFor(id,garage[id]),{
   oilKm:0,oilLevel:100,oilType:id==='caloi'?'2t':'semissintetico',leak:false,
   plugWear:0,plugCleanings:0,batteryCharge:100,batteryHealth:100,history:[],
  });
 }
 assert.equal(garage.pop?.maintenance,undefined);
 assert.equal(store.update(()=>{}).revision,save.revision);
 assert.equal(contents.get(progressKey),raw);
});

test('independent maintenance and parts survive local transactions with needs disabled',()=>{
 const {store}=fixture();
 const saved=store.update(data=>{
  const draft={...data.career,job:null,cooldowns:[]};
  const pop=editMaintenance(draft,'pop');
  Object.assign(pop,{oilKm:23.6,oilLevel:72,oilType:'mineral',leak:true,
   plugWear:31.2,plugCleanings:2,batteryCharge:40,batteryHealth:87});
  pop.history.push({kind:'plugClean',day:1,km:89990});
  editMaintenance(draft,'r15').batteryCharge=0;
  assert.throws(()=>editMaintenance(draft,'cub'));
  data.career.partsStock={pop:{mineral:2,plug:1},caloi:{'2t':3}};
  data.career.needs={enabled:false,food:40,water:50,energy:30,coffee:0,bag:{water:8,coffee:0,meal:0}};
 });
 assert.deepEqual(store.read(),saved);
 const career=store.update(data=>{data.career.money++}).data.career;
 assert.deepEqual(career.garage.pop?.maintenance,{oilKm:23.6,oilLevel:72,oilType:'mineral',leak:true,
  plugWear:31.2,plugCleanings:2,batteryCharge:40,batteryHealth:87,history:[{kind:'plugClean',day:1,km:89990}]});
 assert.equal(career.garage.r15?.maintenance?.batteryCharge,0);
 assert.deepEqual(career.garage.r15?.maintenance?.history,[]);
 assert.deepEqual(career.partsStock,{pop:{mineral:2,plug:1},caloi:{'2t':3}});
 assert.equal(career.needs?.bag.water,8);
 assert.equal(career.needs?.enabled,false);
});

test('repair is idempotent, preserves valid fields and keeps the last 16 valid services',()=>{
 const history=Array.from({length:20},(_,day)=>({day,km:day*35,kind:'oilTopUp'}));
 const repaired=validateCareer({owned:['caloi','pop'],garage:{
  caloi:{maintenance:{oilType:'mineral',oilKm:91,oilLevel:0,history:[...history,
   {kind:'oilChange',day:20,km:701},null,{kind:'unknown',day:21,km:702},{kind:'plugClean',day:22,km:-1}]}},
  pop:{maintenance:{oilType:'sintético',oilLevel:200,oilKm:NaN,leak:'true',plugWear:-3,
   plugCleanings:2.5,batteryCharge:Infinity,batteryHealth:-1,history:'oops'}}},
  partsStock:{pop:{'2t':1,battery:-1,plug:1.1,water:4},fake:{plug:2},caloi:{mineral:5,'2t':1}}});
 assert.deepEqual(repaired.garage.caloi?.maintenance,{...maintenanceFor('caloi'),oilLevel:0,history:history.slice(-16)});
 assert.deepEqual(repaired.garage.pop?.maintenance,{...maintenanceFor('pop'),oilType:'sintetico',plugCleanings:2,batteryHealth:25,batteryCharge:25});
 assert.deepEqual(repaired.partsStock,{caloi:{'2t':1}});
 assert.deepEqual(validateCareer(repaired),repaired);
});
