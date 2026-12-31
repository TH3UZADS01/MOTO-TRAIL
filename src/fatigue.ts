import {advanceRest} from './finance';
import type {Career} from './career';
import {ownsHome} from './home-catalog';
import {energySecondsPerPoint,foodSecondsPerPoint,waterSecondsPerPoint,needs,type Needs} from './needs';

export const sleepyThreshold=25;
export function sleepiness(n:Needs,elapsed=0,pauseEnergy=false){
 if(pauseEnergy||!n.enabled||n.coffee>elapsed)return 0;
 return Math.max(0,1-Math.max(0,n.energy-elapsed/energySecondsPerPoint)/sleepyThreshold);
}

export function deprivation(n:Needs,elapsed=0){
 if(!n.enabled)return 0;
 const reserve=Math.min(n.food-elapsed/foodSecondsPerPoint,n.water-elapsed/waterSecondsPerPoint);
 return Math.max(0,1-Math.max(0,reserve)/20);
}

type Point={x:number;z:number};
export function nearestHome<T extends Point>(p:Point,homes:T[]){
 const distance=(h:T)=>Math.hypot(p.x-h.x,p.z-h.z);
 return homes.reduce((best,h)=>distance(h)<distance(best)?h:best);
}

export function recoveryHome<T extends Point&{index:number}>(p:Point,homes:T[],s:Pick<Career,'homes'|'finance'>){
 const available=homes.filter(h=>h.index!==0&&ownsHome(s,h.index)&&!s.finance?.leases[h.index]);
 return available.length?nearestHome(p,available):homes.find(h=>h.index===0)!;
}

export function recoverFromExhaustion(s:Career,solo:boolean,pauseEnergy=false){
 const n=needs(s);
 const depleted=deprivation(n)===1;
 if(!depleted&&sleepiness(n,0,pauseEnergy)<1)return null;
 const charge=Math.min(1000,s.money);
 s.money-=charge;
 if(depleted){
  // Prevent another immediate collapse without replacing a meal or a full night's rest.
  n.food=Math.max(35,n.food);n.water=Math.max(35,n.water);
  n.energy=Math.max(sleepyThreshold,n.energy);
  return charge;
 }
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
 let phase=0,fade=0,waking=false,radial=false;
 return {
  hide(){shade.hidden=true},
  cancel(){phase=0;fade=0;waking=false;shade.hidden=true;shade.classList.remove('asleep');shade.style.opacity='0'},
  update(dt:number,sleep:number,reducedMotion:boolean,collapse:()=>void,hungerOrThirst=0){
   if(!waking)radial=hungerOrThirst>0&&sleep<1||hungerOrThirst===1;
   const level=radial?hungerOrThirst:sleep;
   if(waking){
    fade=Math.max(0,fade-dt/1.6);
    if(fade===0)waking=false;
   }else if(level===1){
    fade=Math.min(1,fade+dt/1.6);
    if(fade===1){waking=true;collapse()}
   }else fade=0;
   shade.hidden=level===0&&fade===0;
   if(shade.hidden){phase=0;return}
   shade.classList.toggle('depleted',radial);
   shade.classList.toggle('asleep',fade>0);
   if(radial){
    phase=0;
    const radius=(1-level*.91)*(1-fade);
    shade.style.setProperty('--radius',(radius*100).toFixed(2)+'%');
    shade.style.opacity=String(Math.min(1,level*4+fade));
    return;
   }
   phase+=dt*(.55+level*1.35);
   const blink=reducedMotion?0:Math.pow((1-Math.cos(phase))/2,4);
   const closed=level*(.27+.43*blink)+.15*level*level;
   const amount=Math.min(1,closed+(1-closed)*fade);
   shade.style.setProperty('--open',((1-amount)*100).toFixed(2)+'%');
   shade.style.opacity=String(Math.min(1,level*4+fade*2));
  }
 };
}
