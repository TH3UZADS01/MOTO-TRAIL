import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gearingScale,originalPrep,type Prep} from '../src/adventure-tuning';
import {Ride} from '../src/riding';
import {vehicles,type VehicleId,type VehicleSpec} from '../src/vehicles';

const setups=['short','original','long','xlong'] as const;
type Setup=Prep['gearing'];
const targets:Record<VehicleId,[number,number,number,number]>={
 sahara:[143.2,154.7,165,172],cg150:[121.7,131.4,145,155],pop:[88.7,95.8,115,132],
 cub:[125.5,126.4,131.1,131.4],urban:[106.5,115.1,124.9,132.6],caloi:[60.2,65,73.1,76.8],
 gsx750:[277,299,310,316],twister:[138.3,145.2,158,167],r1200gs:[190.2,205.1,218,225],
 xt660r:[162,175,186,192],saveiro:[170,176,179,180],tiger660:[195,211,224,232],tiger800:[195,211,224,232],africaTwin:[194,209.7,220,228],yz450f:[139,150,161,170],crf450r:[139,150,161,170],ktm450:[155.7,167.9,180,190],harley:[166.6,178.8,190,197],
 xj6:[197.1,211.6,222,230],r15:[139.1,150.1,160,168],biz:[96.2,100.6,115,130]
};

// Stock, flat, dry, no payload or wind. Reuse one patch of asphalt without
// resetting drivetrain, suspension, wheel slip or steering oscillations.
function bike(spec:VehicleSpec,gearing:Setup,grade=0){
 const r=new Ride((_x,z)=>grade*z);
 r.spec=spec;
 r.sampleContact=()=> 'asfalto';
 r.x=-310;
 r.z=r.heading=0;
 r.contact();
 r.equipment.prep={...originalPrep(),gearing};
 return r;
}
const dt=1/60;
function tick(r:Ride,auto:boolean,tuck=1){
 r.x=-310;
 r.z=r.heading=0;
 r.step(dt,1,0,0,[],false,tuck,auto);
}

function measure(spec:VehicleSpec,setup:Setup,tuck=1,grade=0){
 const r=bike(spec,setup,grade);
 const theory=(spec.topGearLimitRpm??spec.redlineRpm)*2*Math.PI*spec.wheelRadius*3.6/
   (60*spec.gearRatios[spec.gears-1]*spec.finalDrive*gearingScale(spec.id,setup));
 let peak=0,elapsed=0,time20=0,firstCut=0,reason='timeout',wobble=0,lift=0;
 const times=[0,0,0],shifts=[r.gear];
 let min=Infinity,max=-Infinity;
 for(let frame=1;frame<=300*60;frame++){
  tick(r,true,tuck);
  elapsed=frame*dt;
  const speed=r.speed*3.6;
  if(!time20&&speed>=20)time20=elapsed;
  peak=Math.max(peak,speed);
  wobble=Math.max(wobble,Math.abs(r.instability.physicalAngle));
  lift=Math.max(lift,r.wheelie);
  if(r.gear!==shifts.at(-1))shifts.push(r.gear);
  [40,60,100].forEach((v,i)=>{if(!times[i]&&speed>=v)times[i]=elapsed});
  if(r.fallen){reason='queda';break}
  if(r.gear===spec.gears&&r.engine.limiting&&r.engine.cutting){
   if(!firstCut)firstCut=elapsed;
   if(spec.id!=='cub'){reason='corte';break}
  }
  min=Math.min(min,speed);
  max=Math.max(max,speed);
  if(frame%300===0){
   // A pulsed limiter settles into a small speed band.
   if(firstCut&&elapsed-firstCut>=5&&max-min<.35){reason='corte';break}
   if(!firstCut&&r.gear===spec.gears&&max-min<.01){reason='estável';break}
   min=Infinity;
   max=-Infinity;
  }
 }
 return {peak,theory,elapsed,time20,firstCut,reason,wobble,lift,fallen:r.fallen,gear:r.gear,rpm:r.engine.rpm,times,shifts};
}

