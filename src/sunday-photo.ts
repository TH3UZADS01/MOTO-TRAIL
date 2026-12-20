import * as T from 'three';
import {distance} from './career';
import type {MapPoint} from './navigation';

export type Capture={
 camera:T.PerspectiveCamera;scene:T.Scene;player:MapPoint;bike:T.Object3D;
 speed:number;parked:boolean;
};

// Only called on shutter release. Sample wheels, frame and tank, rejecting silhouettes
// hidden behind other visible surfaces. The character alone must never count as a bike.
function framed(root:T.Object3D,c:Capture){
 const camera=c.camera;
 if(!root.visible||camera.position.distanceTo(root.position)>28)return false;
 const meshes:T.Mesh[]=[];
 c.scene.traverseVisible(o=>{
  if(!(o instanceof T.Mesh)||!camera.layers.test(o.layers))return;
  const m=Array.isArray(o.material)?o.material[0]:o.material;
  if(!m?.visible||m.transparent&&m.opacity<.55)return;
  if(o instanceof T.InstancedMesh){
   if(!o.boundingSphere)o.computeBoundingSphere();
  }else if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
  const sphere=o instanceof T.InstancedMesh?o.boundingSphere:o.geometry.boundingSphere;
  if(sphere&&sphere.clone().applyMatrix4(o.matrixWorld).distanceToPoint(camera.position)<30)meshes.push(o);
 });
 const ray=new T.Raycaster();
 // The player's bike is on a separate layer so it can be hidden in mirrors.
 ray.layers.mask=camera.layers.mask;
 let hits=0;
 // Include the fork, headlight and tail when a person covers part of the frame.
 for(const [y,z] of [[.32,-.58],[.32,.58],[.46,0],[.72,-.25],[.63,.38],[.52,.62],[.85,.5],[.65,-.65]]){
  const sample=new T.Vector3(0,y,z).applyMatrix4(root.matrixWorld);
  const screen=sample.clone().project(camera);
  if(Math.abs(screen.x)>.97||Math.abs(screen.y)>.97||Math.abs(screen.z)>1)continue;
  ray.setFromCamera(new T.Vector2(screen.x,screen.y),camera);
  ray.far=camera.position.distanceTo(sample)+.5;
  let o:T.Object3D|null=ray.intersectObjects(meshes,false)[0]?.object??null;
  while(o&&o!==root&&o.name!=='animated-rider')o=o.parent;
  if(o===root&&++hits>=3)return true;
 }
 return false;
}
export function rejectPhoto(c:Capture,pop:T.Object3D|undefined,both:boolean){
 if(!pop?.visible||distance(c.player,pop.position)>20)return 'Aproxime-se da Pop de Firmino.';
 if(both){
  if(!c.parked||Math.abs(c.speed)>.2)return 'Estacione as motocicletas antes de fotografar.';
  if(distance(pop.position,c.bike.position)>6)return 'Aproxime sua moto da Pop de Firmino. A distância máxima é de 6 m.';
 }
 if(!framed(pop,c)||both&&!framed(c.bike,c))return both?'As duas motos precisam aparecer na foto.':'Enquadre a Pop de Firmino.';
}
