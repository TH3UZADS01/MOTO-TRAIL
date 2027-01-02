import {getVehicle,vehicles,economySpeed,type VehicleId} from './vehicles';
import type {Career,openCareer} from './career';

export const GAS_PRICE=7;
export const RESERVE_RATIO=0.2;
export const fuelCents=(liters:number)=>Math.max(0,Math.ceil(liters*GAS_PRICE*100-1e-8));
export const formatLiters=(liters:number)=>liters.toFixed(2).replace('.',',')+' L';
export function pumpCents(input:string){
 const value=input.trim();
 return /^\d+(?:[.,]\d{1,2})?$/.test(value)?Math.round(Number(value.replace(',','.'))*100):0;
}
export function pumpQuote(space:number,wallet:number,cents:number){
 const fullCents=fuelCents(space);
 const limit=Math.min(fullCents,Math.max(0,Math.round(wallet*100)));
 const valid=Number.isSafeInteger(cents)&&cents>0&&cents<=limit;
 return {limit,fullCents,valid,liters:valid?Math.min(space,cents/(GAS_PRICE*100)):0};
}
export const capacities:Record<VehicleId,number>={gsx750:17,twister:14.1,xt660r:15,saveiro:55,tiger660:18.6,tiger800:19,africaTwin:18.8,r1200gs:20,pop:4.2,cub:3.7,urban:12,caloi:2.7,cg150:14,biz:5.1,r15:11,xj6:17.3,harley:7.9,yz450f:6.2,crf450r:6.3,ktm450:8.5,sahara:13.8};
export const kmPerLiter:Record<VehicleId,number>={gsx750:18,twister:30,xt660r:22,saveiro:11,tiger660:21,tiger800:18,africaTwin:20.4,r1200gs:20,pop:62.4,cub:100/1.5,urban:45,caloi:35,cg150:38,biz:50,r15:38,xj6:18,harley:18,yz450f:20,crf450r:20,ktm450:20,sahara:29};
export const CONSUMPTION_MULTIPLIER=3;
const bounded=(value:number,id:VehicleId)=>Math.max(0,Math.min(capacities[id],value));

export class Fuel {
 private initial={...capacities};
 private delta:Partial<Record<VehicleId,number>>={};
 private store?:ReturnType<typeof openCareer>;
 constructor(private scale=CONSUMPTION_MULTIPLIER){}
 bind(store:ReturnType<typeof openCareer>){
  this.store=store;
 }
 private level(id:VehicleId,state?:Career){
  const saved=state?.tanks?.[id];
  return bounded((typeof saved==='number'&&Number.isFinite(saved)?saved:this.initial[id])+(this.delta[id]??0),id);
 }
 get(id:VehicleId){return this.level(id,this.store?.state)}
 limitTo(id:VehicleId,litres:number){
  if(Number.isFinite(litres)&&litres>=0&&litres<this.get(id))
   this.delta[id]=(this.delta[id]??0)+litres-this.get(id);
 }
 ratio(id:VehicleId){return this.get(id)/capacities[id]}
 consume(id:VehicleId,meters:number,dt:number,throttle:number,speed:number,pitch:number,push:boolean,rpm=getVehicle(id).idleRpm,load=0){
  if(push||dt<=0)return;
  const spec=getVehicle(id),rev=Math.min(1,Math.max(0,rpm/spec.redlineRpm));
  // Reference cruise: moderate throttle, half redline, level ground and no freight.
  const effort=.58+.30*throttle+.36*rev+.12*(Math.abs(speed)/(economySpeed(spec)*.55))**2
    +Math.max(0,Math.min(12,load))*.014+Math.max(-.15,Math.sin(pitch))*1.4;
  const liters=meters>0?meters/1000/kmPerLiter[id]*effort:dt/3600*(.12+capacities[id]*.018)*(1+rev*throttle*3);
  this.delta[id]=(this.delta[id]??0)-Math.min(this.get(id),liters*this.scale);
 }
 rescue(id:VehicleId){if(this.get(id)>.01)return false;this.delta[id]=(this.delta[id]??0)+.7-this.get(id);return true}

 // Merge only locally ridden litres into the latest career. Money and tanks share one storage write.
 private checkpoint(s:Career,refueling?:VehicleId){
  s.tanks??={};
  // Avoid adding new catalog keys to old saves before a bike is acquired.
  for(const {id} of vehicles){
   if(id===refueling||this.delta[id]!==undefined||s.owned.includes(id))s.tanks[id]=this.level(id,s);
  }
 }
 saveNow(){
  if(this.store&&Object.keys(this.delta).length)this.store.changeNow(s=>this.checkpoint(s),()=>{this.delta={}});
 }
 async save(){
  if(this.store&&Object.keys(this.delta).length)await this.store.change(s=>this.checkpoint(s),()=>{this.delta={}});
 }
 async buy(id:VehicleId,requested:number){
  if(!this.store||!Number.isFinite(requested)||requested<=0)return 0;
  let liters=0;
  await this.store.change(s=>{
   this.checkpoint(s,id);
   const available=Math.max(0,Math.round(s.money*100)),current=s.tanks![id]!;
   liters=Math.min(requested,capacities[id]-current,available/(GAS_PRICE*100));
   if(liters<=0)return;
   const cents=fuelCents(liters);
   if(cents<=0){liters=0;return}
   s.money=(available-cents)/100;
   s.tanks![id]=bounded(current+liters,id);
  },()=>{this.delta={}});
  return liters;
 }
}
