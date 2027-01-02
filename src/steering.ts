import * as T from 'three';
import type {VehicleId} from './vehicles';

// Rake measured from vertical in the exported meshes (+Z is forward).
export const rakeDegrees:Record<VehicleId,number>={gsx750:23.8,twister:25,xt660r:27.5,saveiro:0,tiger660:25,tiger800:25,africaTwin:27.5,r1200gs:26,biz:26,r15:25.5,xj6:25,harley:30,yz450f:26,crf450r:26,ktm450:26,sahara:28.3,cg150:25.3,cub:26,pop:24,urban:26,caloi:24};

export function bindSteering(steering:T.Group,id:VehicleId){
 const rake=T.MathUtils.degToRad(rakeDegrees[id]);
 const axis=new T.Vector3(0,Math.cos(rake),-Math.sin(rake));
 // All bikes now use the steering crown as their pivot.
 return (angle:number)=>{steering.quaternion.setFromAxisAngle(axis,angle)};
}
