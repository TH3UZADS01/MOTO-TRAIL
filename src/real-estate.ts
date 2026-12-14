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
export function sleepSixHours(state:Career,index:number,solo:boolean){
 if(!solo)throw Error('Só é possível dormir no modo solo');
 if(!ownsHome(state,index))throw Error('Compre esta casa primeiro');
 if(state.finance?.leases[index])throw Error('Casa alugada');
 advanceRest(state);
 if(state.needs?.enabled){state.needs.energy=100;state.needs.coffee=0}
}
