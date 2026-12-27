import * as T from 'three';
import {trafficSuspension} from './traffic-suspension';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {TRAFFIC_TRUCK,TRUCK_PAINTS} from '../server/traffic-vehicles.mjs';

export const truckHeadlamps={x:.86,y:1.21,z:3.70};
const cabPanels=['Cab_Paint2_0','Door_Paint2_0'];
type Part=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;

// The GLB batches all tires and all rims. Partition their triangles in the
// original rest pose so each wheel has its own pivot and retains its material.
function splitWheels(source:Part){
 const baked=source.geometry.clone().applyMatrix4(source.matrixWorld);
 const position=baked.getAttribute('position'),index=baked.index!;
 const groups=Array.from({length:6},()=>({indices:[] as number[],bounds:new T.Box3()}));
 const point=new T.Vector3();
 for(let i=0;i<index.count;i+=3){
  const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
  const x=position.getX(a)+position.getX(b)+position.getX(c);
  const z=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
  const axle=z>0?0:z>-1.2?1:2;
  const {indices,bounds}=groups[axle*2+(x>0?1:0)];
  indices.push(a,b,c);
  for(const vertex of [a,b,c])bounds.expandByPoint(point.fromBufferAttribute(position,vertex));
 }
 return groups.map(({indices,bounds})=>{
  if(!indices.length)throw new Error('Roda ausente no modelo do caminhão');
  const geometry=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(baked.attributes))geometry.setAttribute(name,attribute);
  geometry.setIndex(indices);
  geometry.boundingBox=bounds;
  geometry.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
  return new T.Mesh(geometry,source.material);
 });
}

export function prepareTrafficTruck(source:T.Group){
 source.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(source,true);
 const centre=bounds.getCenter(new T.Vector3());
 const scale=2*TRAFFIC_TRUCK.l/(bounds.max.z-bounds.min.z);
 const root=new T.Group();
 root.name='Traffic truck';
 root.position.set(-centre.x*scale,-bounds.min.y*scale,-centre.z*scale);
 root.scale.setScalar(scale);
 root.add(source);

 const tires=source.getObjectByName('Wheels_Tire_0') as Part;
 const rims=source.getObjectByName('Wheels_Rims_0') as Part;
 const tireParts=splitWheels(tires),rimParts=splitWheels(rims);
 tires.removeFromParent();rims.removeFromParent();
 const radius=tireParts.map(tire=>(tire.geometry.boundingBox!.max.y-tire.geometry.boundingBox!.min.y)*scale/2);
 for(const [i,tire] of tireParts.entries()){
  const steer=new T.Group(),spin=new T.Group();
  steer.name='TruckSteer'+i;
  spin.name='TruckWheel'+i;
  tire.geometry.boundingBox!.getCenter(steer.position);
  for(const part of [tire,rimParts[i]]){
   part.position.copy(steer.position).negate();
   spin.add(part);
  }
  steer.add(spin);
  root.add(steer);
 }
 root.traverse(part=>{
  if(part instanceof T.Mesh)part.castShadow=part.receiveShadow=true;
 });

 return {
  create(){
   const model=root.clone(true);
   const panels=cabPanels.map(name=>model.getObjectByName(name) as Part);
   const cabPaint=panels[0].material.clone();
   for(const panel of panels)panel.material=cabPaint;
   const head=model.getObjectByName('BumperInterior_Light_white_0') as Part;
   const tail=model.getObjectByName('Chassis_Light_red_0') as Part;
   head.material=head.material.clone();
   tail.material=tail.material.clone();
   tail.material.emissiveIntensity=0;
   const wheels=radius.map((_,i)=>model.getObjectByName('TruckWheel'+i)!);
   const frontWheels=[0,1].map(i=>model.getObjectByName('TruckSteer'+i)!);
   let paint=-1;
   return {
    model,cabPaint,lamps:head.material,brakeLamps:tail.material,wheels,frontWheels,
    settle:trafficSuspension(model,wheels,radius),
    setPaint(index:number){
     if(index===paint)return;
     paint=index;
     cabPaint.color.setHex(TRUCK_PAINTS[index]);
    },
    animate(speed:number,dt:number,steer:number){
     for(const wheel of frontWheels)wheel.rotation.y=steer;
     if(speed&&dt)for(let i=0;i<wheels.length;i++)wheels[i].rotateX(speed*dt/radius[i]);
    },
   };
  },
 };
}

let loaded:Promise<ReturnType<typeof prepareTrafficTruck>>|undefined;
export function loadTrafficTruck(){
 return loaded??=new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/low_poly_truck.glb')
  .then(asset=>prepareTrafficTruck(asset.scene)).catch(error=>{loaded=undefined;throw error});
}
