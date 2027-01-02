import events from './road-event-config.json';
import type {VehicleId} from './vehicles';

export const adventure={
 cargo:{density:1,baseKg:2,boxKg:12,inertia:3.6,braking:2.4,steering:1.6},
 suspension:{
  original:{travel:1,frequency:1,road:1,dirt:1},
  trail:{travel:1.15,frequency:.87,road:.94,dirt:1.09},
  road:{travel:.88,frequency:1.16,road:1.05,dirt:.93}
 },
 camTorqueGain:1.20,
 brakeGain:1.16,
 market:{interval:30*60_000,count:3,minKm:1400,maxKm:52000,minCondition:45,maxCondition:94,baseFraction:.43,conditionPremium:.38,mileageDiscount:.10},
 trips:{radius:18,perKm:5,perStop:3},
 events
} as const;
export const parts={
 sport:{slot:'damper',label:'Amortecedor esportivo',price:80,detail:'Acelera a recuperação do guidão após impactos.'},
 reinforced:{slot:'damper',label:'Amortecedor reforçado',price:110,detail:'Maior amortecimento das oscilações em trechos irregulares.'},
 short:{slot:'gearing',label:'Relação curta',price:80,detail:'Mais força na roda e RPM mais alto. Menor final teórica.'},
 long:{slot:'gearing',label:'Relação longa',price:80,detail:'Menos RPM em cruzeiro. Retomadas e subidas mais lentas.'},
 xlong:{slot:'gearing',label:'Relação extra longa',price:110,detail:'Maior potencial de final e cruzeiro descansado. Retomadas e subidas bem mais lentas.'},
 trail:{slot:'suspension',label:'Suspensão de trilha',price:110,detail:'Mais curso e controle na terra. Direção menos precisa no asfalto.'},
 road:{slot:'suspension',label:'Suspensão de estrada',price:110,detail:'Resposta firme no asfalto. Menos curso na terra.'},
 cam:{slot:'engine',label:'Comando',price:140,detail:'Aumenta a potência do motor em 20%.'},
 improved:{slot:'brakes',label:'Freios melhorados',price:95,detail:'Mais força de frenagem. O desgaste e a aderência continuam limitando a parada.'}
} as const;
export type Part=keyof typeof parts;
export type Slot=typeof parts[Part]['slot'];
export type Prep={damper?:'original'|'sport'|'reinforced';engine?:'original'|'cam';gearing:'original'|'short'|'long'|'xlong';suspension:'original'|'trail'|'road';brakes:'original'|'improved';bought:Part[]};
export const originalPrep=():Prep=>({engine:'original',gearing:'original',suspension:'original',brakes:'original',bought:[]});
// Multipliers of the final reduction. Smaller values trade wheel torque
// for road speed per revolution, without changing the engine curve.
const reductions:Record<VehicleId,Record<Prep['gearing'],number>>={
 sahara:     {short:1.0804,original:1,long:.9376,xlong:.8994},
 cg150:      {short:1.0807,original:1,long:.9070,xlong:.8484},
 pop:        {short:1.0809,original:1,long:.8336,xlong:.6800},
 cub:        {short:1.0154,original:1,long:.8580,xlong:.7870},
 urban:      {short:1.0805,original:1,long:.9214,xlong:.8680},
 caloi:      {short:1.0798,original:1,long:.8894,xlong:.8462},
 gsx750:     {short:1.0800,original:1,long:.9638,xlong:.9469},
 twister:    {short:1.0552,original:1,long:.9236,xlong:.8738},
 r1200gs:    {short:1.0771,original:1,long:.9397,xlong:.9105},
 xt660r:{short:1.08,original:1,long:.94,xlong:.91},saveiro:{short:1.08,original:1,long:.94,xlong:.91},tiger660:{short:1.08,original:1,long:.94,xlong:.91},tiger800:{short:1.08,original:1,long:.94,xlong:.91},africaTwin: {short:1.0809,original:1,long:.9532,xlong:.9197},
 yz450f:{short:1.0763,original:1,long:.9310,xlong:.8820},crf450r:{short:1.0763,original:1,long:.9310,xlong:.8820},ktm450:     {short:1.0763,original:1,long:.9310,xlong:.8820},
 harley:     {short:1.0800,original:1,long:.9470,xlong:.9133},
 xj6:        {short:1.0799,original:1,long:.9588,xlong:.9254},
 r15:        {short:1.0794,original:1,long:.9383,xlong:.8936},
 biz:        {short:1.0466,original:1,long:.8755,xlong:.7744}
};
export const gearingScale=(id:VehicleId,gearing:Prep['gearing'])=>reductions[id][gearing];
const priceFactor:Record<VehicleId,number>={gsx750:2.4,twister:1.6,xt660r:2,saveiro:2.5,tiger660:2.5,tiger800:2.5,africaTwin:2.9,r1200gs:3,pop:1,cub:1,urban:.85,caloi:.65,cg150:1.25,biz:1,r15:1.5,xj6:2.5,harley:2.5,yz450f:2,crf450r:2,ktm450:2,sahara:1.6};
export const retailPrice=(base:number)=>Math.round(base*118)/100;
export const workshopMultiplier=3.5;
export const prices={box:retailPrice(180*workshopMultiplier),paint:retailPrice(45),tyre:retailPrice(90*workshopMultiplier)};
export const partPrice=(id:VehicleId,part:Part)=>retailPrice(Math.round(parts[part].price*priceFactor[id])*workshopMultiplier);
