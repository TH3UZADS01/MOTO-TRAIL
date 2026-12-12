import {MathUtils,Vector3,type Group,type Object3D} from 'three';
import {groundWithSpeedHumps} from './speed-humps';

// Measure hubs before parenting the model to its moving traffic slot. In
// particular the truck has two rear axles, and the car's rear hub is higher
// than the tyre radius in the original asset. Keep steering and spin intact.
export function trafficSuspension(model:Group,wheels:Object3D[],radii:number[]){
 model.updateMatrixWorld(true);
 const hubs=wheels.map((wheel,i)=>{
  const p=wheel.getWorldPosition(new Vector3());
  const scale=wheel.parent!.matrixWorld.elements[5];
  return {wheel,x:p.x,z:p.z,rest:wheel.position.y+(radii[i]-p.y)/scale,scale,h:0};
 });
 const meanZ=hubs.reduce((s,p)=>s+p.z,0)/hubs.length;
 const zz=hubs.reduce((s,p)=>s+(p.z-meanZ)**2,0);
 const xx=hubs.reduce((s,p)=>s+p.x**2,0);
 const point=new Vector3(),up=new Vector3();
 let previousId=0,px=0,pz=0;
 return (group:Group,id:number,dt:number,sample=groundWithSpeedHumps)=>{
  const {x,z,y:reference}=group.position,yaw=group.rotation.y;
  const s=Math.sin(yaw),c=Math.cos(yaw);
  let sum=0;
  for(const p of hubs){
   p.h=sample(x+c*p.x+s*p.z,z-s*p.x+c*p.z,reference);
   sum+=p.h;
  }
  const mean=sum/hubs.length;
  let along=0,across=0;
  for(const p of hubs){
   along+=(p.h-mean)*(p.z-meanZ);
   across+=(p.h-mean)*p.x;
  }
  along/=zz;across/=xx;
  const pitch=-Math.atan(along),bank=Math.atan(across*Math.cos(pitch));
  // Bound the lag in metres at the outermost wheel, including at low FPS.
  // A newly assigned slot never inherits the attitude of its last occupant.
  const decay=id===previousId&&dt>0&&Math.hypot(x-px,z-pz)<12?Math.exp(-dt/.045):0;
  const smooth=(target:number,old:number,arm:number)=>target+MathUtils.clamp((old-target)*decay,-.02/arm,.02/arm);
  const rot=group.userData.roadAngles??={pitch,bank};
  rot.pitch=smooth(pitch,rot.pitch,Math.sqrt(zz/hubs.length));
  rot.bank=smooth(bank,rot.bank,Math.sqrt(xx/hubs.length));
  group.rotation.set(rot.pitch,yaw,rot.bank,'YXZ');
  previousId=id;px=x;pz=z;
  // Re-sample the rotated footprint. Each suspension takes up the residual
  // on bank transitions, speed humps and crowns that are not planar.
  let y=0;
  for(const p of hubs){
   point.set(p.x,0,p.z).applyQuaternion(group.quaternion);
   p.h=sample(x+point.x,z+point.z,reference)-point.y;
   y+=p.h;
  }
  group.position.y=y/hubs.length;
  up.set(0,1,0).applyQuaternion(group.quaternion);
  const rise=up.y-along*(up.x*s+up.z*c)-across*(up.x*c-up.z*s);
  for(const p of hubs){
   const travel=MathUtils.clamp((p.h-group.position.y)/Math.max(.5,rise),-.18,.18);
   p.wheel.position.y=p.rest+travel/p.scale;
  }
 };
}
