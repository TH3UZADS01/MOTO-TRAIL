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

// All offsets are relative to the event, not the driver's heading. The
// fallen tree has branches on +X and the ambulance occupies the +X lane.
export function bypassOffset(kind,width,z,laneX=0){
  if(kind==='closure')return corridor(width,z,laneX);
  const target=kind==='accident'?-Math.max(1.55,width/4)
    :(kind==='tree'?-1:1)*(width/2+3);
  return laneX+(target-laneX)*smooth((mergeEnd-Math.abs(z))/(mergeEnd-10));
}