for(const spec of vehicles){
 const rows=setups.map((setup,i)=>{
  const label=spec.id+' / '+setup;
  const target=targets[spec.id][i];
  const row=measure(spec,setup);
  const {peak,theory,elapsed,reason,wobble,lift,fallen,gear,rpm,times,shifts}=row;
  console.log(label,'km/h',peak.toFixed(2),'meta',target,'delta',(peak-target).toFixed(2),
    'teórica',theory.toFixed(2),'rpm',Math.round(rpm),'marcha',gear,'s',elapsed.toFixed(2),reason,
    'queda',fallen,'oscilação rad',wobble.toFixed(5),'empinada rad',lift.toFixed(3),
    '0–40/60/100 s',times.map(t=>t?t.toFixed(2):'-').join('/'));
  test(label+' | velocidade terminal',()=>{
   assert.ok(['corte','estável'].includes(reason),reason);
   assert.ok(Math.abs(peak-target)<=3,label+' '+peak+' vs '+target);
   if(spec.id==='pop'&&setup==='xlong')assert.ok(peak>130);
   if(spec.id==='sahara')assert.ok(peak<180);
  });
  test(label+' | estabilidade',()=>{
   assert.ok(!fallen&&wobble<.02&&lift<.2,JSON.stringify(row));
  });
  test(label+' | automático',()=>{
   assert.deepEqual(shifts,Array.from({length:spec.gears},(_,i)=>i+1));
  });
  test(label+' | corte pulsado em sobre-rotação sem travar a velocidade',()=>{
   const r=bike(spec,setup);
   r.gear=spec.gears;
   let cuts=0,reopened=false;
   for(let frame=0;frame<120;frame++){
    r.speed=theory*1.02/3.6;
    tick(r,false);
    assert.ok(r.speed*3.6>theory);
    if(r.engine.cutting)cuts++;
    else if(cuts)reopened=true;
   }
   assert.ok(Math.abs(r.topSpeed*3.6-theory)<1e-8);
   assert.ok(cuts>=6&&reopened,cuts+' cortes');
  });
  return row;
 });

 test(spec.id+' | aceleração e escalonamento',()=>{
  const [short,stock,long,extra]=rows;
  if(spec.id==='cub'){
   assert.ok(short.theory<stock.theory&&stock.theory<long.theory&&long.theory<extra.theory);
   assert.equal(short.reason,'corte');
   assert.ok(short.peak>=125&&short.peak<=126);
   assert.ok([stock,long,extra].every(row=>row.reason==='estável'&&row.rpm<spec.redlineRpm));
   assert.ok(short.peak<stock.peak&&stock.peak<long.peak&&long.peak>130&&extra.peak>long.peak);
   assert.ok(extra.elapsed>=long.elapsed+15);
   for(const i of [0,1])assert.ok(short.times[i]<stock.times[i]&&stock.times[i]<long.times[i]&&long.times[i]<extra.times[i]);
  }else assert.ok(short.peak<stock.peak&&stock.peak<long.peak&&long.peak<extra.peak);
  // Compare launches before the first shift. The short R15 shifts just below 40 km/h.
  assert.ok(short.time20>0&&short.time20<=stock.time20&&stock.time20<=long.time20&&long.time20<=extra.time20);
  assert.ok(extra.elapsed>stock.elapsed);
  baseline[spec.id].forEach((seconds,i)=>{
   if(seconds)assert.ok(stock.times[i]>0&&Math.abs(stock.times[i]-seconds)<.1,stock.times.join('/'));
   else assert.equal(stock.times[i],0);
  });
 });

 test(spec.id+' | retomada em última e rampa de 5%',()=>{
  for(const [fraction,grade] of [[.38,0],[.58,0],[.45,.05]]){
   const start=rows[1].theory/3.6*fraction;
   const gains=setups.map(setup=>{
    const r=bike(spec,setup,grade);
    r.gear=spec.gears;
    r.speed=start;
    for(let i=0;i<60;i++)r.step(dt,1,0,0,[],false,1,false);
    assert.ok(!r.fallen&&r.gear===spec.gears);
    return (r.speed-start)*3.6;
   });
   console.log(spec.id,'retomada 1s',Math.round(start*3.6),'km/h',grade*100+'%',gains.map(v=>v.toFixed(2)).join('/'));
   assert.ok(gains.every((v,i)=>!i||v<gains[i-1]),gains.join('/'));
  }
 });

 test(spec.id+' | força por redução, baixa rotação e troca manual',()=>{
  const forces=setups.map(setup=>{
   const r=bike(spec,setup);
   tick(r,false);
   const e=r.engine;
   e.rpm=spec.peakPowerRpm;
   e.clutch=1;
   const speed=e.speedAtRpm(e.rpm,spec,1);
   const force=e.wheelForce(spec,speed);
   assert.ok(Math.abs(force-e.torqueAtRpm(e.rpm,spec)*e.getTotalRatio(spec,1)/spec.wheelRadius)<1e-6);
   if(spec.gears>1){
    const threshold=spec.gearMinSpeedKmh[1]/3.6/gearingScale(spec.id,setup);
    assert.equal(e.gearLugFactor(threshold*1.01,spec,2),1);
    assert.ok(e.gearLugFactor(threshold*.7,spec,2)<1);
    r.speed=speed;
    assert.ok(e.requestShift(1,speed,spec,r.topSpeed));
    tick(r,false);
    assert.equal(r.gear,2);
   }
   return force;
  });
  assert.ok(forces.every((v,i)=>!i||v<forces[i-1]));
 });
}

