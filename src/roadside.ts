import {Batch} from './courier-model';
import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {nearestRoute,ground,deepWater,bridgeAt} from './terrain';
import {distance,type RegionCooldown,type Site} from './career';
import type {Obstacle} from './world';

export class Roadside{
 site:Site|null=null;kind=0;private bike?:ReturnType<typeof createBike>;private marker?:T.Mesh<T.OctahedronGeometry,T.MeshBasicMaterial>;private next=0;
 readonly preparationMs:number;
 get activeCount(){return this.site?1:0}
 get preparingCount(){return 0}
 constructor(private scene:T.Scene){
  const start=performance.now();
  // There is only one roadside encounter at a time; retain one fully prepared rig.
  this.bike=createBike('urban');
  // Zero-intensity lights still participate in shader light counts.
  // This parked encounter never runs its engine/brakes, so exclude both lights.
  this.bike.root.traverse(o=>{if(o instanceof T.Light)o.visible=false});
  this.marker=new T.Mesh(new T.OctahedronGeometry(.18),new T.MeshBasicMaterial({color:0xffc767}));
  this.marker.position.y=2.25;this.bike.root.add(this.marker);
  this.bike.root.visible=false;scene.add(this.bike.root);
  this.preparationMs=performance.now()-start;
 }
 private distant?:T.Mesh<T.BufferGeometry,T.Material>;
 applyView(eye:T.Vector3,inView:(x:number,y:number,z:number,r:number)=>boolean){
  if(!this.bike||!this.site)return;
  const {root}=this.bike,{x,y,z}=root.position;
  const range=eye.distanceToSquared(root.position);
  const visible=range<75**2||inView(x,y+1,z,3);
  const far=!!this.distant&&range>85**2;
  root.visible=visible&&!far;
  if(this.distant)this.distant.visible=visible&&far;
 }
 async prepare(renderer:T.WebGLRenderer,camera:T.Camera){
  if(!this.bike)return;
  // Use the courier vertex clustering pass once, before gameplay.
  const root=this.bike.root;
  root.visible=true;
  this.bike.riderRig.update(0,0,10);
  root.updateMatrixWorld(true);
  const batch=new Batch(),origin=new T.Vector3();
  root.traverseVisible(o=>{if(o instanceof T.Mesh)batch.add(o,origin)});
  const mesh=batch.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  root.visible=mesh.visible=false;
  this.distant=mesh;this.scene.add(mesh);
  // compileAsync traverses the supplied model even when its root is hidden.
  await renderer.compileAsync(this.bike.root,camera,this.scene);
 }
 clear(){if(this.distant)this.distant.visible=false;if(this.bike)this.bike.root.visible=false;this.site=null;this.next=performance.now()+12000}
 dispose(){if(this.distant){this.distant.removeFromParent();this.distant.geometry.dispose();this.distant.material.dispose();this.distant=undefined}if(this.bike){this.bike.root.removeFromParent();disposeBike(this.bike);this.bike=undefined}this.site=null}
 update(player:Site,camera:T.Camera,blocks:Obstacle[],accepted:Site|null,busy:boolean,cooldowns:RegionCooldown[]){
  const cooling=(p:Site)=>cooldowns.some(c=>c.until>Date.now()&&distance(c,p)<300);
  if(this.site&&!accepted&&cooling(this.site)){this.clear();return}
  if(this.site&&(distance(player,this.site)>360||busy&&!accepted||accepted&&distance(accepted,this.site)>1))this.clear();
  if(this.site)return;
  let site=accepted;
  if(site&&distance(site,player)>280)return;
  if(!site){
   // Spawning searches routes and can spike a frame; try less often.
   if(busy||performance.now()<this.next)return;this.next=performance.now()+12000;
   const angle=Math.random()*Math.PI*2,r=70+Math.random()*150;
   const near=nearestRoute(player.x+r*Math.cos(angle),player.z+r*Math.sin(angle),80);
   if(near.distance>=80)return;
   const a=near.track.points[near.index],b=near.track.points[near.index+1],yaw=Math.atan2(b.x-a.x,b.z-a.z),side=(near.track.width/2+1)*(Math.random()<.5?-1:1);
   const x=near.x+side*Math.cos(yaw),z=near.z-side*Math.sin(yaw);site={x,z,name:'Motociclista'};
   const screen=new T.Vector3(x,ground(x,z)+1,z).project(camera);
   if(distance(player,site)<55||distance(player,site)>260||deepWater(x,z)||bridgeAt(x,z)||Math.abs(ground(x+1,z)-ground(x-1,z))>1||Math.abs(ground(x,z+1)-ground(x,z-1))>1||blocks.some(b=>distance(b,site!)<b.r+2)||cooling(site)||Math.abs(screen.x)<1.15&&Math.abs(screen.y)<1.15&&Math.abs(screen.z)<1)return;
   this.kind=Math.floor(Math.random()*3);
  }
  if(!this.bike)return;
  this.site=site;const root=this.bike.root;
  root.visible=true;root.rotation.set(0,0,0);root.scale.setScalar(1);
  this.bike.body.position.set(0,0,0);this.bike.body.rotation.set(0,0,0);
  this.bike.setSteering(0);this.bike.setSuspension(0,0);
  this.bike.wheels.forEach(w=>w.rotation.x=0);
  this.bike.riderRig.update(0,0,10);this.bike.riderRig.root.visible=true;
  this.bike.dirt.value=0;this.bike.cargo.visible=false;this.bike.pet.setUnlocked(false);
  const variant=Math.abs(Math.round(site.x+site.z))%3;this.bike.riderRig.setFullFace(variant===1);
  const jacket=this.bike.riderRig.torso.material as T.MeshStandardMaterial;jacket.color.setHex([0xffffff,0xb0ceec,0xe2ba9e][variant]);
  root.position.set(site.x,ground(site.x,site.z),site.z);const n=nearestRoute(site.x,site.z),a=n.track.points[n.index],b=n.track.points[n.index+1];root.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
  if(this.distant){this.distant.position.copy(root.position);this.distant.rotation.copy(root.rotation)}
 }
}
