import type {Tyre} from './career';
import type {VehicleId} from './vehicles';

// Friction coefficients, additional rolling deceleration (m/s²), slip recovery (1/s).
export const surfaces={
 asfalto:{long:1.12,lat:.98,brake:.97,roll:0,recovery:9.5},
 paralelepipedo:{long:.88,lat:.88,brake:.9,roll:.025,recovery:8.2},
 terra:{long:1.0864,lat:.9506,brake:.9409,roll:.03,recovery:8.5},
 cascalho:{long:1.008,lat:.882,brake:.873,roll:.06,recovery:7},
 areia:{long:.896,lat:.784,brake:.7566,roll:.22,recovery:6},
 lama:{long:.8064,lat:.7056,brake:.7566,roll:.14,recovery:5.5},
 grama:{long:1.0304,lat:.9016,brake:.8924,roll:.06,recovery:7}
};
export type ContactSurface=keyof typeof surfaces;
const looseGround:Record<ContactSurface,number>={
 asfalto:0,paralelepipedo:0,terra:1,cascalho:1.3,areia:1.45,lama:1.6,grama:1.2,
};
// Long-travel trail bikes retain their grip deeper into the speed range. The
// second value shapes how quickly repeated impacts take grip away above it.
const looseGroundPace:Record<VehicleId,[startKmh:number,riseKmh:number]>={
 yz450f:[65,55],crf450r:[65,55],ktm450:[65,55],sahara:[50,67],xt660r:[58,51],saveiro:[55,70],tiger660:[72,38],tiger800:[74,36],africaTwin:[84,31],caloi:[25,120],
 pop:[25,100],biz:[25,83],cub:[25,88],urban:[25,95],cg150:[25,79],twister:[40,60],
 r1200gs:[68,40],xj6:[42,58],r15:[42,55],gsx750:[45,60],harley:[40,50], 
};
export function looseGroundLoad(surface:ContactSurface,id:VehicleId,speed:number,wetness:number,cargoRatio:number){
 const severity=looseGround[surface],speedKmh=Math.abs(speed)*3.6;
 const [start,rise]=looseGroundPace[id];
 if(!severity||speedKmh<=start)return 0;
 const pace=(speedKmh-start)/rise;
 const load=severity*pace**2*(1+.60*wetness)*(1+cargoRatio);
 return load/(1+load);
}
// Relative reduction at saturation. Dirt tends towards the existing mud
// coefficients without changing the dry surface ID used by the suspension.
const loss = {asfalto:.25,paralelepipedo:.31,terra:.43,cascalho:.23,areia:.06,lama:.04,grama:.3076923077};
export function rainGrip(surface:ContactSurface, wet:number){
 return 1-loss[surface]*wet;
}
export const touringAssist={transition:20,slipResponse:9,maxSlide:.23,countersteer:.42};
const stockTrail:ReadonlySet<VehicleId>=new Set(['xt660r','tiger800','sahara','africaTwin','r1200gs']);
const stockStreet:ReadonlySet<VehicleId>=new Set(['gsx750','r15','xj6','twister','harley']);
export function terrainTyre(id:VehicleId,fitted:Tyre):Tyre{
 if(fitted!=='original')return fitted;
 if((id==='ktm450'||id==='yz450f'||id==='crf450r'))return 'trilha';
 if(stockStreet.has(id))return 'pista';
 return 'original';
}
export class WheelContact{
 puddle=0;
 wetness=0;
 surface:ContactSurface='asfalto';
 longitudinalGrip=surfaces.asfalto.long;lateralGrip=surfaces.asfalto.lat;rollingResistance=0;
 looseLoad=0;
 get looseDeceleration(){return 2.6*this.looseLoad+2.2*this.looseLoad**2}
 get brakeContact(){return 1-.05*this.looseLoad}
 tireGripMultiplier=1;
 get state(){const slip=Math.max(Math.abs(this.slipRatio),Math.abs(this.lateralSlip));return slip>.5?'HIGH SLIP':slip>.12?'SLIP':'GRIP'}
 slipRatio=0;lateralSlip=0;forceScale=1;normalLoad=0;
 update(dt:number,surface:ContactSurface,tyre:Tyre,health:number,load:number,longForce:number,sideForce:number,speed:number,looseLoad=0,model?:VehicleId){
  this.surface=surface;this.normalLoad=load;
  const p=surfaces[surface],blend=1-Math.exp(-dt*touringAssist.transition);
  const paved=surface==='asfalto'||surface==='paralelepipedo';
  const fitted=model?terrainTyre(model,tyre):tyre;
  const tread=paved?(fitted==='trilha'?.98-.08*this.wetness:tyre==='pista'?1.03+.025*this.wetness:1):
   fitted==='trilha'?1.45:fitted==='pista'?(tyre==='original'?.97:.95):model&&tyre==='original'&&stockTrail.has(model)?1.15:1;
  const tyreCompliance=tread; // Tread reduces sinkage in loose soil.
  this.tireGripMultiplier=tread;
  this.looseLoad+=(Math.min(1,looseLoad/tyreCompliance)-this.looseLoad)*blend;
  const grip=rainGrip(surface,this.wetness)*(1-.05*this.looseLoad)*(surface==='terra'?1-.075*this.puddle:1);
  const wornGrip=1-(1-health)*(paved?.10*this.wetness:.25+.21*this.wetness);
  this.longitudinalGrip+=(p.long*grip*tread*wornGrip*(.70+.30*health)-this.longitudinalGrip)*blend;
  const lateralGain=1.12;
  this.lateralGrip+=(p.lat*grip*tread*health*wornGrip*lateralGain-this.lateralGrip)*blend;
  const roll=surface==='terra'?p.roll+(surfaces.lama.roll-p.roll)*this.wetness:p.roll;
  this.rollingResistance+=(roll/tyreCompliance-this.rollingResistance)*blend;
  const longitudinal=longForce/Math.max(1,load*this.longitudinalGrip);
  const lateral=sideForce/Math.max(1,load*this.lateralGrip);
  const demand=Math.hypot(longitudinal,lateral);
  // Smooth saturation of the combined contact forces near the friction limit.
  this.forceScale=1/Math.pow(1+demand**6,1/6);
  const lost=1-this.forceScale;
  const recovery=p.recovery*1.35*(surface==='asfalto'?grip:1);
  const relax=(old:number,target:number)=>old+(target-old)*(1-Math.exp(-dt*(Math.abs(target)>Math.abs(old)?touringAssist.slipResponse*1.18:recovery)));
  this.slipRatio=relax(this.slipRatio,Math.tanh(longitudinal)*lost);
  this.lateralSlip=relax(this.lateralSlip,Math.tanh(lateral)*lost*Math.min(1,Math.abs(speed)/4));
 }
}
