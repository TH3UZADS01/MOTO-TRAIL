import {road,ground} from '../src/terrain';
import {writeFileSync} from 'node:fs';
// Export both lane centrelines from the same pavement used by the rider.
const points=road.filter((p,i)=>!i||p.distanceTo(road[i-1])>.01);
if(points[0].distanceTo(points.at(-1)!)<1)points.pop();
const lanes=[1,-1].map(dir=>points.map((p,i)=>{
 const next=points[(i+1)%points.length],prev=points[(i+points.length-1)%points.length];
 const dx=next.x-prev.x,dz=next.z-prev.z,n=Math.hypot(dx,dz);
 const x=p.x-dir*dz/n*2.35,z=p.z+dir*dx/n*2.35;
 return [x,ground(x,z),z].map(v=>Math.round(v*100)/100);
}));
writeFileSync('server/traffic-lanes.json',JSON.stringify(lanes));
console.log(points.length,points[0].distanceTo(points.at(-1)!));
