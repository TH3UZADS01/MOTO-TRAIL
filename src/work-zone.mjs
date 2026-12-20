// Local coordinates of the roadwork signs. Both approaches share one corridor.
export const coneEnd=25, mergeEnd=43, coneSpacing=2.35;
function smooth(t){
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}
export function corridor(width,z,laneX=0){
  const d=Math.abs(z);
  return (width/2+3)*smooth((coneEnd-d)/(coneEnd-5))
    +laneX*smooth((d-coneEnd)/(mergeEnd-coneEnd));
}