// Reference run with progressive take-up and clutch disengagement on shifts, seconds to 40/60/100.
// Zero denotes a milestone outside the reach of the stock transmission.
const baseline:Record<VehicleId,number[]>={
 sahara:[1.68,2.95,6.87],cg150:[2.42,4.33,10.57],pop:[3.70,7.25,0],
 cub:[3.15,5.75,16.07],urban:[3.08,5.37,13.52],caloi:[6.88,10.87,0],
 gsx750:[1.37,1.98,3.22],twister:[1.87,3.15,6.95],r1200gs:[1.33,1.92,3.30],
 xt660r:[1.22,2.02,4.15],saveiro:[2.42,4.43,10.58],tiger660:[1.35,1.88,3.42],
 tiger800:[1.48,2.18,3.58],africaTwin:[1.25,1.78,3.18],yz450f:[1.28,1.83,3.48],
 crf450r:[1.27,1.80,3.37],ktm450:[1.25,1.98,3.93],harley:[1.38,2.03,4.33],
 xj6:[2.23,3.12,5.42],r15:[1.67,2.87,6.45],biz:[2.90,5.10,14.47]
};

test('Super Cub C125 | corte nas três primeiras e quarta limitada pelo arrasto no plano',()=>{
 const spec=vehicles.find(v=>v.id==='cub')!;
 const r=bike(spec,'original');
 for(const [index,target] of [47,76,102,127.4].entries()){
  const gear=index+1;
  assert.ok(Math.abs(r.engine.speedAtRedline(spec,gear)*3.6-target)<.5);
  if(gear===4)break;
  r.gear=gear;
  for(let frame=0;frame<60*60;frame++){
   tick(r,false,0);
   if(r.engine.cutting)break;
  }
  assert.ok(r.engine.cutting&&Math.abs(r.speed*3.6-target)<.5,'marcha '+gear);
 }
 for(const tuck of [0,1]){
  const row=measure(spec,'original',tuck);
  assert.equal(row.reason,'estável');
  assert.deepEqual(row.shifts,[1,2,3,4]);
  assert.ok(row.peak<row.theory&&row.rpm<spec.redlineRpm,JSON.stringify(row));
 }
});

test('Super Cub C125 | original corta em quarta na descida ou com alívio de arrasto',()=>{
 const spec=vehicles.find(v=>v.id==='cub')!;
 // Model a wake by reducing aerodynamic drag for this run.
 const downhill=measure(spec,'original',1,-.03);
 const wake=measure({...spec,aerodynamicDrag:spec.aerodynamicDrag*.90},'original');
 for(const [label,row] of [['descida de 3%',downhill],['vácuo simulado',wake]] as const){
  console.log('cub / original',label,'primeiro corte',row.firstCut.toFixed(2),'s, pico',row.peak.toFixed(2),'km/h');
  assert.ok(!row.fallen&&row.gear===4&&row.firstCut>0&&row.peak>=row.theory,JSON.stringify(row));
 }
});

test('GSX-R 750 | escala as seis marchas em cada relação final',()=>{
 const spec=vehicles.find(v=>v.id==='gsx750')!;
 const stock=[133,181,217,247,275,299];
 const ratios=[2.79,2.05,1.71,1.50,1.35,1.20];
 for(const setup of setups){
  const r=bike(spec,setup);
  tick(r,false);
  const scale=gearingScale(spec.id,setup);
  for(let gear=1;gear<=6;gear++){
   const expected=stock[gear-1]/scale;
   assert.ok(Math.abs(r.engine.speedAtRedline(spec,gear)*3.6-expected)<.5,setup+' '+gear);
   if(gear===6)continue;
   for(const rpm of [7000,13500,14000]){
    const speed=r.engine.speedAtRpm(rpm,spec,gear);
    const after=r.engine.wheelRpmFromSpeed(speed,spec,gear+1);
    assert.ok(Math.abs(after-rpm*ratios[gear]/ratios[gear-1])<.01,setup+' '+gear+' '+rpm);
   }
  }
 }
});

test('GSX-R 750 | original chega a 299 reais e no painel sem preparação ou vácuo',()=>{
 const spec=vehicles.find(v=>v.id==='gsx750')!;
 for(const tuck of [0,1]){
  const result=measure(spec,'original',tuck);
  assert.deepEqual(result.shifts,[1,2,3,4,5,6]);
  assert.ok(result.peak>=299&&Math.round(result.peak)===299,JSON.stringify(result));
 }
});

test('Africa Twin | curta com postura neutra sem capotar',()=>{
 const row=measure(vehicles.find(v=>v.id==='africaTwin')!,'short',0);
 assert.ok(!row.fallen&&row.lift<Math.PI/4&&row.gear===6&&row.reason==='corte',JSON.stringify(row));
});
