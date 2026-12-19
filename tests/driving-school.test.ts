import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DrivingTest,cones,gates,school,lane,schoolDoor,atSchoolDoor} from '../src/driving-school';
import {schoolRide,markSchoolBike,schoolYellow} from '../src/school-bike';
import {createBike,disposeBike} from '../src/vehicle-models';
import {Mesh} from 'three';
import {license,passExam,recordPoints,plate} from '../src/license';
import {LocalProgressStore,decodeSave} from '../src/save-store';
import {advanceCalendar,initial} from '../src/finance';
import {surface,contactSurface} from '../src/terrain';
import {acceptJob,type Career,type Job} from '../src/career';
import {vehicles} from '../src/vehicles';

const fresh=()=>new LocalProgressStore({getItem:()=>null,setItem:()=>{}}).read();
test('DETRAN lends an independent yellow CG at the start only from the office door',()=>{
 assert.ok(atSchoolDoor(schoolDoor));
 assert.ok(!atSchoolDoor(school));
 assert.ok(!atSchoolDoor(gates[0]));
 const ride=schoolRide();
 assert.equal(ride.spec.id,'cg150');
 assert.equal(ride.x,school.x);
 assert.equal(ride.z,school.z);
 assert.equal(ride.heading,0);
 assert.ok(ride.engine.running);
 assert.equal(new DrivingTest('Treino').step(ride,1/60,false),undefined);
 ride.equipment.motor=0;
 assert.equal(schoolRide().equipment.motor,100);
 const bike=createBike('cg150');
 try{
  markSchoolBike(bike);
  assert.equal('#'+bike.paintMaterials[0].color.getHexString(),schoolYellow);
  const labels=bike.root.getObjectsByProperty('name','DETRAN');
  assert.equal(labels.length,2);
  labels.forEach((label,i)=>{
   assert.ok(label instanceof Mesh);
   const p=label.geometry.attributes.position;
   assert.ok(p.count>6);
   for(let j=0;j<p.count;j++)assert.ok(p.getX(j)*(i?1:-1)>.09);
  });
 }finally{disposeBike(bike)}
});

test('all riders start unlicensed, only new approvals survive reload',()=>{
 const profile=fresh(),s=profile.data.career as Career;
 assert.equal(license(s).status,'Não habilitado');
 assert.throws(()=>acceptJob(s,{profession:'taxi'} as Job,'solo'),/CNH/);
 assert.throws(()=>passExam(s,'Primeira habilitação'));
 s.money=1000;passExam(s,'Treino');assert.equal(s.money,1000);
 passExam(s,'Primeira habilitação');
 assert.equal(s.money,200);assert.throws(()=>passExam(s,'Primeira habilitação'));
 assert.equal(license(decodeSave(JSON.stringify(profile))!.data.career).status,'Válida');
 delete s.finance;
 assert.equal(license(decodeSave(JSON.stringify(profile))!.data.career).status,'Não habilitado');
 s.finance={...initial(s),driver:{issued:1,points:12,until:0}};
 assert.equal(license(decodeSave(JSON.stringify(profile))!.data.career).status,'Não habilitado');
 const legacy=new LocalProgressStore({getItem:key=>key==='moto-trail-career-v2'?'{"money":123}':null,setItem:()=>{}}).read();
 assert.equal(license(legacy.data.career).status,'Não habilitado');
 assert.equal(legacy.data.career.money,123);
 assert.equal(new Set(vehicles.map(v=>plate(profile.progressId,v.id))).size,vehicles.length);
});
test('40 points suspend for seven days, recycling ends suspension early',()=>{
 const s=fresh().data.career as Career;
 const f=s.finance=initial(s);
 s.money=800;passExam(s,'Primeira habilitação');
 function add(speed:number){recordPoints(s,{time:f.time,limit:40,speed,bike:'pop',mobile:false,road:'São Bento'})}
 for(let i=0;i<5;i++)add(80);
 assert.equal(license(s).points,35);
 assert.throws(()=>passExam(s,'Reciclagem'));
 add(60);assert.equal(license(s).status,'Suspensa');
 advanceCalendar(s,6*3600);assert.equal(license(s).status,'Suspensa');
 advanceCalendar(s,3600);assert.equal(license(s).status,'Válida');assert.equal(license(s).points,0);
 for(let i=0;i<6;i++)add(80);
 assert.equal(license(s).status,'Suspensa');
 passExam(s,'Reciclagem');assert.equal(license(s).points,0);
 assert.equal(license(s).status,'Válida');
});
test('continuous slalom, figure eight, board and full stop on asphalt',()=>{
 const test=new DrivingTest('Treino');
 let p=school;
 for(const [index,g] of gates.entries()){
  assert.equal(surface(g.x,g.z),'asfalto');assert.equal(contactSurface(g.x,g.z),'asfalto');
  if(g.signal)test.signal=g.signal;
  const n=Math.ceil(Math.hypot(g.x-p.x,g.z-p.z)*12);
  for(let i=1;i<=n;i++){
   const x=p.x+(g.x-p.x)*i/n,z=p.z+(g.z-p.z)*i/n;
   assert.equal(test.step({x,z,speed:5},1/60,false),undefined);
  }
  assert.equal(test.index,Math.min(index+1,gates.length-1));
  p={...school,...g};
 }
 for(let i=0;i<119;i++)assert.equal(test.step({...p,speed:0},1/60,true),undefined);
 assert.equal(test.step({...p,speed:0},.1,true),'ok');
});
test('course rejects speeding, cone hits, wrong signals, missed plank and leaving',()=>{
 const t=new DrivingTest('Treino');
 const move=(p:{x:number;z:number},speed=3)=>t.step({...p,speed},1/60,false);
 assert.match(move(school,8)!,/25/);
 assert.match(move(cones[0])!,/cone/);
 assert.match(move(lane(90,15))!,/pista/);
 t.index=gates.findIndex(g=>g.signal);assert.match(move(t.gate)!,/sinalizar/);
 t.index=gates.length-5;assert.match(move(lane(3,86))!,/prancha/);
});
