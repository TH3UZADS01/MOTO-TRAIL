import {advanceRest} from './finance';
import type {Career} from './career';
import {energySecondsPerPoint,needs,type Needs} from './needs';

export const sleepyThreshold=25;
export function sleepiness(n:Needs,elapsed=0,pauseEnergy=false){
 if(pauseEnergy||!n.enabled||n.coffee>elapsed)return 0;
 return Math.max(0,1-Math.max(0,n.energy-elapsed/energySecondsPerPoint)/sleepyThreshold);
}

type Point={x:number;z:number};
export function nearestHome<T extends Point>(p:Point,homes:T[]){
 const distance=(h:T)=>Math.hypot(p.x-h.x,p.z-h.z);
 return homes.reduce((best,h)=>distance(h)<distance(best)?h:best);
}

export function recoverFromExhaustion(s:Career,solo:boolean,pauseEnergy=false){
 const n=needs(s);
 if(sleepiness(n,0,pauseEnergy)<1)return null;
 const charge=Math.min(1000,s.money);
 s.money-=charge;
 n.energy=100;n.food=10;n.water=10;n.coffee=0;
 if(solo)advanceRest(s);
 return charge;
}

// Keep the HUD legible until the final fade. The eyelids move more slowly
// at the start and linger for longer as energy runs out.
export function eyelids(){
 const shade=document.createElement('div');
 shade.className='sleep-shade';shade.hidden=true;
 shade.setAttribute('aria-hidden','true');
 shade.innerHTML='<i></i><i></i>';
 document.body.append(shade);
 let phase=0,fade=0,waking=false;
 return {
  hide(){shade.hidden=true},
  cancel(){phase=0;fade=0;waking=false;shade.hidden=true;shade.classList.remove('asleep');shade.style.opacity='0'},
  update(dt:number,level:number,reducedMotion:boolean,collapse:()=>void){
   if(waking){
    fade=Math.max(0,fade-dt/1.6);
    if(fade===0)waking=false;
   }else if(level===1){
    fade=Math.min(1,fade+dt/1.6);
    if(fade===1){waking=true;collapse()}
   }else fade=0;
   shade.hidden=level===0&&fade===0;
   if(shade.hidden){phase=0;return}
   phase+=dt*(.55+level*1.35);
   const blink=reducedMotion?0:Math.pow((1-Math.cos(phase))/2,4);
   const closed=level*(.27+.43*blink)+.15*level*level;
   const amount=Math.min(1,closed+(1-closed)*fade);
   shade.style.setProperty('--open',((1-amount)*100).toFixed(2)+'%');
   shade.style.opacity=String(Math.min(1,level*4+fade*2));
   shade.classList.toggle('asleep',fade>0);
  }
 };
}
