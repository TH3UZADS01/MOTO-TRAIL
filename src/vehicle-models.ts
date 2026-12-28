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
import {createRider} from './rider';
import * as T from 'three';
import {createPop} from './vehicle';
import {getVehicle,type VehicleId} from './vehicles';
import {CARAMELO_PET_TUNING,createCarameloPet} from './caramelos-mission';
// Neutral tyre contact offsets (rear / front, metres) measured at parkLean.
const contactOffsets:Record<VehicleId,[number,number]>={
 sahara:[-.0022,-.0007],cg150:[-.0054,.0199],pop:[0,.0054],cub:[-.0036,-.0018],
 urban:[0,0],caloi:[0,0],gsx750:[-.0098,-.0036],twister:[-.0056,-.0025],
 r1200gs:[-.0016,-.0039],xt660r:[-.0055,-.003],tiger800:[-.0052,.0001],africaTwin:[-.0041,-.0006],biz:[-.0017,-.0008],r15:[-.0028,-.0013],xj6:[-.0043,-.0023],harley:[-.0051,.0002],ktm450:[-.0051,-.0041]
};
function baseBike(id:VehicleId){
 return id==='xt660r'||id==='tiger800'||id==='gsx750'||id==='twister'||id==='r1200gs'||id==='africaTwin'||id==='ktm450'||id==='biz'||id==='r15'||id==='xj6'||id==='harley'?createImportedBike(id):id==='sahara'?createSahara():id==='cub'?createCub():buildBike(id);
}
export function createBike(id:VehicleId='pop',registration=plate('Moto Trail',id)){
 const bike=baseBike(id),brakeLight=createBrakeLight(bike.body,bike.wheels[0].position.z-(id==='pop'?.115:id==='cg150'?.135:id==='cub'?.14:id==='sahara'?.16:id==='ktm450'?.18:0),id==='r1200gs'||id==='gsx750'?.08:1);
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
  cg150:[.891,-.67,.946,-1.04], biz:[.826,-.584,.84,-.91], r15:[.906,-.63,.927,-.915], xj6:[.934,-.69,.97,-1.03], harley:[.834,-.61,.96,-1.07], ktm450:[1.03,-.565,1.06,-.90], sahara:[1.073,-.655,1.145,-1.055],
  urban:[.836,-.63,.845,-.985], caloi:[.81,-.65,.824,-1.01],
  gsx750:[.9,-.65,.93,-.95],twister:[.905,-.68,.916,-1.055], xt660r:[1,-.675,1.04,-1.045],tiger800:[1,-.68,1.03,-1.05],africaTwin:[1.00,-.54,1.025,-.88],r1200gs:[1.077,-.70,1.107,-1.09]
 };
 const [passengerY,passengerZ,rackY,tailZ]=mounts[id];
 // Keep the forward edge of the widest lid clear of the pet on short tails.
 const petZ=passengerZ-(id==='africaTwin'?.102:id==='ktm450'?.078:id==='biz'?.052:id==='harley'?.032:0);
 const rackZ=Math.min(tailZ,petZ-.368);
 const passengerSeat=new T.Object3D();
 passengerSeat.name='passenger-seat';
 passengerSeat.position.set(0,passengerY,passengerZ-(id==='africaTwin'?.13:.025));
 bike.body.add(passengerSeat);
 passengerPetAnchor.position.set(0,passengerY,petZ);
 passengerPetAnchor.rotation.set(CARAMELO_PET_TUNING.rotation.x,CARAMELO_PET_TUNING.rotation.y,CARAMELO_PET_TUNING.rotation.z);
 passengerPetAnchor.scale.setScalar(CARAMELO_PET_TUNING.scale);bike.body.add(passengerPetAnchor);
 const pet=createCarameloPet(passengerPetAnchor);
 // A small passenger pad supports all four paws on sloping or narrow saddles.
 const pad=new T.Mesh(new T.BoxGeometry(.22,.036,id==='caloi'?.33:.24),new T.MeshStandardMaterial({color:0x33332e,roughness:.9}));
 pad.position.set(0,-.016,id==='caloi'?.045:0);pet.group.add(pad);
 const fixedFairing=id==='tiger800'||id==='r15'||id==='gsx750'||id==='sahara'||id==='pop'||id==='r1200gs'||id==='africaTwin';
 const mount=fixedFairing?bike.body:bike.steering;
 const lensName=fixedFairing?'Body_Headlamp':id==='cg150'?'Steering_HeadlampGlass':'Steering_Headlamp';
 const headlight=makeHeadlight(mount,lensName);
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
 const levers=bindHandlebarLevers(id,bike.steering,bike.riderRig);
 const mirrors=bindMirrors(id,bike,baseBike);
 function applyStyle(style:import('./bike-style').BikeStyle={}){
  paintStyle(style);touring.apply(style);mirrors(style.mirrors,!!style.kit?.guards);
 }
 const instruments=bindInstruments(id,bike.body,bike.steering);
 instruments(0,0);
 const dirt=bindDirt(bike.body,[bike.rider,passengerPetAnchor,headlight.lens,brakeLight.lens],bike.wheels);
 const touring=touringKit(id,bike,rimFits[id],cargo,passengerPetAnchor,passengerY,passengerZ,headlight,brakeLight.lens,shell);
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
 return {...bike,instruments,levers,touring,licensePlate,stand,contactOffsets:contactOffsets[id],applyStyle,setSuspension,headlight,brakeLight,passengerSeat,passengerPetAnchor,pet,cargo,dirt,roll,setSteering:bindSteering(bike.steering,id)};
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
function buildBike(id:VehicleId){
 if(id==='cg150')return createCG150();
 if(id==='pop')return createPop();
 const spec=getVehicle(id),cub=id==='cub',moped=id==='caloi';
 const root=new T.Group(),body=new T.Group(),steering=new T.Group(),wheels:T.Group[]=[];
 root.add(body);body.add(steering);steering.position.z=spec.wheelbase/2;
 const mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.55});
 const paint=mat(cub?0xeebf29:0xbb2634),white=mat(0xf0e9d4),black=mat(0x20272b),silver=mat(0xb6c2c3),seat=mat(cub?0x76503a:0x263038),lamp=mat(0xffe4aa),amber=mat(0xe9a126);
 seat.name='Seat';white.name='Frame';
 function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;parent.add(o);return o}
 function ell(parent:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number){const o=mesh(parent,new T.SphereGeometry(1,16,10),m,x,y,z);o.scale.set(a,b,c);return o}
 function box(parent:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number){return mesh(parent,new T.BoxGeometry(a,b,c),m,x,y,z)}
 function bar(parent:T.Object3D,m:T.Material,a:number[],b:number[],r:number){const v=new T.Vector3(...a),w=new T.Vector3(...b);const o=mesh(parent,new T.CylinderGeometry(r,r,v.distanceTo(w),8),m,0,0,0);o.position.copy(v).add(w).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),w.sub(v).normalize());return o}
 function panel(parent:T.Object3D,m:T.Material,outline:number[][],depth:number){const s=new T.Shape();outline.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));s.closePath();const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.02,bevelThickness:.02});g.rotateY(-Math.PI/2);g.translate(depth/2,0,0);return mesh(parent,g,m,0,0,0)}
 function wheel(parent:T.Object3D,z:number,r:number){const g=new T.Group();g.position.set(0,r,z);parent.add(g);const tire=mesh(g,new T.TorusGeometry(r-.035,.035,8,32),black,0,0,0);tire.rotation.y=Math.PI/2;const rim=mesh(g,new T.TorusGeometry(r-.065,.012,6,32),silver,0,0,0);rim.rotation.y=Math.PI/2;
  bar(g,silver,[-.055,0,0],[.055,0,0],.058);for(let i=0;i<(cub||moped?24:5);i++){const a=i/(cub||moped?24:5)*Math.PI*2;bar(g,silver,[0,0,0],[0,Math.cos(a)*(r-.065),Math.sin(a)*(r-.065)],cub||moped?.004:.017)}wheels.push(g);}
 const rear=-spec.wheelbase/2,front=spec.wheelbase/2,radius=moped?.29:.28;
 wheel(body,rear,radius);wheel(steering,0,radius);
 const frontAssembly=new T.Group(),rearAssembly=new T.Group();frontAssembly.name='FrontSuspension';rearAssembly.name='RearSuspension';
 steering.add(frontAssembly);body.add(rearAssembly);
 for(const x of [-.07,.07]){
  bar(steering,silver,[x,.50,-.13*(.50-radius)/(.92-radius)],[x,.92,-.13],.020);
  bar(frontAssembly,silver,[x,radius,0],[x,.62,-.13*(.62-radius)/(.92-radius)],.026);
  bar(rearAssembly,silver,[x,radius,rear],[x,.7,-.35],.022);bar(rearAssembly,black,[x,radius,rear],[x,.32,0],.025)}
 // Fenders are curved arcs, not rectangular body blocks.
 for(const [parent,z] of [[rearAssembly,rear],[frontAssembly,0]] as [T.Group,number][]){const f=mesh(parent,new T.TorusGeometry(radius+.04,.055,8,28,Math.PI*.85),moped?silver:paint,0,radius,z);f.rotation.y=Math.PI/2;f.rotation.z=.24;}
 ell(body,silver,0,.34,.02,moped?.105:.16,.12,.18);
 for(let y=.31;y<.45;y+=.023)bar(body,black,[-.12,y,.12],[.12,y,.12],.007);
 bar(body,black,[.18,.26,.07],[.18,.25,rear-.16],moped?.025:.045);
 bar(body,silver,[.19,.27,-.16],[.19,.26,rear-.12],moped?.016:.031);
 const handleY=moped?1.12:1.02,gripZ=.21-front;
 if(moped){
  // Open white pressed frame, exposed engine/belt, bicycle cranks and high handlebar.
  bar(body,white,[0,.69,-.32],[0,.38,.15],.065);bar(body,white,[0,.38,.15],[0,.88,.45],.055);
  panel(body,white,[[-.58,.63],[-.2,.62],[.15,.42],[.15,.35],[-.32,.47],[-.65,.52]],.14);
  panel(body,paint,[[-.5,.59],[-.2,.58],[.05,.43],[-.2,.47]],.152);
  ell(body,seat,0,.77,-.27,.145,.055,.36);bar(body,silver,[-.19,.32,-.08],[.19,.32,-.08],.015);
  for(const side of [-1,1]){bar(body,silver,[side*.19,.32,-.08],[side*.19,.22,-.18],.014);box(body,black,side*.23,.22,-.18,.12,.025,.06)}
  const pulley=mesh(body,new T.TorusGeometry(.09,.012,6,24),black,-.13,.32,-.15);pulley.rotation.y=Math.PI/2;
  panel(steering,paint,[[-.12,.82],[-.12,1.08],[.045,1.06],[.065,.8]],.28);
  box(steering,silver,0,.91,.068,.25,.14,.025);box(steering,lamp,0,.91,.085,.21,.105,.01).name='Steering_Headlamp';
 }else if(cub){
  // Short brown saddle, separate rear luggage rack, cream leg shield and round headlight.
  ell(body,paint,0,.58,-.35,.17,.18,.3);ell(body,seat,0,.755,-.22,.185,.065,.245);
  panel(body,white,[[-.04,.28],[.14,.33],[.42,.88],[.32,.97],[.22,.83],[.05,.55],[-.12,.43]],.25);
  ell(body,white,-.175,.53,-.35,.022,.12,.19);ell(body,white,.175,.53,-.35,.022,.12,.19);
  for(const x of [-.15,.15])bar(body,silver,[x,.77,-.48],[x,.77,-.84],.013);
  for(let z=-.82;z<=-.48;z+=.065)bar(body,silver,[-.15,.77,z],[.15,.77,z],.01);
  ell(steering,paint,0,1,-.08,.16,.13,.14);
  const ring=mesh(steering,new T.CylinderGeometry(.105,.105,.05,24),silver,0,1,.055);ring.rotation.x=Math.PI/2;
  const light=mesh(steering,new T.CircleGeometry(.088,24),lamp,0,1,.084);
  light.name='Steering_Headlamp';
  for(const s of [-1,1])ell(steering,amber,s*.19,1,.015,.035,.04,.035);
 }else{
  // Full red leg fairing, longer two-place saddle, alloy wheels and wide angular lamp.
  panel(body,paint,[[-.02,.24],[.23,.28],[.48,.86],[.38,1.0],[.2,.85],[.04,.51],[-.13,.4]],.25);
  ell(body,paint,0,.58,-.35,.18,.17,.37);ell(body,seat,0,.78,-.27,.185,.06,.43);
  panel(body,white,[[.2,.65],[.32,.8],[.25,.7],[.15,.74]],.275);
  ell(steering,paint,0,1.02,-.09,.255,.125,.14);ell(steering,lamp,0,1.04,.037,.18,.075,.025).name='Steering_Headlamp';
  for(const s of [-1,1])ell(steering,amber,s*.2,1.01,.015,.047,.05,.028);
  for(const s of [-1,1])bar(body,silver,[s*.17,.77,-.56],[s*.17,.77,-.82],.013);
 }
 for(const side of [-1,1]){
  // Finish the bend before the perch, outside the path of the moving lever.
  bar(steering,silver,[side*(moped?.08:.13),moped?.92:handleY,-.12],[side*.205,handleY,gripZ],.016);
  bar(steering,silver,[side*.20,handleY,gripZ],[side*.27,handleY,gripZ],.013);
  bar(steering,black,[side*.26,handleY,gripZ],[side*.36,handleY,gripZ],.017);
  bar(steering,silver,[side*.23,handleY,gripZ],[side*.34,handleY+.22,gripZ+.03],.009).name='FactoryMirror';
  ell(steering,black,side*.34,handleY+.24,gripZ+.03,moped?.08:.06,.04,.025).name='FactoryMirror';
 }
 // Instrument cluster sits beneath the first-person eye line.
 const dashY=handleY+(moped?.04:.145);
 const dial=mesh(steering,new T.CircleGeometry(.065,24),black,0,dashY,-.14);dial.rotation.x=-Math.PI/2;
 dial.name='Instrument';
 for(let i=0;i<7;i++){const a=i/6*Math.PI;box(steering,white,Math.cos(a)*.047,dashY+.003,-.14-Math.sin(a)*.047,.007,.004,.012)}
 bar(steering,paint,[0,dashY+.008,-.14],[.03,dashY+.008,-.17],.004);
 const riderRig=createRider(steering,spec.eyeHeight,handleY,cub?0x49705a:moped?0x527f9a:0xb77d43,.22,0,gripZ),rider=riderRig.root;body.add(rider);
 return {root,body,steering,wheels,rider,riderRig,paintMaterials:[paint]};
}

export function disposeBike(bike:ReturnType<typeof createBike>){bike.touring.dispose();const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();bike.root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}});geometries.forEach(g=>g.dispose());materials.forEach(m=>{if(m instanceof T.MeshStandardMaterial){if(m.map)textures.add(m.map);if(m.roughnessMap)textures.add(m.roughnessMap)}m.dispose()});textures.forEach(t=>{if(!t.userData.sharedAsset)t.dispose()});}
