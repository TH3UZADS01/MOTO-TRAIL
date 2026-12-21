import * as T from 'three';
import type {Ride} from './riding';
import type {oilEffects} from './oil';

type Effects=ReturnType<typeof oilEffects>;
export function oilLamp(e:Effects,lean:number,pitch:number,time:number){
 return e.limp||e.low&&(Math.abs(lean)>.1||pitch>.025)&&Math.sin(time*12)>0;
}

export function oilVisuals(scene:T.Scene){
 const stains=Array.from({length:6},()=>{
  const mesh=new T.Mesh(new T.CircleGeometry(1,14),new T.MeshBasicMaterial({
   color:0x170f09,transparent:true,opacity:.74,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
  }));
  mesh.visible=false;scene.add(mesh);
  return {mesh,life:0};
 });
 let spot=0,parked=0,last=0;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const c=canvas.getContext('2d')!,g=c.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,'white');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,64,64);
 const map=new T.CanvasTexture(canvas);
 const puffs=Array.from({length:12},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map,color:0x9cbef7,transparent:true,depthWrite:false}));
  scene.add(sprite);sprite.visible=false;
  return {sprite,age:1,x:0,z:0};
 });
 return (ride:Ride,e:Effects|undefined,visible:boolean,dt:number)=>{
  const m=ride.equipment.maintenance;
  const stopped=visible&&m?.leak&&m.oilLevel>0&&!ride.airborne&&Math.abs(ride.speed)<.1;
  if(!stopped)parked=0;
  else{
   if(!parked)spot=(spot+1)%stains.length;
   parked+=dt;
   const s=stains[spot],r=Math.min(.15,parked*.022);
   s.mesh.position.set(ride.x,ride.y+.012,ride.z);
   s.mesh.rotation.set(-Math.PI/2-ride.pitch,0,0);
   s.mesh.rotation.y=ride.heading;
   s.mesh.rotation.order='YXZ';
   s.mesh.scale.set(r,r*.7,1);s.life=30;
  }
  for(const s of stains){
   s.life=Math.max(0,s.life-dt);s.mesh.visible=s.life>0;
   s.mesh.material.opacity=.74*Math.min(1,s.life/5);
  }
  const burning=visible&&ride.engine.running&&m&&
   (e?.empty2T||ride.spec.id!=='caloi'&&!m.leak&&ride.equipment.motor<50&&ride.engineThrottle>.7);
  last-=dt;
  if(burning&&last<=0){
   const puff=puffs.find(p=>p.age>=1);
   if(puff){
    const x=Math.sin(ride.heading),z=Math.cos(ride.heading);
    puff.sprite.position.set(ride.x-x*.8+z*.18,ride.y+.38,ride.z-z*.8-x*.18);
    puff.age=0;puff.x=-x;puff.z=-z;last=e?.empty2T?.09:.16;
   }
  }
  for(const p of puffs){
   p.age+=dt;p.sprite.visible=p.age<1;
   if(!p.sprite.visible)continue;
   p.sprite.position.x+=p.x*dt;p.sprite.position.z+=p.z*dt;p.sprite.position.y+=dt*.45;
   p.sprite.scale.setScalar(.18+p.age*.8);
   p.sprite.material.opacity=(1-p.age)*.54;
  }
 };
}
