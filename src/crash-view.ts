import * as T from 'three';
import type {createBike} from './vehicle-models';
import type {Ride} from './riding';
import type {CrashBody} from './crash';
import type {OnFoot} from './on-foot';
import {ground} from './terrain';
type Bike=ReturnType<typeof createBike>;
function syncCrashBike(b:Bike,body:CrashBody){
 b.root.position.set(0,0,0);b.root.quaternion.identity();
 b.body.position.copy(body.origin());b.body.quaternion.copy(body.orientation);
}
const contactVertices=new WeakMap<T.BufferGeometry,T.Vector3[]>();
const contactPoint=new T.Vector3();
const directions:T.Vector3[]=[];
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
 if(x||y||z)directions.push(new T.Vector3(x,y,z));
}
// Extract a small support hull once per accident. A box would hold a bike
// up by its empty corners when sliding on its bars, panniers or front rim.
function measureBike(b:Bike,body:CrashBody){
 const inverse=b.body.matrixWorld.clone().invert(),matrix=new T.Matrix4();
 const points=directions.map(()=>new T.Vector3()),maxima=directions.map(()=>-Infinity);
 let left=Infinity,right=-Infinity;
 b.body.traverseVisible(o=>{
  if(!(o instanceof T.Mesh))return;
  const vertices=o.geometry.getAttribute('position');
  matrix.multiplyMatrices(inverse,o.matrixWorld);
  for(let i=0;i<vertices.count;i++){
   contactPoint.fromBufferAttribute(vertices,i).applyMatrix4(matrix);
   left=Math.min(left,contactPoint.x);right=Math.max(right,contactPoint.x);
   for(let j=0;j<directions.length;j++){
    const projection=contactPoint.dot(directions[j]);
    if(projection>maxima[j]){maxima[j]=projection;points[j].copy(contactPoint)}
   }
  }
 });
 if(right<=left)return;
 const origin=body.origin();
 body.center.x=(right+left)/2;body.half.x=(right-left)/2;
 body.position.copy(body.center).applyQuaternion(body.orientation).add(origin);
 body.setSupport(points);
}
function riderClearance(root:T.Object3D){
 let gap=Infinity;
 root.updateWorldMatrix(true,true);
 root.traverseVisible(part=>{
  if(!(part instanceof T.Mesh)||part.userData.hair)return;
  let vertices=contactVertices.get(part.geometry);
  if(!vertices){
   vertices=[];const seen=new Set<string>(),positions=part.geometry.getAttribute('position');
   for(let i=0;i<positions.count;i++){
    contactPoint.fromBufferAttribute(positions,i);
    const key=contactPoint.toArray().join(',');
    if(!seen.has(key)){seen.add(key);vertices.push(contactPoint.clone())}
   }
   contactVertices.set(part.geometry,vertices);
  }
  for(const vertex of vertices){
   const p=contactPoint.copy(vertex).applyMatrix4(part.matrixWorld);
   gap=Math.min(gap,p.y-ground(p.x,p.z,p.y));
  }
 });
 return gap;
}
export class CrashView {
 private detached?:Bike;private stand=0;private released=false;private touchedGround=false;
 reset(){if(this.detached){this.detached.body.attach(this.detached.rider);this.detached=undefined}this.stand=0;this.released=false;this.touchedGround=false}
 update(b:Bike,r:Ride,scene:T.Scene,foot:OnFoot,dt:number){
  const c=r.crash;if(!r.fallen||!c){this.reset();return}
  if(!this.detached){
   // At speed the last rendered pose can be a metre behind touchdown.
   // Release the rider from the saddle at the impact pose.
   if(c.kind==='nose-dive'||c.kind==='slide'){
    if(c.kind==='nose-dive')b.setSuspension(0,0);
    syncCrashBike(b,c.bike);
   }
   b.root.updateMatrixWorld(true);scene.attach(b.rider);this.detached=b;
   const box=new T.Box3();b.rider.updateMatrixWorld(true);
   // Use the same body envelope in either outfit, even in first person.
   const inverse=b.rider.matrixWorld.clone().invert();
   b.rider.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.cosmetic){const a=o.geometry.getAttribute('position');const m=inverse.clone().multiply(o.matrixWorld);for(let i=0;i<a.count;i++)box.expandByPoint(new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(m))}});
   const center=box.getCenter(new T.Vector3()),half=box.getSize(new T.Vector3()).multiplyScalar(.5);
   half.x=Math.max(.40,half.x);half.y=Math.max(.85,half.y);half.z=Math.max(.43,half.z);
   c.detach(b.rider.position,b.rider.quaternion,center,half);
   measureBike(b,c.bike);
  }
  syncCrashBike(b,c.bike);
  if(this.released)return;
  const pilot=c.rider!;
  b.rider.position.copy(pilot.origin());b.rider.quaternion.copy(pilot.orientation);
  b.riderRig.accident(dt,pilot.grounded,pilot.restingSide,this.stand);
  if(pilot.sleeping){
   this.stand=Math.min(1,this.stand+dt/1.6);
   const t=this.stand*this.stand*(3-2*this.stand),upright=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),r.heading);
   b.rider.quaternion.slerp(upright,t);
   // Raise the body while getting up so rotated limbs cannot sink through the floor.
   const target=new T.Vector3(pilot.position.x,ground(pilot.position.x,pilot.position.z,pilot.position.y),pilot.position.z);
   b.rider.position.lerp(target,t);
   if(this.stand===1){
    foot.mode='WALKING';foot.blend=1;foot.hold=0;foot.x=target.x;foot.y=target.y;foot.z=target.z;foot.heading=r.heading;
    b.body.attach(b.rider);this.released=true;return;
   }
  }
  if(dt>0){
   const gap=riderClearance(b.rider);
   this.touchedGround ||= pilot.grounded;
   // Keep genuine airtime, but remove the space between the animated limbs and the collider.
   const separation=this.touchedGround?Math.max(0,pilot.clearance())+.002:Math.max(.002,gap);
   if(Number.isFinite(gap))b.rider.position.y+=separation-gap;
  }
 }
 get active(){return !!this.detached&&!this.released}
}
