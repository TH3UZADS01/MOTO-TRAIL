export type Quality='ultra-baixo'|'baixo'|'medio'|'alto'|'personalizado';
export const qualityPresets={
 'ultra-baixo':{pixelRatio:.65,viewDistance:380,shadow:'ultra-baixo',mirrorWidth:256,mirrorFps:10,trafficLights:{glow:600,spot:290,low:100,high:180,groundBeams:3}},
 baixo:{pixelRatio:.8,viewDistance:550,shadow:'baixo',mirrorWidth:256,mirrorFps:15,trafficLights:{glow:940,spot:440,low:130,high:220,groundBeams:4}},
 medio:{pixelRatio:1.25,viewDistance:900,shadow:'medio',mirrorWidth:512,mirrorFps:20,trafficLights:{glow:1300,spot:640,low:160,high:270,groundBeams:6}},
 alto:{pixelRatio:1.7,viewDistance:900,shadow:'alto',mirrorWidth:768,mirrorFps:30,trafficLights:{glow:1640,spot:860,low:190,high:320,groundBeams:10}},
} as const;
export function initialQuality(width:number,height:number,dpr:number,cores:number,memoryGb?:number):Quality{
 const pixels=width*height*Math.min(dpr,2)**2;
 if((memoryGb!==undefined&&memoryGb<=2)||cores<=2||pixels>8000000)return 'baixo';
 if((memoryGb!==undefined&&memoryGb>=8)&&cores>=8&&pixels<4000000)return 'alto';
 return 'medio';
}
export function pixelRatioFor(width:number,height:number,dpr:number,target:number,scale=1){
 const budget=qualityPresets.alto.pixelRatio*qualityPresets.alto.pixelRatio*1920*1080;
 const resolutionCap=Math.sqrt(budget/Math.max(1,width*height));
 return Math.max(.5,Math.min(dpr,target*scale,resolutionCap));
}
export class AdaptiveResolution{
 scale=1;private average=0;private samples=0;private cooldown=0;
 update(frameMs:number,dt:number,targetFps:number){
  if(!Number.isFinite(frameMs)||frameMs<=0||dt<=0)return false;
  this.average=this.samples?this.average*.95+frameMs*.05:frameMs;
  this.samples++;this.cooldown=Math.max(0,this.cooldown-dt);
  if(this.samples<120||this.cooldown>0)return false;
  const budget=1000/targetFps;
  const next=this.average>budget*1.28?Math.max(.6,this.scale-.08):this.average<budget*.72?Math.min(1,this.scale+.04):this.scale;
  if(next===this.scale)return false;
  this.scale=next;this.cooldown=3;return true;
 }
 reset(){this.scale=1;this.average=0;this.samples=0;this.cooldown=0}
}
