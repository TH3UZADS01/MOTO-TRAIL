import {inWashBay} from './bike-dirt';
import * as T from 'three';
import type {createBike} from './vehicle-models';

type Bay={x:number;z:number;angle:number};
export function washStation(bays:Bay[],x:number,z:number,px:number,pz:number){
 return bays.find(b=>{
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  return inWashBay(b,x,z)&&Math.hypot(px-b.x+3.6*c,pz-b.z-3.6*s)<3;
 });
}

// Keep the lance and hose attached to the hand. With no pointer input,
// sweep between the two wheels for touch and gamepad players.
export class WashJet {
 private rig=new T.Group();
 private start=new T.Vector3();
 private hit=new T.Vector3();
 private hose=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x192329}));
 private lance=new T.Mesh(new T.CylinderGeometry(.015,.026,.38,9).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0x233343}));
 private jet=new T.Mesh(new T.CylinderGeometry(.049,.008,1,10).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0xc2f3ff,transparent:true,opacity:.42,depthWrite:false}));
 private drops=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:.029,color:0xe3faff,transparent:true,opacity:.79,depthWrite:false}));
 private time=0;
 private side=0;
 private height=.6;
 private manual=0;
 constructor(scene:T.Scene){
  this.hose.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(21*3),3));
  this.drops.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(224*3),3));
  this.hose.frustumCulled=this.drops.frustumCulled=false;
  this.rig.add(this.lance,this.hose,this.jet,this.drops);
  this.rig.visible=false;scene.add(this.rig);
 }
 aim(dx:number,dy:number){
  this.side=T.MathUtils.clamp(this.side+dx*.005,-1,1);
  this.height=T.MathUtils.clamp(this.height-dy*.004,.18,1.06);
  this.manual=1.4;
 }
 update(dt:number,bike:ReturnType<typeof createBike>,bay?:Bay){
  this.rig.visible=!!bay;
  if(!bay){this.manual=this.time=0;return}
  this.time+=dt;this.manual-=dt;
  if(this.manual<=0){
   this.side=Math.sin(this.time*3.5);
   this.height=.37+.48*(1-this.side**2);
  }
  const {start,hit,time}=this;
  bike.riderRig.limbs[1].arm.tip.getWorldPosition(start);
  hit.set(0,this.height,this.side*bike.wheels[0].position.z);
  bike.root.localToWorld(hit);
  const hose=this.hose.geometry.attributes.position;
  const x=bay.x-3.6*Math.cos(bay.angle),z=bay.z+3.6*Math.sin(bay.angle);
  for(let j=0;j<=20;j++){
   const u=j/20;
   hose.setXYZ(j,x+(start.x-x)*u,Math.max(bike.root.position.y+.13,T.MathUtils.lerp(bike.root.position.y+.83,start.y,u)-3.2*u*(1-u)),z+(start.z-z)*u);
  }
  hose.needsUpdate=true;
  this.lance.position.copy(start);this.lance.lookAt(hit);this.lance.translateZ(.15);
  start.lerp(hit,Math.min(.85,.34/Math.max(.01,start.distanceTo(hit))));
  this.jet.position.copy(start).lerp(hit,.5);this.jet.lookAt(hit);
  this.jet.scale.z=start.distanceTo(hit);
  const drops=this.drops.geometry.attributes.position;
  for(let i=0;i<drops.count;i++){
   const t=(i*.618034+time*(i<124?4:1.85))%1,a=i*2.39996;
   const spray=i<124,r=spray?.055*t:.48*t,u=spray?t:1;
   drops.setXYZ(i,start.x+(hit.x-start.x)*u+r*Math.sin(a),
    start.y+(hit.y-start.y)*u+(spray?r*Math.cos(3*a):t*(.85+.5*Math.sin(3*a)-1.67*t)),
    start.z+(hit.z-start.z)*u+r*Math.cos(a));
  }
  drops.needsUpdate=true;
 }
}
