import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCareer} from '../src/save-schema';
import {advanceCalendar,dateLabel,financePurchase,insure,nextDue,setAutopay,nextAutopay,quote,repairCost,today,transfer} from '../src/finance';
import {needs} from '../src/needs';
import {buyHome,sleepSixHours} from '../src/real-estate';
import {lease,evictTenant,depositRent,freeHomeCount,payLoan,lateFee,overdueBikes} from '../src/finance';
import {openCareer,repossess,factory,type Job,type Career} from '../src/career';

test('a single fee per overdue installment, repossession after day 14 only, never for a house',()=>{
 const s=profile();transfer(s,500000);
 s.owned=['twister'];s.garage={twister:factory()};s.homes=[1];
 const f=s.finance!;
 f.loans.twister={amount:12345,left:3,due:7};f.loans.home1={amount:80000,left:4,due:7};
 f.insurance.twister=10;
 s.job={vehicle:'twister'} as Job;
 assert.equal(lateFee(f.loans.twister,7),0);
 assert.equal(lateFee(f.loans.twister,8),247);
 advanceCalendar(s,21*3600);
 assert.deepEqual(overdueBikes(s),[]);
 const short=structuredClone(s);short.finance!.bank=12345;
 assert.throws(()=>payLoan(short,'twister'),/insuficiente/);
 assert.equal(short.finance!.bank,12345);assert.equal(short.finance!.loans.twister.left,3);
 const atLimit=structuredClone(s);
 payLoan(atLimit,'twister');
 assert.equal(atLimit.finance!.bank,500000-12345-247);
 assert.equal(atLimit.finance!.loans.twister.due,14);
 for(let i=0;i<2;i++){needs(s).energy=15;sleepSixHours(s,0,true)}
 assert.equal(today(s),22);
 assert.throws(()=>payLoan(s,'twister'),/recolhida/);
 assert.deepEqual(repossess(s),['twister']);
 assert.deepEqual(repossess(s),[]);
 assert.deepEqual(s.owned,['pop']);assert.ok(s.garage.pop);assert.equal(s.job,null);
 assert.ok(!f.insurance.twister&&!f.loans.twister&&!s.garage.twister);
 assert.equal(f.bank,500000);assert.equal(s.money,1000);
 payLoan(s,'home1');assert.equal(f.bank,418400);assert.deepEqual(s.homes,[1]);
});

const profile=():Career=>({...validateCareer({money:6000}),job:null,cooldowns:[]});

test('calendar crosses midnight, month and year without elapsed time on reload',()=>{
 const s=profile();
 for(let i=0;i<4;i++){needs(s).energy=15;sleepSixHours(s,0,true)}
 assert.equal(today(s),1);
 advanceCalendar(s,30*3600);
 assert.equal(dateLabel(today(validateCareer(s))),'01/02/2026');
 advanceCalendar(s,334*3600);
 assert.equal(dateLabel(today(s)),'01/01/2027');
});
test('old utility dates do not block financing or charge for new homes',()=>{
 const s=profile();advanceCalendar(s,8*3600);
 const buy=()=>financePurchase(s,'home1',12000,4,x=>buyHome(x,1));
 s.finance!.bills[0]=7;
 assert.equal(nextDue(s),Infinity);
 buy();
 assert.deepEqual(s.finance!.bills,{0:7});
 assert.equal(s.money,3600);
 assert.deepEqual(quote(12000,4),{amount:288000,down:240000,total:1392000});
 assert.deepEqual(quote(12000,8),{amount:168000,down:240000,total:1584000});
 assert.deepEqual(quote(12000,12),{amount:128000,down:240000,total:1776000});
 assert.deepEqual(s.finance!.loans.home1,{amount:288000,left:4,due:15});
 assert.throws(()=>transfer(s,-1),/insuficiente/);
 assert.throws(()=>transfer(s,360001),/insuficiente/);
});
test('coverage rounds half cents consistently and expires after seven days',()=>{
 const s=profile();transfer(s,12000);insure(s,'pop');
 assert.equal(repairCost(s,'pop',2.01),1.01);
 advanceCalendar(s,7*3600);
 assert.equal(repairCost(s,'pop',2.01),2.01);
});

test('rentals preserve one free home, including after reload and eviction',()=>{
 const s=profile();s.money=50000;
 assert.throws(()=>lease(s,0),/casa livre/);
 assert.throws(()=>lease(s,1),/indisponível/);
 buyHome(s,1);buyHome(s,2);
 lease(s,0);lease(s,2);
 assert.equal(freeHomeCount(s),1);
 assert.throws(()=>lease(s,1),/casa livre/);
 assert.throws(()=>sleepSixHours(s,0,true),/alugada/);
 assert.deepEqual(validateCareer(s).finance!.leases,s.finance!.leases);
 evictTenant(s,2);
 assert.equal(s.finance!.bank,0);
 assert.throws(()=>evictTenant(s,2),/sem contrato/);
 lease(s,1);
 assert.throws(()=>lease(s,2),/casa livre/);
 advanceCalendar(s,7*3600);
 evictTenant(s,0);
 assert.equal(s.finance!.bank,20000);
 needs(s).energy=15;
 sleepSixHours(s,0,true);
});

