import {sleepyThreshold} from './fatigue';
import type {Needs} from './needs';

const indicators = [
 ['food','Fome','M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 21V3c-3 1-5 5-5 10h5'],
 ['water','Sede','M12 2C10 6 5 11 5 15a7 7 0 1 0 14 0c0-4-5-9-7-13ZM9 15q0 2 2 3'],
 ['energy','Energia','M14 2 4 14h7l-1 8 10-13h-7z'],
] as const;

export const needsPanel = `<section id="needs-status" aria-label="Necessidades" hidden>
 ${indicators.map(([key,title,path])=>`<div class="need-${key}">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>
  ${title}<i aria-hidden="true"></i><b></b>
 </div>`).join('')}
 <small hidden></small>
</section>`;

export function bindNeedsPanel(panel:HTMLElement){
 const rows=indicators.map(([key])=>{
  const row=panel.querySelector<HTMLElement>('.need-'+key)!;
  return {key,row,label:row.querySelector('b')!};
 });
 const coffee=panel.querySelector('small')!;
 return (n:Needs,fatiguePaused=false)=>{
  panel.hidden=!n.enabled;
  if(!n.enabled)return;
  for(const {key,row,label} of rows){
   const value=Math.round(key==='energy'?n.energy:100-n[key])+'%';
   if(label.textContent!==value){
    label.textContent=value;
    row.style.setProperty('--amount',value);
   }
   row.classList.toggle('paused',key==='energy'&&fatiguePaused);
   row.classList.toggle('critical',key==='energy'?!fatiguePaused&&n.energy<sleepyThreshold&&!n.coffee:n[key]<15);
  }
  coffee.hidden=!fatiguePaused&&n.coffee<=0&&n.energy>=sleepyThreshold;
  const remaining=fatiguePaused?'Cansaço pausado · sala com companhia':
   n.coffee?'Café ativo · '+Math.ceil(n.coffee/60)+' min':'Sono · descanse ou tome café';
  if(!coffee.hidden&&coffee.textContent!==remaining)coffee.textContent=remaining;
 };
}
