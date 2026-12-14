import type {Career} from './career';

export const homePrices = [0, 12000, 18000, 30000, 24000, 36000, 75000] as const;
export function ownsHome(state:Pick<Career,'homes'>,index:number){
 return index===0 || (homePrices[index]>0 && !!state.homes?.includes(index));
}
