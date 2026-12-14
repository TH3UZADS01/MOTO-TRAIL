import type {Career} from './career';

export const homePrices = [0, 12000, 18000, 30000, 24000, 36000, 75000] as const;
export function ownsHome(state:Pick<Career,'homes'>,index:number){
 return index===0 || (homePrices[index]>0 && !!state.homes?.includes(index));
}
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
 if(state.needs?.enabled){state.needs.energy=100;state.needs.coffee=0}
 state.sleepHours=((state.sleepHours??0)+6)%24;
}
export function soloOffset(state:Pick<Career,'sleepHours'>,solo:boolean,cycleSeconds:number){
 return solo?(state.sleepHours??0)*cycleSeconds*1000/24:0;
}
