import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MotocrossLap,motocrossGates,motocrossStart} from '../src/motocross-lap';
import {interior} from '../src/map-layout';
import {factory,type Career} from '../src/career';
import {enterMotocross,finishMotocross,raceFee,recordMotocrossLap,soloRaceResult} from '../src/motocross';
import {isMotocrossSunday,leaderboard,sundayRiders} from '../src/motocross-results.mjs';
import {dateOf} from '../src/finance';
import {validateProgress} from '../src/save-schema';

const [out,back]=['motocross-ida','motocross-volta'].map(id=>interior.roads.find(track=>track.id===id)!);
const route=[...out.points,...back.points.slice(1)];

function rideLap(cut=false,reverse=false){
 const timing=new MotocrossLap();
 const complete=[...route,...route.slice(1,20)];
 if(reverse)complete.reverse();
 let ms=0,completed:number|undefined;
 const sample=(p:{x:number;z:number})=>{completed=timing.sample(p,ms)??completed};
 sample(complete[0]);
 complete.slice(1).forEach((target,i)=>{
  if(cut&&i>140&&i<185)return;
  const origin=complete[cut&&i===185?140:i];
  const distance=Math.hypot(target.x-origin.x,target.z-origin.z);
  const steps=Math.max(1,Math.ceil(distance));
  for(let step=1;step<=steps;step++){
   const t=step/steps;
   ms+=distance/steps/16*1000;
   sample({x:origin.x+(target.x-origin.x)*t,z:origin.z+(target.z-origin.z)*t});
  }
 });
 return completed;
}

test('the original trails form a timed lap and reject a corner cut, teleport and reverse run',()=>{
 assert.ok(motocrossGates.length>175);
 const time=rideLap();
 assert.ok(time&&time>190000&&time<197000,String(time));
 assert.equal(rideLap(true),undefined);
 assert.equal(rideLap(false,true),undefined);
 const lap=new MotocrossLap();
 lap.sample({x:motocrossStart.x-motocrossStart.dx,z:motocrossStart.z-motocrossStart.dz},0);
 lap.sample({x:motocrossStart.x+motocrossStart.dx,z:motocrossStart.z+motocrossStart.dz},120);
 assert.equal(lap.active,true);
 assert.equal(lap.sample(motocrossGates[80],250),undefined);
 assert.equal(lap.active,false);
});

test('six local riders vary by Sunday with the same seeded times for each player',()=>{
 assert.equal(dateOf(3).getUTCDay(),0);
 assert.ok(isMotocrossSunday(3)&&isMotocrossSunday(10)&&!isMotocrossSunday(4));
 assert.equal(sundayRiders(3).length,6);
 assert.deepEqual(leaderboard(3),leaderboard(3));
 assert.notDeepEqual(leaderboard(3),leaderboard(10));
 assert.ok(sundayRiders(3).every((r,i)=>Math.abs(r.ms-sundayRiders(10)[i].ms)<=6000));
 const board=leaderboard(3,[{id:'rider:one',name:'Ana',ms:111950},{id:'rider:two',name:'Beto',ms:144000}]);
 assert.equal(board[0].name,'Ana');
 assert.equal(board[1].ms,112110);
 assert.ok(board.findIndex(r=>r.name==='Beto')>1);
 assert.equal(leaderboard(3,[],1)[0].ms,172110);
});

test('the first entry is free, only the best lap counts, and the prize survives reload without paying twice',()=>{
 const career:Career={money:100,owned:['pop'],garage:{pop:factory()},pet:true,job:null,cooldowns:[]};
 const sunday={day:3};
 enterMotocross(career,sunday);
 assert.equal(career.money,100);
 assert.ok(recordMotocrossLap(career,sunday,194000));
 assert.ok(!recordMotocrossLap(career,sunday,210000));
 assert.ok(recordMotocrossLap(career,sunday,111950));
 const result=soloRaceResult(career.motocross!.entry!);
 assert.equal(result.rank,1);
 assert.equal(finishMotocross(career,sunday,result),800);
 const restored=validateProgress({career}).career as Career;
 assert.equal(restored.money,900);
 assert.equal(restored.motocross?.trophy,true);
 assert.equal(finishMotocross(restored,sunday,result),0);
 assert.throws(()=>enterMotocross(restored,sunday));
 assert.equal(raceFee(restored.motocross),50);
 enterMotocross(restored,{day:10});
 assert.equal(restored.money,850);
 assert.equal(validateProgress({career:{money:100}}).career.motocross,undefined);
});
