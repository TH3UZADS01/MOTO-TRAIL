import * as T from 'three';
import {trafficSuspension} from './traffic-suspension';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const palette=[0xf4f1e7,0x26272a,0xbdc4c6,0x666a70,0xbb3631,0x315887,0x335c49,0xd87b36];

export function prepareTrafficCar(source:T.Group){
  const box=new T.Box3().setFromObject(source,true);
  // The headlights face +Z. The four axle nodes are already aligned to local X.
  const scale=4/(box.max.z-box.min.z);
  source.scale.setScalar(scale);
  source.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);
  source.traverse(part=>{
    if(part instanceof T.Mesh){
      part.castShadow=true;
      part.receiveShadow=true;
    }
  });
  const paint=(source.getObjectByName('Object_4') as T.Mesh).material as T.MeshStandardMaterial;
  const paints=palette.map(color=>{const m=paint.clone();m.color.setHex(color);return m;});
  const headlights=(source.getObjectByName('Object_8') as T.Mesh).material as T.MeshStandardMaterial;
  return {
    headlights,paints,
    create(){
      const model=source.clone(true);
      const body=model.getObjectByName('Object_4') as T.Mesh;
      const lamps=headlights.clone();
      lamps.emissive.setHex(0xffeac4);
      model.traverse(node=>{if(node instanceof T.Mesh&&node.material===headlights)node.material=lamps});
      const tail=model.getObjectByName('Object_7') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const brakeLamps=tail.material.clone();
      brakeLamps.emissive.setHex(0xff2222);
      brakeLamps.emissiveMap=brakeLamps.map;
      brakeLamps.emissiveIntensity=0;
      tail.material=brakeLamps;
      const wheels=['Object_14','Object_18','Object_22','Object_26'].map(name=>model.getObjectByName(name)!.parent!);
      const frontWheels=wheels.filter(wheel=>wheel.position.z>0).map(wheel=>{
        const pivot=new T.Group();
        pivot.position.copy(wheel.position);
        wheel.parent!.add(pivot);
        pivot.add(wheel);
        wheel.position.set(0,0,0);
        return pivot;
      });
      const radius=.827*scale;
      const settle=trafficSuspension(model,wheels,wheels.map(()=>radius));
      return {model,body,lamps,brakeLamps,wheels,frontWheels,radius,settle};
    }
  };
}
let loaded:Promise<ReturnType<typeof prepareTrafficCar>>|undefined;
export function loadTrafficCar(){
  return loaded??=new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/classic_muscle_car.glb')
    .then(asset=>prepareTrafficCar(asset.scene)).catch(error=>{loaded=undefined;throw error});
}
