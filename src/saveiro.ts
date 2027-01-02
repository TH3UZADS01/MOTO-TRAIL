import * as T from 'three';
import model from './assets/saveiro-model.json';
import {createRider} from './rider';

const maps=new Map<number,T.Texture>();
function bytes(s:string){
 const raw=atob(s),out=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
 return out.buffer;
}
// The source GLB is baked into metre-space parts, +Z forward. Mesh indices
// below are the original GLB primitives (including separate front calipers).
export function createSaveiro(){
 const root=new T.Group(),body=new T.Group(),steering=new T.Group();
 root.name='Saveiro Robust';body.userData.pickup=true;root.add(body);body.add(steering);
 const materials=model.materials.map(({name,color,map},i)=>{
  const m=new T.MeshStandardMaterial({color:new T.Color().fromArray(color),side:T.DoubleSide,
   metalness:i===4?.32:i===5?.6:.07,roughness:i===4?.28:.63});
  m.name=name;
  if(map&&typeof document!=='undefined'){
   let texture=maps.get(i);
   if(!texture){
    texture=new T.TextureLoader().load(map);texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;
    texture.userData.sharedAsset=true;texture.wrapS=texture.wrapT=T.RepeatWrapping;maps.set(i,texture);
   }
   m.map=texture;
  }
  if(i===2||i===9||i===24)m.color.setHex(0x8baaba);
  if(color[3]<1){
   m.transparent=true;m.opacity=i===2?.095:i===9||i===24?.17:i===13?.82:color[3];m.depthWrite=false;
  }
  return m;
 });
 const meshes=model.parts.map(({mat,p,n,u,i},index)=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(Float32Array.from(new Int16Array(bytes(p)),v=>v/10000),3));
  g.setAttribute('normal',new T.Int8BufferAttribute(new Int8Array(bytes(n)),3,true));
  if(u)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(bytes(u)),2));
  g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(i)),1));
  g.computeBoundingBox();
  const mesh=new T.Mesh(g,materials[mat]);mesh.name='Saveiro_'+index;
  mesh.castShadow=!mesh.material.transparent;mesh.receiveShadow=true;
  body.add(mesh);return mesh;
 });
 meshes[20].name='Body_Headlamp';meshes[30].name='Body_TailLens';
 const wheels=[new T.Group(),new T.Group()];
 const hubs:T.Group[]=[];
 for(const [axle,wheel] of wheels.entries()){
  wheel.position.set(0,.298,axle?1.376:-1.376);
  (axle?steering:body).add(wheel);
  for(const side of [1,-1]){
   const hub=new T.Group(),spinner=new T.Group();
   hub.name='Hub '+(axle?'front':'rear')+(side>0?' left':' right');
   hub.position.x=side*(axle?.71:.743);hub.add(spinner);wheel.add(hub);hubs.push(hub);
   const first=(axle?88:94)+(side>0?0:3);
   for(const i of [first,first+1,first+2,...(axle?(side>0?[0,1,2]:[3,4,5]):[])]){
    const m=meshes[i];m.position.copy(wheel.position).add(hub.position).negate();
    (i===0||i===3?hub:spinner).add(m);
   }
  }
 }
 const tyres={all:hubs,front:hubs.slice(2),rear:hubs.slice(0,2)};
 // Rear drums are a single mesh spanning the axle.
 meshes[6].position.copy(wheels[0].position).negate();wheels[0].add(meshes[6]);
 const rim=new T.Group();rim.name='Volante';rim.position.set(.331,.927,.522);
 rim.rotation.x=.405;body.add(rim);
 const gate=new T.Group();gate.position.set(0,.577,-2.085);body.add(gate);
 root.updateMatrixWorld(true);
 for(const i of [57,58,59])rim.attach(meshes[i]);
 for(const i of [42,43,44,45,46,47,48,49])gate.attach(meshes[i]);
 function setSteering(angle:number){
  const turn=T.MathUtils.clamp(angle,-.69,.69);
  const tangent=Math.tan(turn);
  for(let i=2;i<4;i++)hubs[i].rotation.y=Math.atan(tangent/(1-hubs[i].position.x*tangent/2.752));
  rim.rotation.z=-turn*1.85;
 }
 function roll(distance:number,locked:boolean,rear=distance){
  for(let i=0;i<4;i++)hubs[i].children[0].rotation.x+=(i>=2?distance:locked?0:rear)/.298;
 }
 const panes=new T.Group();body.add(panes);panes.visible=false;
 // The exported glass shares an atlas with the doors and roof. Reuse its
 // original triangles for a flush reflection with the factory silhouette.
 for(const {i,indices} of model.mirrors){
  const side=i===38?1:i===41?-1:0;
  const g=new T.BufferGeometry(),src=meshes[i].geometry.getAttribute('position');
  const points=indices.map(k=>new T.Vector3().fromBufferAttribute(src,k));
  const bounds=new T.Box3().setFromPoints(points),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  g.setFromPoints(points);
  const scale=(side?.48:.8)/size.x;
  g.setAttribute('uv',new T.Float32BufferAttribute(points.flatMap(p=>[
    .5+.19*side+(p.x-center.x)*scale,.5+2*(p.y-center.y)*scale
  ]),2));
  const pane=new T.Mesh(g,new T.MeshBasicMaterial({toneMapped:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  pane.name=side===1?'Retrovisor esquerdo':side===-1?'Retrovisor direito':'Retrovisor interno';
  panes.add(pane);
 }
 function reflect(texture:T.Texture|null){
  panes.visible=!!texture;
  for(const {glass} of doors)glass.visible=!!texture;
  for(const p of [...panes.children,...doors.map(d=>d.glass)]){
   const m=(p as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material;
   if(m.map!==texture){m.map=texture;m.needsUpdate=true}
  }
  return panes.visible;
 }
 // Door skins, interior panels, windows and reflected glass share each hinge.
 const doors=[1,-1].map(side=>{
  const hinge=new T.Group();
  hinge.position.set(side*.78,0,.925);body.add(hinge);
  const parts=side>0?[36,37,38,76,77,78,79,80,81]:[39,40,41,82,83,84,85,86,87];
  for(const i of parts)hinge.attach(meshes[i]);
  const glass=panes.getObjectByName(side>0?'Retrovisor esquerdo':'Retrovisor direito')!;
  hinge.attach(glass);glass.visible=false;
  return {hinge,glass};
 });
 const riderRig=createRider(steering),rider=riderRig.root;body.add(rider);
 // Fixed to the column, independent of the steering wheel's rotation.
 const lock=new T.Mesh(new T.CylinderGeometry(.021,.021,.117,20),new T.MeshStandardMaterial({color:0x303236}));
 lock.rotation.z=Math.PI/2;lock.position.set(.213,.817,.602);
 const key=new T.Group();
 key.name='Chave de ignição';
 const blade=new T.Mesh(new T.BoxGeometry(.034,.006,.002),new T.MeshStandardMaterial({color:0xadb2b8,metalness:.5}));
 blade.position.x=.021;
 const fob=new T.Mesh(new T.BoxGeometry(.036,.031,.012),new T.MeshStandardMaterial({color:0x141519}));
 key.add(blade,fob);body.add(lock,key);
 let reach=0,remoteCrank=false;
 const rightHand=riderRig.limbs.find(l=>l.side<0)!.hand;
 function setCranking(active:boolean){remoteCrank=active}
 const walk=riderRig.onFoot;
 riderRig.update=(...args)=>{
  for(const {hinge} of doors)hinge.rotation.y=0;
  const ignition=args[19],dt=args[2];
  const target=ignition?.keyReach??Number(remoteCrank);
  reach+=T.MathUtils.clamp(target-reach,-dt*3.2,dt*5);
  key.visible=ignition?.visible??(reach>0);
  key.position.set(.13-(ignition?.lift??0),lock.position.y,lock.position.z);
  key.rotation.x=.73*(ignition?.turn??1)+.52*(ignition?.press??T.MathUtils.smoothstep(reach,.75,1));
  riderRig.driveCar(rim,!!args[3],dt,args[16],key,reach);
  if(ignition?.lift){
   key.position.copy(rightHand.position).add(rider.position);
   key.position.x+=.025;
  }
 };
 riderRig.onFoot=(...args)=>{
  const [x,y,z,heading,mix,side]=args;
  if(mix>=1)return walk(...args);
  const door=doors[side>0?0:1].hinge;
  riderRig.carEntry(mix,side,door,x,y,z,heading);
 };
 riderRig.update(0,0,0);
 return {root,body,steering,wheels,rider,riderRig,paintMaterials:[materials[4]],pickup:{setSteering,setCranking,roll,reflect,gate,rim,doors,tyres}};
}
