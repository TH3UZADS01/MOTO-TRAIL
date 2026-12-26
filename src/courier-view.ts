import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import {crossing,validDelivery,type Delivery,type Courier} from './couriers.mjs';
import {vehicles} from './vehicles';
import {groundWithSpeedHumps} from './speed-humps';

function build(r:Courier){
 const bike=createBike(r.bike);
 bike.applyStyle(r);
 applyBikeColor(bike,r.color||DEFAULT_COLORS[r.bike]);
 bike.riderRig.setOutfit({top:'motoboy'},{top:parseInt(r.vest.slice(1),16)});
 bike.cargo.visible=true;
 // Light counts are part of every lit shader's cache key, even at intensity zero.
 // Keep the emissive lenses, but never add a spotlight or brake light to the world.
 bike.root.traverse(o=>{if(o instanceof T.Light)o.visible=false});
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#11232b';ctx.fillRect(0,0,512,128);
 ctx.fillStyle=r.vest;ctx.fillRect(0,0,512,14);
 ctx.font='bold 72px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText(r.name,256,94,492);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const tag=new T.Mesh(new T.PlaneGeometry(.31,.078),new T.MeshStandardMaterial({map}));
 tag.position.set(0,.145,r.kit?.topCase?-.205:-.163);tag.rotation.y=Math.PI;
 bike.cargo.add(tag);
 return {bike,near:false};
}

// compileAsync links the world shaders, but buffers and maps normally upload
// on the first visible draw. Stage them offscreen while the bike is loaned.
export async function warmCourier(root:T.Group,renderer:T.WebGLRenderer,camera:T.Camera,scene:T.Scene){
 await renderer.compileAsync(root,camera,scene);
 if(root.parent)return;
 const stage=new T.Scene(),preview=new T.OrthographicCamera(-2,2,2,-2,.1,10);
 preview.position.z=4;
 const flat=new T.MeshBasicMaterial(),target=new T.WebGLRenderTarget(1,1);
 const previous=renderer.getRenderTarget();
 try{
  stage.overrideMaterial=flat;
  stage.add(root);
  root.traverseVisible(o=>{
   if(!(o instanceof T.Mesh))return;
   for(const mat of Array.isArray(o.material)?o.material:[o.material]){
    for(const texture of [mat.map,mat.normalMap,mat.roughnessMap,mat.emissiveMap])
     if(texture?.image&&texture.image.complete!==false)renderer.initTexture(texture);
   }
  });
  renderer.setRenderTarget(target);
  renderer.render(stage,preview);
 }finally{
  renderer.setRenderTarget(previous);
  stage.remove(root);
  flat.dispose();target.dispose();
 }
}

type Remote={previous:Delivery;pose:Delivery;at:number;last:number;owner:string};
type Model=ReturnType<typeof build>;
const known=(id:string)=>vehicles.some(v=>v.id===id);

