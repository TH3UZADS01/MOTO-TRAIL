import type {VehicleId} from './vehicles';
import {manualClutchModels} from './assistance-rules.mjs';
export function safeToStart(id:VehicleId,gear:number,automatic:boolean,clutch:number){
 return automatic||!manualClutchModels.has(id)||gear===0||clutch>.8;
}

export const STARTER={
 audio:'/audio/starter.wav',gain:1,fade:.035,
 loopStart:.035,loopEnd:.305,overlap:.020,
 // Condition in percent and seconds at that condition, from broken to healthy.
 times:[[0,6],[30,4],[50,2.5],[70,1.5],[90,.9],[100,.5]] as const,
 failureBelow:30,maxFailure:.55,
};
export function crankSeconds(health:number){
 const points=STARTER.times;
 for(let i=1;i<points.length;i++){
  const [a,slow]=points[i-1],[b,fast]=points[i];
  if(health<=b)return slow+(fast-slow)*Math.max(0,(health-a)/(b-a));
 }
 return points[points.length-1][1];
}
export const failureChance=(health:number)=>STARTER.maxFailure*Math.max(0,1-health/STARTER.failureBelow);
// Prepare a continuous sustain loop once. The source file and its attack stay intact.
export function prepareStarter(buffer:AudioBuffer, loop:Pick<typeof STARTER,"loopStart"|"loopEnd"|"overlap">=STARTER){
 const end=Math.round(loop.loopEnd*buffer.sampleRate),start=Math.round(loop.loopStart*buffer.sampleRate);
 const overlap=Math.round(loop.overlap*buffer.sampleRate);
 for(let c=0;c<buffer.numberOfChannels;c++){
  const v=buffer.getChannelData(c);
  for(let i=0;i<overlap;i++){
   const mix=(1-Math.cos(Math.PI*i/(overlap-1)))/2;
   v[end-overlap+i]=v[end-overlap+i]*(1-mix)+v[start+i]*mix;
  }
 }
 return {start:(start+overlap)/buffer.sampleRate,end:end/buffer.sampleRate};
}


export function plugStart(health:number,wear:number,failures:number){
 const delay=wear<30?0:.2+1.3*(wear-30)/70;
 const risk=wear<70||failures>=2?0:.05+.25*(wear-70)/30;
 return {seconds:crankSeconds(health)+delay,chance:Math.min(STARTER.maxFailure,failureChance(health)+risk)};
}


export function bumpSpeed(id:VehicleId){
 if(!manualClutchModels.has(id))return Infinity;
 if(id==='urban'||id==='cg150'||id==='r15')return 4;
 return id==='twister'||id==='sahara'||(id==='ktm450'||id==='yz450f'||id==='crf450r')?5:6;
}
export function electricStart(charge:number,health:number){
 const low=Math.max(0,Math.min(1,(35-charge)/30));
 const slow=charge>=60?1:charge>=35?1.15:charge>=15?1.6:2.5;
 return {relay:charge<5,dim:charge<35,delay:Math.max(slow,health<40?1.6:1),risk:low*.2};
}
export function crankCost(seconds:number){
 // Map the healthy and broken motor endpoints from STARTER.times to 2–5%.
 return Math.min(5,2+3*Math.max(0,seconds-.5)/5.5);
}
