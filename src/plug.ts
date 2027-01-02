import type {Maintenance} from './maintenance';
import type {VehicleId} from './vehicles';
import {oilInterval} from './oil';

export const plugLife:Record<VehicleId,number>={
 pop:500,biz:500,cub:500,urban:500,cg150:550,r15:650,twister:650,sahara:650,
 yz450f:400,crf450r:400,ktm450:400,xj6:700,harley:700,gsx750:700,xt660r:600,saveiro:700,tiger660:700,tiger800:700,africaTwin:800,r1200gs:800,caloi:250,
};

// Read the oil before the same distance is applied to it. Only the part of
// a batch beyond the threshold earns the extra mileage.
export function wearPlug(id:VehicleId,m:Maintenance,km:number,idleSeconds:number,shortCycles:number){
 const remaining=id==='caloi'?m.oilLevel/.5:Math.max(0,1.6*oilInterval(id,m.oilType)-m.oilKm);
 const accelerated=Math.max(0,km-remaining);
 const effective=km+accelerated*(id==='caloi'?2:.5);
 m.plugWear=Math.min(100,m.plugWear+100*effective/plugLife[id]+idleSeconds/120+shortCycles);
}
export const plugStatus=(wear:number)=>wear>=70?'Troca recomendada':wear>=30?'Apresentando carbonização':'Boa';
export function diagnosePlug(wear:number,hot=false){
 if(hot)return {color:'Branca',hex:'#f6eddf',text:'Queima quente. Alivie o giro e confira de novo.'};
 if(wear>=30)return {color:'Preta',hex:'#211f1c',text:wear>=70?'Carbonização intensa. Troque a vela.':'Resíduos de carbono. Limpe na bancada.'};
 return {color:'Marrom',hex:'#ae683b',text:'Queima saudável. Nenhum serviço necessário.'};
}
export function plugSymptoms(wear:number){
 return {slow:wear>=30,irregular:wear>=50,pops:wear>=70,hesitation:wear>=85,
  power:1-.12*Math.max(0,Math.min(1,(wear-85)/15))};
}

// Drive the misses from fixed physics time, independently of rendering FPS.
export function plugPulse(wear:number,seconds:number,low:boolean){
 if(wear<50||(!low&&wear<85))return 0;
 const phase=seconds%3.7;
 return Math.max(0,1-Math.abs(phase-.8)/.12,1-Math.abs(phase-3.1)/.07);
}
export function idleFlutter(wear:number,time:number){
 return wear<50?1:1+.055*Math.sin(time*9)+.035*Math.sin(time*17)-.09*plugPulse(wear,time,true);
}


// Per-bike session observations only. The accumulated wear lives in the garage.
export class PlugUsage{
 private stoppedAt=-Infinity;
 private cold=false;
 private trip=0;
 private sinceHot=Infinity;
 running=false;
 start(now:number){
  if(this.running)return;
  this.cold=now-this.stoppedAt>=300000;
  this.running=true;this.trip=0;
 }
 travel(metres:number,high:boolean){
  if(!this.running||metres<=0)return;
  this.trip+=metres;
  this.sinceHot=high?0:this.sinceHot+metres;
 }
 stop(now:number){
  if(!this.running)return false;
  this.running=false;this.stoppedAt=now;
  return this.cold&&this.trip<2000;
 }
 hot(now:number){return this.sinceHot<2000&&(this.running||now-this.stoppedAt<300000)}
}

// A separate seed keeps the listing's oil and plug independent.
export function usedPlug(id:VehicleId,key:string,draw?:()=>number){
 let seed=0x706c7567;
 for(const c of key)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 const random=draw??(()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296});
 function sample(){
  const group=random();
  return (group<.55?0:group<.8?30:60)+30*random();
 }
 return id==='caloi'?Math.max(sample(),sample()):sample();
}