export class CourierView{
 private models=new Map<string,Model>();
 private remote=new Map<string,Remote>();
 // At most two loaned bikes. Inactive models stay detached from the scene.
 private loans=new Map<string,Model>();
 async prepareLoans(riders:Courier[],compile:(root:T.Group)=>Promise<unknown>){
  const wanted=new Map(riders.map(r=>[JSON.stringify(r),r]));
  for(const [key,model] of this.loans)if(!wanted.has(key)){
   this.loans.delete(key);
   if(![...this.models.values()].includes(model))disposeBike(model.bike);
  }
  for(const [key,rider] of wanted){
   if(this.loans.has(key))continue;
   const model=build(rider);
   this.loans.set(key,model);
   await compile(model.bike.root);
  }
 }
 private release(model:Model){
  model.bike.root.removeFromParent();
  model.near=false;
  if(![...this.loans.values()].includes(model))disposeBike(model.bike);
 }
 private pending=new Set<string>();
 constructor(private scene:T.Object3D,private horn:()=>void,private listener:()=>{x:number;z:number}){}
 private mount(key:string,rider:Courier){
  if(this.models.has(key))return;
  // Remote riders may have identical equipment but must never share a transform.
  const model=(!key.includes('/')&&this.loans.get(JSON.stringify(rider)))||build(rider);
  // A new dispatch may arrive before the next render retires the previous trip.
  for(const [old,v] of this.models)if(v===model){this.models.delete(old);model.near=false}
  model.bike.root.visible=false;
  this.scene.add(model.bike.root);
  this.models.set(key,model);
 }
 // Prepare local bikes in the freight menu or during loading, never on map open.
 prepare(poses:Delivery[]){
  for(const p of poses)this.mount(p.id,p.rider);
 }
 receive(entries:unknown,at:number){
  if(!this.remote.size&&!entries)return;
  if(Array.isArray(entries)&&entries.length<=8)for(const e of entries){
   if(typeof e?.owner!=='string'||!validDelivery(e.delivery,known))continue;
   const pose=e.delivery,key=e.owner+'/'+pose.id,prior=this.remote.get(key);
   this.remote.set(key,{owner:e.owner,previous:prior?.pose??pose,pose,at,last:prior?.at??at});
  }
  for(const [key,v] of this.remote)if(v.at!==at)this.remote.delete(key);
 }
 private show(key:string,p:Delivery,dt:number,night:number,eye:{x:number;z:number},prev=p,t=1){
  const x=prev.x+(p.x-prev.x)*t,z=prev.z+(p.z-prev.z)*t;
  const d2=(eye.x-x)**2+(eye.z-z)**2;
  const v=this.models.get(key);
  if(!v){
   if(d2>450**2||this.pending.has(key))return;
   this.pending.add(key);
   const load=()=>{
    if(!this.pending.delete(key))return;
    if(typeof document!=='undefined'&&document.querySelector?.('dialog.world-chart[open]'))return;
    this.mount(key,p.rider);
   };
   if(typeof requestIdleCallback==='function')requestIdleCallback(load,{timeout:500});
   else setTimeout(load,0);
   return;
  }
  const {bike}=v;
  bike.root.visible=d2<300**2;
  if(!bike.root.visible){v.near=false;return}
  const delta=p.heading-prev.heading;
  const yaw=prev.heading+Math.atan2(Math.sin(delta),Math.cos(delta))*t;
  const y=prev.y+(p.y-prev.y)*t,dx=Math.sin(yaw)*.7,dz=Math.cos(yaw)*.7;
  const front=groundWithSpeedHumps(x+dx,z+dz,y),rear=groundWithSpeedHumps(x-dx,z-dz,y);
  bike.root.position.set(x,(front+rear)/2,z);
  bike.root.rotation.set(-Math.atan2(front-rear,1.4),yaw,0,'YXZ');
  bike.roll(p.speed*dt,false);
  bike.riderRig.update(p.speed,0,dt,false,0,0,false,0,0,false);
  bike.headlight.update(night,true,false);
  const pos=this.listener();
  if(crossing(v,Math.hypot(pos.x-x,pos.z-z),p.speed))this.horn();
 }
 render(poses:Delivery[],local:string|undefined,clock:number,dt:number,night:number,eye:{x:number;z:number}){
  if(!poses.length&&!this.remote.size&&!this.models.size&&!this.pending.size)return;
  const active=(key:string)=>this.remote.has(key)||poses.some(p=>p.id===key);
  for(const key of this.pending)if(!active(key))this.pending.delete(key);
  for(const [key,v] of this.models)if(!active(key)){
   this.release(v);this.models.delete(key);
  }
  for(const pose of poses)this.show(pose.id,pose,dt,night,eye);
  for(const [key,r] of this.remote){
   if(r.owner===local)continue;
   const t=T.MathUtils.clamp((clock-120-r.last)/Math.max(1,r.at-r.last),0,1);
   this.show(key,r.pose,dt,night,eye,r.previous,t);
  }
 }
 clear(keepLoans=false){
  if(!keepLoans){
   for(const model of this.loans.values())if(![...this.models.values()].includes(model))disposeBike(model.bike);
   this.loans.clear();
  }
  this.remote.clear();this.pending.clear();
  for(const v of this.models.values())this.release(v);
  this.models.clear();
 }
}
