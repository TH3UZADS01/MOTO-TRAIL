import {advanceNeeds,needs,type Needs} from './needs';
import {dayMs} from './world-clock';
import {advanceRest} from './finance';
import type {Career} from './career';

import {homePrices,ownsHome} from './home-catalog';
export {homePrices,ownsHome};
export function buyHome(state:Career,index:number){
 const price=homePrices[index];
 if(!price)throw Error('Casa indisponível');
 if(ownsHome(state,index))throw Error('Você já tem esta casa');
 if(state.money<price)throw Error('Saldo insuficiente');
 state.money-=price;
 (state.homes??=[]).push(index);
}
function checkHome(state:Career,index:number){
 if(!ownsHome(state,index))throw Error('Compre esta casa primeiro');
 if(state.finance?.leases[index])throw Error('Casa alugada');
}
export function restBlock(n:Needs){
 if(!n.enabled)return 'Ative as necessidades na mochila para descansar.';
 if(n.energy>25)return 'Você só pode descansar com 25% de energia ou menos.'; 
}
function rest(state:Career,index:number,solo:boolean,hours:number,bed=false){
 if(!solo)throw Error('Não é possível dormir com outros jogadores na sala.');
 checkHome(state,index);
 const n=needs(state);
 const reason=restBlock(n);
 if(reason)throw Error(reason);
 // Average game hours keep the cost proportional across sunrise and sunset.
 advanceNeeds(n,hours*dayMs/24_000,true);
 // Sofa energy scales with the hours chosen, capped below a full night;
 // the bed always restores everything in its fixed six hours.
 n.energy=bed?100:Math.min(85,n.energy+hours*14);
 if(bed)n.coffee=0;
 advanceRest(state,hours);
}
export function restOnSofa(state:Career,index:number,solo:boolean,hours=4){
 rest(state,index,solo,Math.max(1,Math.min(4,Math.round(hours))));
}
export function sleepSixHours(state:Career,index:number,solo:boolean){
 rest(state,index,solo,6,true);
}
