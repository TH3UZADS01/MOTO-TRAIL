import type {VehicleId,VehicleSpec} from './vehicles';
import type {ContactSurface} from './traction';

// Short irregularities below the resolution of the terrain mesh, in metres.
// Both tyres read the same patch of ground, including when retracing a path.
const roughness:Record<ContactSurface,number>={
 asfalto:0,paralelepipedo:0,terra:.012,cascalho:.014,grama:.010,areia:.007,lama:.009
};
export function trailRelief(surface:ContactSurface,x:number,z:number){
 const amplitude=roughness[surface];
 if(!amplitude)return 0;
 return amplitude*(.48*Math.sin(2.3*x+1.7*z)+.32*Math.sin(3.1*z-1.2*x)+.20*Math.sin(4.2*x-3.6*z));
}

// Available compression from normal ride height, in metres.
const travel:Record<VehicleId,number>={gsx750:.065,twister:.075,xt660r:.13,saveiro:.075,tiger660:.075,tiger800:.125,africaTwin:.135,r1200gs:.12,biz:.062,r15:.069,xj6:.073,harley:.06,yz450f:.155,crf450r:.155,ktm450:.15,sahara:.135,cg150:.083,pop:.063,cub:.06,urban:.052,caloi:.047};
// Effective clearance in metres, including vulnerable exhaust and fairings.
const clearance:Record<VehicleId,number>={
 harley:.10,gsx750:.13,r15:.15,twister:.16,xj6:.14,caloi:.17,pop:.17,biz:.16,cub:.16,urban:.16,
 cg150:.19,xt660r:.25,saveiro:.15,tiger660:.15,tiger800:.23,africaTwin:.25,r1200gs:.21,sahara:.26,yz450f:.334,crf450r:.334,ktm450:.34,
};
export function underbodyStrike(id:VehicleId,surface:ContactSurface,travel:number,relief:number,speed:number){
 if(surface!=='terra'&&surface!=='cascalho')return 0;
 const ridge=Math.abs(relief)*(surface==='cascalho'?4:3);
 return Math.min(1,Math.max(0,(ridge+travel-clearance[id])/.06))*Math.min(1,speed/12);
}
// Fraction of normal force lost over successive washboard crests.
export function unload(surface:ContactSurface,id:VehicleId,x:number,z:number,speed:number,scale:number){
 if(surface!=='terra'&&surface!=='cascalho'&&surface!=='grama')return 0;
 const crest=Math.max(0,trailRelief(surface,x,z)/roughness[surface]);
 const stroke=travel[id]*scale;
 return Math.min(1,crest**3*roughness[surface]/stroke*(speed/22)**2);
}
// Dynamic travel per unit of weight moved between axles (fraction of total weight).
export const loadTuning={gravity:9.81,response:9,frontTravel:1.35,rearTravel:1.05,steeringFeedback:.14};
class Axle {
 compression=0;
 normalLoad=0; // Newtons
 relief=0;
 private transmitted=0;
 private limit=0;
 get availableTravel(){return this.limit}
 // Short, fast bumps use the travel left after braking, cargo and landings.
 get travel(){return Math.max(-this.limit*.55,Math.min(this.limit,this.compression+this.relief-this.transmitted))}
 private velocity=0;
 private previousHeight?:number;
 reset(){this.normalLoad=0;this.compression=0;this.velocity=0;this.previousHeight=undefined;this.relief=this.transmitted=0}
 // The tyre has stopped descending. The sprung mass keeps moving into
 // the damper, so compression builds over time instead of snapping to it.
 absorbLanding(impactSpeed:number){
  if(impactSpeed>0)this.velocity=Math.min(this.velocity,-impactSpeed*.62);
 }
 step(dt:number,height:number,target:number,limit:number,frequency:number,climb:number,contact:boolean,relief:number){
  this.limit=limit;
  const change=contact&&this.previousHeight!==undefined?height-this.previousHeight-climb:0;
  this.previousHeight=contact?height:undefined;
  if(!contact)target=-limit*.55;
  // The tyre follows the surface quickly. Only the slower part of that
  // displacement reaches the sprung mass. Never excite an unloaded wheel.
  if(!contact||Math.abs(change)>.45)this.relief=this.transmitted=0;
  else{
   this.relief+=(relief-this.relief)*(1-Math.exp(-85*dt));
   this.transmitted+=(this.relief-this.transmitted)*(1-Math.exp(-frequency*.65*dt));
  }
  if(Math.abs(change)>.45){this.velocity=0;this.compression=0;return}
  const groundVelocity=change/dt,steps=Math.ceil(dt*120),h=dt/steps;
  for(let i=0;i<steps;i++){
   const relative=groundVelocity-this.velocity;
   const damping=relative>0?.58:.78;
   this.velocity+=(frequency*frequency*(this.compression-target)+2*damping*frequency*relative)*h;
   const next=this.compression+(groundVelocity-this.velocity)*h;
   this.compression=Math.max(-limit*.55,Math.min(limit,next));
   if(next!==this.compression)this.velocity=groundVelocity;
  }
 }
}
export class Suspension {
 readonly front=new Axle();
 readonly rear=new Axle();
 acceleration=0;
 transfer=0; // Positive shifts weight rearwards.
 loadShift=0; // Transfer as a fraction of total normal load.
 resetLoads(){this.acceleration=this.transfer=this.loadShift=this.front.normalLoad=this.rear.normalLoad=0}
 reset(){this.resetLoads();this.front.reset();this.rear.reset()}
 absorbLanding(frontImpact:number,rearImpact:number){
  this.front.absorbLanding(frontImpact);
  this.rear.absorbLanding(rearImpact);
 }
 step(dt:number,spec:VehicleSpec,frontHeight:number,rearHeight:number,acceleration:number,cargo:number,lift:number,travelScale=1,frequencyScale=1,pitch=0,riderRise=0,climb=0,frontContact=true,rearContact=true,frontRelief=0,rearRelief=0){
  if(dt<=0)return;
  const limit=travel[spec.id]*travelScale,frequency=(spec.id==='sahara'||(spec.id==='ktm450'||spec.id==='yz450f'||spec.id==='crf450r')?12:15)*frequencyScale;
  const tractive=acceleration+loadTuning.gravity*Math.sin(pitch);
  const airborne=Math.min(1,lift/.20);
  const mass=(spec.mass??100)+spec.riderMass+cargo;
  const weight=mass*loadTuning.gravity*Math.cos(pitch);
  const frontBias=spec.centerOfMassRearDistance/spec.wheelbase;
  this.acceleration=acceleration;
  // On a slope, subtract gravitational acceleration along the road from measured acceleration.
  const wanted=mass*tractive*(spec.centerOfMassHeight+riderRise*spec.riderMass/mass*.45)/spec.wheelbase;
  const bounded=Math.max(-(1-frontBias)*weight,Math.min(frontBias*weight,wanted));
  this.transfer+=(bounded-this.transfer)*(1-Math.exp(-dt*loadTuning.response));
  this.front.normalLoad=Math.max(0,Math.min(weight,weight*frontBias-this.transfer))*(1-airborne);
  this.rear.normalLoad=weight-this.front.normalLoad;
  if(!frontContact||!rearContact){
   this.front.normalLoad=frontContact?weight:0;
   this.rear.normalLoad=rearContact?weight:0;
  }
  this.loadShift=frontBias-this.front.normalLoad/weight;
  // The static load multiplied and divided by weight can drift by one ULP.
  if(Math.abs(this.loadShift)<Number.EPSILON)this.loadShift=0;
  const massFrequency=frequency*Math.sqrt(175/mass);
  this.front.step(dt,frontHeight,-limit*loadTuning.frontTravel*this.loadShift,limit,massFrequency,climb,frontContact,frontRelief);
  this.rear.step(dt,rearHeight,limit*(loadTuning.rearTravel*this.loadShift+.012*cargo),limit,massFrequency*.93,climb,rearContact,rearRelief);
 }
}