test('automatic debit is per contract and retries funded installments without advancing future dates',()=>{
 const s=profile();s.homes=[1];
 transfer(s,20000);
 const f=s.finance!;
 f.loans.home1={left:2,due:7,amount:25000};
 f.loans.pop={left:1,due:7,amount:12000};
 setAutopay(s,'home1',true);
 assert.equal(validateCareer(s).finance!.loans.home1.auto,true);
 assert.equal(nextAutopay(s),undefined);
 advanceCalendar(s,7*3600);
 assert.equal(nextAutopay(s),undefined);
 setAutopay(s,'pop',true);
 assert.equal(nextAutopay(s),'pop');
 payLoan(s,'pop');
 assert.equal(f.bank,8000);
 assert.equal(nextAutopay(s),undefined);
 advanceCalendar(s,3600);
 transfer(s,17500);
 assert.equal(nextAutopay(s),'home1');
 payLoan(s,'home1');
 assert.equal(f.bank,0);
 assert.equal(f.loans.home1.due,14);
 transfer(s,25000);
 assert.equal(nextAutopay(s),undefined);
 setAutopay(s,'home1',false);
 advanceCalendar(s,6*3600);
 assert.equal(nextAutopay(s),undefined);
});

test('career saves automatic debits once, retries on deposit and stops on payoff',t=>{
 mockCareerStorage(t);
 const store=openCareer();
 store.changeNow(s=>{s.money=20000;financePurchase(s,'home1',12000,4,x=>buyHome(x,1))});
 store.changeNow(s=>setAutopay(s,'home1',true));
 const amount=quote(12000,4).amount;
 store.changeNow(s=>transfer(s,amount));
 store.changeNow(s=>advanceCalendar(s,7*3600));
 assert.equal(store.state.finance!.bank,0);
 assert.equal(store.state.finance!.loans.home1.left,3);
 store.changeNow(s=>advanceCalendar(s,14*3600));
 store.changeNow(s=>transfer(s,2*amount+Math.round(amount*.02)));
 assert.deepEqual(store.state.finance!.loans.home1,{left:1,due:28,amount,auto:true});
 const restored=openCareer();
 restored.collectAutopay();
 assert.equal(restored.state.finance!.bank,0);
 restored.changeNow(s=>transfer(s,amount));
 assert.equal(restored.state.finance!.bank,amount);
 restored.changeNow(s=>advanceCalendar(s,7*3600));
 assert.equal(restored.state.finance!.bank,0);
 assert.equal(openCareer().state.finance!.loans.home1,undefined);
});

function mockCareerStorage(t:import('node:test').TestContext){
 const saved=new Map<string,string>();
 const storage={getItem:(key:string)=>saved.get(key)??null,removeItem:(key:string)=>saved.delete(key),setItem:(key:string,value:string)=>saved.set(key,value)};
 const before=new Map(['localStorage','sessionStorage','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of [['localStorage',storage],['sessionStorage',storage],['window',new EventTarget()]] as const)
  Object.defineProperty(globalThis,key,{configurable:true,value});
 t.after(()=>{for(const [key,descriptor] of before){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key)}});
}

test('weekly deposits fund same-day debits, survive reload and stop on eviction',t=>{
 mockCareerStorage(t);
 const store=openCareer();
 store.changeNow(s=>{
  s.homes=[1,2];lease(s,0);lease(s,1);
  s.finance!.loans.home2={left:2,due:7,amount:44000,auto:true};
 });
 store.changeNow(s=>advanceCalendar(s,7*3600));
 assert.equal(store.state.finance!.bank,0);
 assert.equal(store.state.finance!.loans.home2.left,1);
 assert.deepEqual(store.state.finance!.leases[0],{amount:10000,due:14});
 store.changeNow(s=>advanceCalendar(s,7*3600));
 assert.equal(store.state.finance!.bank,0);
 store.changeNow(s=>advanceCalendar(s,9*3600));
 assert.equal(store.state.finance!.bank,44000);
 assert.equal(store.state.finance!.loans.home2,undefined);
 const restored=openCareer();
 restored.collectAutopay();
 assert.equal(restored.state.finance!.bank,44000);
 restored.changeNow(s=>evictTenant(s,0));
 restored.changeNow(s=>advanceCalendar(s,5*3600));
 assert.equal(restored.state.finance!.bank,68000);
 assert.deepEqual(restored.state.finance!.leases,{1:{amount:12000,due:35}});
});

test('legacy leases double the agreed rate and original weekday without duplicate deposits',()=>{
 const s=profile();s.homes=[1];
 advanceCalendar(s,23*3600);
 s.finance!.leases[1]=7;
 depositRent(s,1);depositRent(s,1);
 assert.equal(s.finance!.bank,108000);
 assert.equal(s.finance!.leases[1],28);
});
