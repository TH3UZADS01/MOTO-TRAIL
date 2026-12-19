import {Vector3,type PerspectiveCamera} from 'three';

export const photoKeys={
 KeyW:'Frente',KeyS:'Trás',KeyA:'Esquerda',KeyD:'Direita',KeyE:'Subir',KeyQ:'Descer',
};
export type PhotoKey=keyof typeof photoKeys;

export class PhotoCamera {
 yaw=0;
 pitch=0;
 zoom=1;
 private offset=new Vector3();
 private forward=new Vector3();
 private step=new Vector3();
 private held=new Map<string,PhotoKey>();
 private taps=new Set<PhotoKey>();

 drag(dx:number,dy:number){
  this.yaw-=dx*2/this.zoom;
  this.pitch=Math.max(-1.25,Math.min(1.25,this.pitch-dy*1.5/this.zoom));
 }
 press(source:string,key:PhotoKey){
  this.held.set(source,key);
  this.taps.add(key);
 }
 release(source:string){this.held.delete(source)}
 stop(){this.held.clear();this.taps.clear()}
 reset(){
  this.stop();this.offset.set(0,0,0);
  this.yaw=this.pitch=0;this.zoom=1;
 }
 update(view:PerspectiveCamera,base:PerspectiveCamera,dt:number){
  view.copy(base,false);
  view.rotateY(this.yaw);view.rotateX(this.pitch);
  view.zoom*=this.zoom;view.updateProjectionMatrix();
  if(this.held.size||this.taps.size){
   const active=new Set([...this.held.values(),...this.taps]);
   this.taps.clear();
   const axis=(a:PhotoKey,b:PhotoKey)=>Number(active.has(a))-Number(active.has(b));
   const f=axis('KeyW','KeyS'),r=axis('KeyD','KeyA'),up=axis('KeyE','KeyQ');
   // Keep height independent of the tilt of the viewfinder.
   this.forward.set(0,0,-1).applyQuaternion(view.quaternion).setY(0).normalize();
   const {x,z}=this.forward;
   this.step.set(x*f-z*r,up,z*f+x*r).normalize();
   this.offset.addScaledVector(this.step,Math.min(dt,.1)*5/this.zoom);
  }
  view.position.add(this.offset);
 }
}
