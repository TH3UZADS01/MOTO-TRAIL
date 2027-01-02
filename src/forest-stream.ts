import * as T from 'three';
import {forestFord,streamSection} from './alem-da-rodovia';
import {inlandWater} from './inland-water';
import {height,pavementLift,waterSurfaceAt} from './terrain';
import type {Ride} from './riding';

const level=(x:number,z:number)=>height(x,z)+pavementLift+.095;


export function forestStream(scene:T.Scene,waters=inlandWater()){
 const geometry=new T.PlaneGeometry(2,62,20,186).rotateX(-Math.PI/2);
 const v=geometry.attributes.position;
 for(let i=0;i<v.count;i++){
  const d=v.getZ(i),u=v.getX(i),{center,radius}=streamSection(d);
  const x=center+u*radius;
  const bank=T.MathUtils.smoothstep(Math.abs(u),.76,1);
  v.setXYZ(i,x,level(forestFord.x+x,forestFord.z+d)-bank*.089,d);
 }
 geometry.computeVertexNormals();
 const {rings,active,wakeOrigin}=waters;
 const mesh=new T.Mesh(geometry,waters.stream);
 mesh.name='Riacho da Mata Fechada';
 mesh.position.set(forestFord.x,0,forestFord.z);
 scene.add(mesh);

 const pool=Array.from({length:96},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}));
 const drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
  new T.MeshBasicMaterial({color:0xc3efef,transparent:true,opacity:.82,depthWrite:false}),pool.length);
 drops.instanceMatrix.setUsage(T.DynamicDrawUsage);

 drops.count=0;
 drops.renderOrder=2;
 scene.add(drops);
 const dummy=new T.Object3D(),travel=[0,0,0,0];
 let nextRing=0,nextDrop=0;
 function update(ride:Ride,dt:number,riding:boolean){
  dt=Math.min(.1,dt);
  for(const w of rings)w.z+=dt;
  const speed=Math.abs(ride.speed),sx=Math.sin(ride.heading),sz=Math.cos(ride.heading);
  let rearWet=false;
  const car=ride.spec.id==='saveiro';
  for(let wheel=0;wheel<(car?4:2);wheel++){
   const i=wheel%2;
   const offset=(i-.5)*ride.spec.wheelbase*Math.cos(ride.pitch);
   const side=car?(wheel<2?1:-1)*(i ? .71 : .743):0;
   const x=ride.x+offset*sx+side*sz,z=ride.z+offset*sz-side*sx;
   const y=riding&&!ride.airborne&&(i?ride.frontWheelGrounded:ride.rearWheelGrounded)?waterSurfaceAt(x,z):undefined;
   if(!i&&y!==undefined)rearWet=true;
   // During a burnout the bike stands still, but the rear tyre moves water.
   const spinning=i===0&&ride.burnoutSpeed>0;
   const wheelSpeed=spinning?ride.burnoutSpeed:car&&i?Math.abs(ride.frontWheelSpeed):speed;
   if(y===undefined||wheelSpeed<.35){travel[wheel]=0;continue}
   // Limit sustained spray to 15 bursts/s in the existing 96-drop pool.
   travel[wheel]+=Math.min(wheelSpeed,spinning?5.4:16)*dt;
   if(travel[wheel]<.36)continue;
   travel[wheel]%=.36;
   rings[nextRing++%rings.length].set(x,z,0);
   wakeOrigin.set(x,z);
   const force=Math.min(1,wheelSpeed/12);
   for(let k=0;k<(car?3:6);k++){
    const drop=pool[nextDrop++%pool.length];
    const lateral=(k%2?1:-1)*(.5+Math.random()*2.6)*(spinning?.25+.25*force:.4+force);
    const back=spinning?-(2+force*(1+Math.random()*3)):-Math.sign(ride.speed)*force*(1+Math.random()*3);
    const up=spinning?1.6+force*(1+Math.random()*2.2):.6+Math.random()*3.4*force;
    drop.p.set(x,y+.02,z);
    drop.v.set(sz*lateral+sx*back,up,-sx*lateral+sz*back);
    drop.life=2*drop.v.y/9.81;
   }
  }
  active.value=rings.some(w=>w.z<1);
  if(!active.value&&!drops.count)return rearWet;
  drops.count=0;
  for(const drop of pool){
   if((drop.life-=dt)<=0)continue;
   drop.v.y-=9.81*dt;
   drop.p.addScaledVector(drop.v,dt);
   dummy.position.copy(drop.p);
   const size=.035*Math.min(1,drop.life*8);
   dummy.scale.set(size,size*1.65,size);
   dummy.updateMatrix();
   drops.setMatrixAt(drops.count++,dummy.matrix);
  }
  drops.visible=drops.count>0;
  if(drops.visible){drops.instanceMatrix.needsUpdate=true;drops.computeBoundingSphere()}
  return rearWet;
 }
 return {mesh,drops,rings,update};
}
