import {createSaveiro} from './saveiro';
import {BODY_TUNING} from './body-control';
import {touringKit} from './touring-kit';
import {bindBikeStyle,rimFits} from './bike-style';
import {mountPlate} from './bike-plate';
import {plate} from './license';
import {bindMirrors} from './bike-mirrors';
import {createImportedBike} from './imported-bike';
import {bindSteering,rakeDegrees} from './steering';
import {bindDirt} from './bike-dirt';
import {makeHeadlight} from './headlight';
import {bindInstruments} from './instruments';
import {bindHandlebarLevers} from './handlebar-levers';
import {createSahara} from './sahara';
import {createCG150} from './cg150';
import {createCub} from './cub';
import * as T from 'three';
import {createPop} from './vehicle';
import {getVehicle,motocross450,type VehicleId} from './vehicles';
import {CARAMELO_PET_TUNING,createCarameloPet} from './caramelos-mission';
// Neutral tyre contact offsets (rear / front, metres) measured at parkLean.
const contactOffsets:Record<VehicleId,[number,number]>={
 sahara:[-.0022,-.0007],cg150:[-.0054,.0199],pop:[0,.0054],cub:[-.0036,-.0018],
 urban:[0,0],caloi:[-.00115,.00015],gsx750:[-.0098,-.0036],twister:[-.0056,-.0025],
 r1200gs:[-.0016,-.0039],xt660r:[-.0055,-.003],saveiro:[0,0],tiger660:[-.0031,.0009],tiger800:[-.0052,.0001],africaTwin:[-.0041,-.0006],biz:[-.0017,-.0008],r15:[-.0028,-.0013],xj6:[-.0043,-.0023],harley:[-.0051,.0002],yz450f:[-.00358,-.00155],crf450r:[-.00358,-.00155],ktm450:[-.0051,-.0041]
};
function baseBike(id:VehicleId){
 if(id==='saveiro')return createSaveiro();
 if(id==='sahara')return createSahara();
 if(id==='cub')return createCub();
 if(id==='cg150')return createCG150();
 if(id==='pop')return createPop();
 return createImportedBike(id);
}
export function createBike(id:VehicleId='pop',registration=plate('Moto Trail',id)){
 const bike=baseBike(id),brakeLight=createBrakeLight(bike.body,bike.wheels[0].position.z-(id==='pop'?.115:id==='cg150'?.135:id==='cub'?.14:id==='sahara'?.16:(id==='ktm450'||id==='yz450f'||id==='crf450r')?.18:0),id==='r1200gs'||id==='gsx750'?.08:1);
 const pickup=(bike as {pickup?:ReturnType<typeof createSaveiro>['pickup']}).pickup;
 if(motocross450(id)){
  brakeLight.lens.position.set(0,.97,-.99);
  brakeLight.lens.scale.set(.056,.015,.016);
  brakeLight.glow.position.set(0,.97,-1.02);
 }
 if(id!=='gsx750'&&id!=='harley')bike.riderRig.setExtraTuckPitch(.29);
 // The deployed foot ends on the ground after the chassis rolls onto its stand.
 const spec=getVehicle(id),stand=new T.Group();
 const hinge=new T.Vector3(.095,spec.wheelRadius*.79,-spec.wheelbase*.13);
 const tip=new T.Vector3(.29+spec.wheelbase*.07,.012,hinge.z+.08)
  .applyAxisAngle(new T.Vector3(0,0,1),BODY_TUNING.parkLean);
 const shaft=tip.clone().sub(hinge),metal=new T.MeshStandardMaterial({color:0x33383b,metalness:.62});
 const leg=new T.Mesh(new T.CylinderGeometry(.014,.011,shaft.length(),8),metal);
 leg.position.lerpVectors(hinge,tip,.5);
 leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),shaft.normalize());
 const footplate=new T.Mesh(new T.BoxGeometry(.072,.024,.09),metal);
 footplate.position.copy(tip);footplate.rotation.z=BODY_TUNING.parkLean;
 stand.add(leg,footplate);stand.visible=false;bike.body.add(stand);
 const passengerPetAnchor=new T.Group();passengerPetAnchor.name='passenger-pet-anchor';
 // Saddle, rack height and longitudinal centres measured in neutral chassis space.
 const mounts:Record<VehicleId,[number,number,number,number]>={
  pop:[.857,-.66,.868,-1.00], cub:[.854,-.65,.866,-.99],
  cg150:[.891,-.67,.946,-1.04], biz:[.826,-.584,.84,-.91], r15:[.906,-.63,.927,-.915], xj6:[.934,-.69,.97,-1.03], harley:[.834,-.61,.96,-1.07], yz450f:[1.012,-.54,1.045,-.89],crf450r:[1.012,-.54,1.045,-.89],ktm450:[1.03,-.565,1.06,-.90], sahara:[1.073,-.655,1.145,-1.055],
  urban:[.838,-.603,.899,-.975], caloi:[.819,-.488,.821,-.864],
  gsx750:[.9,-.65,.93,-.95],twister:[.905,-.68,.916,-1.055], xt660r:[1,-.675,1.04,-1.045],saveiro:[.52,.065,.58,-1.45],tiger660:[1.005,-.579,1.052,-.941],tiger800:[1,-.68,1.03,-1.05],africaTwin:[1.00,-.54,1.025,-.88],r1200gs:[1.077,-.70,1.107,-1.09]
 };
 const [passengerY,passengerZ,rackY,tailZ]=mounts[id];
 // Keep the forward edge of the widest lid clear of the pet on short tails.
 const petZ=passengerZ-(id==='africaTwin'?.102:(id==='ktm450'||id==='yz450f'||id==='crf450r')?.078:id==='biz'?.052:id==='harley'?.032:0);
 const rackZ=Math.min(tailZ,petZ-.368-(id==='caloi'?.10:0));
 const passengerSeat=new T.Object3D();
 passengerSeat.name='passenger-seat';
 passengerSeat.position.set(0,passengerY,passengerZ-(id==='africaTwin'||id==='caloi'?.13:.025));
 if(pickup){passengerSeat.position.set(-.331,.51,.062);passengerSeat.userData.cabin=true}
 bike.body.add(passengerSeat);
 if(pickup)passengerPetAnchor.position.copy(passengerSeat.position);
 else passengerPetAnchor.position.set(0,passengerY,petZ);
 passengerPetAnchor.rotation.set(CARAMELO_PET_TUNING.rotation.x,CARAMELO_PET_TUNING.rotation.y,CARAMELO_PET_TUNING.rotation.z);
 passengerPetAnchor.scale.setScalar(CARAMELO_PET_TUNING.scale);bike.body.add(passengerPetAnchor);
 const pet=createCarameloPet(passengerPetAnchor);
 // A small passenger pad supports all four paws on sloping or narrow saddles.
 const pad=new T.Mesh(new T.BoxGeometry(.22,.036,id==='caloi'?.33:.24),new T.MeshStandardMaterial({color:0x33332e,roughness:.9}));
 pad.position.set(0,-.016,id==='caloi'?.045:0);pet.group.add(pad);pad.visible=!pickup;
 const fixedFairing=!!pickup||id==='tiger660'||id==='tiger800'||id==='r15'||id==='gsx750'||id==='sahara'||id==='pop'||id==='r1200gs'||id==='africaTwin';
 const mount=fixedFairing?bike.body:bike.steering;
 const lensName=fixedFairing?'Body_Headlamp':id==='cg150'?'Steering_HeadlampGlass':'Steering_Headlamp';
 const headlight=motocross450(id)?undefined:makeHeadlight(mount,lensName);
 const cargo=new T.Group();cargo.visible=false;
 cargo.position.set(0,rackY,rackZ);
 const shell=new T.MeshStandardMaterial({color:0x293036,roughness:.72});
 // Two rails extend the rear carrier beneath the mounting plate.
 for(const side of [-1,1]){
  const rail=new T.Mesh(new T.BoxGeometry(.026,.035,.23),shell);
  rail.position.set(side*.08,-.047,.085);cargo.add(rail);
  const front=new T.Vector3(side*.085,passengerY-rackY-.095,passengerZ-rackZ+.045);
  const rear=new T.Vector3(side*.08,-.054,.04),direction=rear.clone().sub(front);
  const brace=new T.Mesh(new T.BoxGeometry(.023,direction.length(),.024),shell);
  brace.position.copy(front).lerp(rear,.5);
  brace.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());cargo.add(brace);
 }
 for(const [w,h,d,y] of [[.22,.055,.33,0],[.36,.24,.32,.146],[.38,.045,.34,.285]]){
  const piece=new T.Mesh(new T.BoxGeometry(w,h,d),shell);piece.position.y=y;piece.castShadow=true;
  piece.name='factory-case';
  cargo.add(piece);
 }
 bike.body.add(cargo);

 // Measure each rolling radius from the neutral contact plane, including
 // the front fork's parent transform. Leave the calibrated gearing alone.
 const radii=bike.wheels.map((wheel,i)=>wheel.position.y+(i===1?bike.steering.position.y:0));
 const paintStyle=bindBikeStyle(bike.wheels,rimFits[id],bike.paintMaterials,shell);
 const levers=pickup?[]:bindHandlebarLevers(id,bike.steering,bike.riderRig);
 const mirrors=pickup?{apply:()=>{},reflect:pickup.reflect}:bindMirrors(id,bike,baseBike);
 function applyStyle(style:import('./bike-style').BikeStyle={}){
  paintStyle(style);touring.apply(style);mirrors.apply(style.mirrors,id==='tiger660'?style.kit?.guards==='none':style.kit?.guards==='on');
 }
 const instruments=bindInstruments(id,bike.body,bike.steering);
 instruments(0,0);
 const dirt=bindDirt(bike.body,[bike.rider,passengerPetAnchor,...(headlight?[headlight.lens]:[]),brakeLight.lens],bike.wheels);
 const touring=pickup?{apply:()=>{},occupy:()=>{},oilLight:()=>{},gps:()=>{},dispose:()=>{}}:touringKit(id,bike,rimFits[id],cargo,passengerPetAnchor,passengerY,passengerZ,headlight,brakeLight.lens,shell);
 const licensePlate=mountPlate(bike.body,id,registration);
 function roll(distance:number,rearLocked:boolean,rearDistance=distance){
  bike.wheels.forEach((wheel,i)=>{if(i!==0||!rearLocked)wheel.rotation.x+=(i===0?rearDistance:distance)/radii[i]});
 }
 const rearRest=bike.wheels[0].position.clone(),frontRest=bike.wheels[1].position.clone();
 const frontAssembly=bike.steering.getObjectByName('FrontSuspension'),rearAssembly=bike.body.getObjectByName('RearSuspension');
 // The Sahara exports its upper fork tubes separately; these stay at the crown.
 if(frontAssembly)for(const part of [...frontAssembly.children]){
  if(part.name.includes('ForkStanchion'))bike.steering.add(part);
 }
 const rake=Math.tan(T.MathUtils.degToRad(rakeDegrees[id])),armLength=getVehicle(id).wheelbase*.42;
 const pivot=rearRest.clone().add(new T.Vector3(0,.04,armLength)),axis=new T.Vector3(1,0,0);
 function setSuspension(front:number,rear:number){
  if(pickup){bike.wheels[0].position.y=.298+rear;bike.wheels[1].position.y=.298+front;return}
  const dz=-front*rake;
  bike.wheels[1].position.copy(frontRest);bike.wheels[1].position.y+=front;bike.wheels[1].position.z+=dz;
  frontAssembly?.position.set(0,front,dz);
  const angle=Math.asin(rear/armLength);
  bike.wheels[0].position.copy(rearRest).sub(pivot).applyAxisAngle(axis,angle).add(pivot);
  if(rearAssembly){
   rearAssembly.rotation.x=angle;
   rearAssembly.position.copy(pivot).applyAxisAngle(axis,angle).negate().add(pivot);
  }
 }
 return {...bike,pickup,radii,instruments,reflectMirrors:mirrors.reflect,levers,touring,licensePlate,stand,contactOffsets:contactOffsets[id],applyStyle,setSuspension,headlight,brakeLight,passengerSeat,passengerPetAnchor,pet,cargo,dirt,roll:pickup?.roll??roll,setSteering:pickup?.setSteering??bindSteering(bike.steering,id)};
}
function createBrakeLight(body:T.Group,rearZ:number,glowScale=1){
 const imported=body.getObjectByName('Body_TailLens') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined;
 const material=imported?.material??new T.MeshStandardMaterial({color:0x9b1010,roughness:.28});
 material.emissive.setHex(0xff1010);material.emissiveIntensity=.12;
 const lens=imported??new T.Mesh(new T.SphereGeometry(1,16,10),material);
 if(!imported){lens.name='brake-light';lens.position.set(0,.69,rearZ-.16);lens.scale.set(.09,.045,.025);body.add(lens)}
 const glow=new T.PointLight(0xff1717,0,2.4,2);glow.position.set(0,.69,rearZ-.2);glow.name='brake-light-glow';body.add(glow);
 if(imported?.geometry.boundingBox){imported.geometry.boundingBox.getCenter(glow.position);glow.position.z=imported.geometry.boundingBox.min.z-.035}
 let intensity=0;
 return {lens,glow,update(brake:number,dt:number){const target=T.MathUtils.clamp(brake,0,1);intensity=T.MathUtils.lerp(intensity,target,1-Math.exp(-18*Math.max(0,dt)));material.emissiveIntensity=.12+intensity*2.8;glow.intensity=intensity*1.6*glowScale}};
}
export function disposeBike(bike:ReturnType<typeof createBike>){bike.touring.dispose();const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();bike.root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}});geometries.forEach(g=>g.dispose());materials.forEach(m=>{if(m instanceof T.MeshStandardMaterial){if(m.map)textures.add(m.map);if(m.roughnessMap)textures.add(m.roughnessMap)}m.dispose()});textures.forEach(t=>{if(!t.userData.sharedAsset)t.dispose()});}
