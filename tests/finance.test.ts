import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCareer} from '../src/save-schema';
import {advanceCalendar,dateLabel,financePurchase,insure,payBills,quote,repairCost,today,transfer} from '../src/finance';
import {buyHome,sleepSixHours} from '../src/real-estate';
import {payLoan,lateFee,overdueBikes} from '../src/finance';
import {repossess,factory,type Job,type Career} from '../src/career';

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
 sleepSixHours(s,0,true);sleepSixHours(s,0,true);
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
 for(let i=0;i<4;i++)sleepSixHours(s,0,true);
 assert.equal(today(s),1);
 advanceCalendar(s,30*3600);
 assert.equal(dateLabel(today(validateCareer(s))),'01/02/2026');
 advanceCalendar(s,334*3600);
 assert.equal(dateLabel(today(s)),'01/01/2027');
});
test('overdue utilities block financing until paid and the down payment leaves the wallet',()=>{
 const s=profile();advanceCalendar(s,8*3600);
 const buy=()=>financePurchase(s,'home1',12000,4,x=>buyHome(x,1));
 assert.throws(buy,/vencidas/);
 transfer(s,6000);payBills(s,0);buy();
 assert.equal(s.money,3540);
 assert.deepEqual(quote(12000,4),{amount:288000,down:240000,total:1392000});
 assert.deepEqual(quote(12000,8),{amount:168000,down:240000,total:1584000});
 assert.deepEqual(quote(12000,12),{amount:128000,down:240000,total:1776000});
 assert.deepEqual(s.finance!.loans.home1,{amount:288000,left:4,due:15});
 assert.throws(()=>transfer(s,-1),/insuficiente/);
 assert.throws(()=>transfer(s,354001),/insuficiente/);
});
test('coverage rounds half cents consistently and expires after seven days',()=>{
 const s=profile();transfer(s,12000);insure(s,'pop');
 assert.equal(repairCost(s,'pop',2.01),1.01);
 advanceCalendar(s,7*3600);
 assert.equal(repairCost(s,'pop',2.01),2.01);
});
