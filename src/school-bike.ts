import * as T from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {schoolDoor,start} from './driving-school';
import type {OnFoot} from './on-foot';
import type {Obstacle} from './obstacle';
import {Ride} from './riding';
import {getVehicle} from './vehicles';
import {ground} from './terrain';
import type {createBike} from './vehicle-models';

export const schoolYellow='#ffcc00';

// Returning from a lesson is independent of whether the personal bike's
// saved parking spot could be restored during world loading.
export function returnToSchool(foot:OnFoot,ride:Ride,obstacles:readonly Obstacle[]){
 ride.engine.stop();
 ride.speed=0;
 if(!foot.stored&&Math.hypot(ride.x-schoolDoor.x,ride.z-schoolDoor.z)<1.6){
  ride.x=schoolDoor.x+4;ride.z=schoolDoor.z;ride.heading=Math.PI;
  ride.y=ground(ride.x,ride.z);ride.contact();
 }
 foot.disembark(schoolDoor.x,schoolDoor.z,Math.PI,obstacles);
}

// Keep the training tank and equipment separate from the career.
export function schoolRide(){
 const ride=new Ride();
 ride.spec=getVehicle('cg150');
 ride.x=start.x;ride.z=start.z;ride.y=ground(ride.x,ride.z);ride.heading=start.heading;
 ride.engine.reset(ride.spec.idleRpm);
 ride.engine.ignition='running';
 ride.contact();
 return ride;
}

export function markSchoolBike(bike:ReturnType<typeof createBike>){
 for(const material of bike.paintMaterials)material.color.set(schoolYellow);
 const tank=bike.body.getObjectByName('Body_Paint') as T.Mesh;
 // Project in bike-local space so each decal follows the curved tank.
 const surface=new T.Mesh(tank.geometry,tank.material);
 let map:T.CanvasTexture|undefined;
 if(typeof document!=='undefined'){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#101717';ctx.fillRect(0,0,512,128);
  ctx.fillStyle=schoolYellow;ctx.textAlign='center';ctx.font='900 109px Arial';
  ctx.fillText('DETRAN',256,103,490);
  map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 }
 const material=new T.MeshBasicMaterial({map:map??null,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide});
 for(const side of [-1,1]){
  const geometry=new DecalGeometry(surface,new T.Vector3(side*.163,.806,.133),
   new T.Euler(0,side*Math.PI/2,0),new T.Vector3(.19,.054,.145));
  const decal=new T.Mesh(geometry,material);decal.name='DETRAN';tank.add(decal);
 }
}
