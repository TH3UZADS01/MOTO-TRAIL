export const HUMP_HALF_LENGTH=2;
export const HUMP_HEIGHT=.09;
export const HUMP_PASS_SPEED=20/3.6;

export function humpProfile(along){
 const u=along/HUMP_HALF_LENGTH;
 return Math.abs(u)<1 ? HUMP_HEIGHT*(1-u*u)**2 : 0;
}
