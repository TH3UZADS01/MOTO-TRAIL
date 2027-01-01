import mx from './assets/mx450-model.json';
import * as T from 'three';
import {createRider} from './rider';
import vespa from './assets/vespa-model.json';
import ml from './assets/ml125-model.json';
import twister from './assets/twister-model.json';
import gsx from './assets/gsx750-model.json';
import xt from './assets/xt660r-model.json';
import sport660 from './assets/tiger660-model.json';
import tiger from './assets/tiger800-model.json';
import africa from './assets/africaTwin-model.json';
import biz from './assets/biz-model.json';
import r15 from './assets/r15-model.json';
import xj6 from './assets/xj6-model.json';
import harley from './assets/harley-model.json';
import ktm from './assets/ktm450-model.json';
import gs from './assets/r1200gs-model.json';

// The packed Twister has a 748 mm saddle and vertically compressed chassis.
const twisterSeatLift=.041;
// Immutable decoded source data; each rig gets writable copies for model corrections.
// Bounded by the three bundled imports, not by spawn count.
const decodedBuffers=new Map<string,ArrayBuffer>();
const decodedBudget=32*1024*1024;let decodedBytes=0;
const importedTextures=new Map<string,T.Texture>();
function buffer(encoded:string){
 const cached=decodedBuffers.get(encoded);if(cached){decodedBuffers.delete(encoded);decodedBuffers.set(encoded,cached);return cached.slice(0)}
 const raw=atob(encoded),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 if(bytes.byteLength<=decodedBudget){
  while(decodedBytes+bytes.byteLength>decodedBudget){const key=decodedBuffers.keys().next().value!;decodedBytes-=decodedBuffers.get(key)!.byteLength;decodedBuffers.delete(key)}
  decodedBuffers.set(encoded,bytes.buffer);decodedBytes+=bytes.byteLength;return bytes.buffer.slice(0);
 }
 return bytes.buffer;
}
// Extract one complete right mirror from the same packed steering meshes as the GS.
// The left assembly is its reflection. Keep only the referenced vertices.
export function gsMirrorPart(glass:boolean){
 const name=glass?'object_17':'object_0';
 const source=gs.parts.find(p=>p.name==='Steering')!.meshes.find(m=>m.material===name)!;
 const ranges=glass?[0,72]:[12585,14013,15441,15729,15825,15921,16113,16161,16257,16293,16329,16425];
 const vertices=new Float32Array(buffer(source.positions)),normals=new Int16Array(buffer(source.normals));
 const indices=new Uint32Array(buffer(source.indices));
 const p:number[]=[],n:number[]=[],faces:number[]=[],ids=new Map<number,number>();
 for(let j=0;j<ranges.length;j+=2)for(let k=ranges[j];k<ranges[j+1];k++){
  const i=indices[k]*3;
  if(!ids.has(i)){
   ids.set(i,ids.size);
   // Centre of the threaded foot in the GS steering frame.
   p.push(vertices[i]-.234,vertices[i+1]-.196,vertices[i+2]+.094);
   n.push(normals[i],normals[i+1],normals[i+2]);
  }
  faces.push(ids.get(i)!);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geometry.setAttribute('normal',new T.Int16BufferAttribute(n,3,true));
 geometry.setIndex(faces);
 const props=gs.materials[name];
 return new T.Mesh(geometry,new T.MeshStandardMaterial({...props,color:new T.Color().fromArray(props.color),side:T.DoubleSide}));
}
export function createImportedBike(id:'yz450f'|'crf450r'|'caloi'|'urban'|'xt660r'|'tiger660'|'tiger800'|'gsx750'|'twister'|'r1200gs'|'africaTwin'|'ktm450'|'biz'|'r15'|'xj6'|'harley'){
 const cross=id==='yz450f'||id==='crf450r';
 const model=cross?{...mx[id],parts:mx.parts}:id==='caloi'?vespa:id==='urban'?ml:id==='xt660r'?xt:id==='tiger660'?sport660:id==='tiger800'?tiger:id==='biz'?biz:id==='r15'?r15:id==='xj6'?xj6:id==='harley'?harley:id==='ktm450'?ktm:id==='africaTwin'?africa:id==='gsx750'?gsx:id==='twister'?twister:gs,root=new T.Group();
 root.name=id+'-Blender';
 const textures=importedTextures;
 const materials=new Map(Object.entries(model.materials).map(([name,p])=>{
  const material=new T.MeshStandardMaterial({color:new T.Color().fromArray(p.color),roughness:p.roughness,metalness:p.metalness,side:T.DoubleSide});
  material.name=name;
  if((id==='tiger660'||id==='tiger800')&&name==='Glass'){
   material.color.setHex(0xbad9e5);
   Object.assign(material,{transparent:true,opacity:.08,depthWrite:false,roughness:.15,metalness:0});
  }
  if((id==='xt660r'||id==='r15'||id==='biz')&&(name==='Windshield'||name==='Glass')){
   Object.assign(material,{transparent:true,opacity:name==='Glass'?.22:.38,depthWrite:false,roughness:.16});
  }
  if(id==='r1200gs'&&name==='object_6')material.color.setHex(0xd5d5cb);
  if(id==='r1200gs'&&name==='object_10'){
   material.transparent=true;material.opacity=.20;material.depthWrite=false;
   material.color.setHex(0x8ca8ac);material.metalness=0;material.roughness=.2;
  }
  if(id==='africaTwin'&&name.startsWith('glass_')){material.transparent=true;material.opacity=.18;material.depthWrite=false;}
  if(id==='harley'&&name==='spdglass'){
   material.transparent=true;material.opacity=.12;material.depthWrite=false;
   material.side=T.FrontSide;
  }
  const url=(model.textures as Record<string,string>)[name];
  if(url&&typeof document!=='undefined'){
   let texture=textures.get(url);
   if(!texture){texture=new T.TextureLoader().load(url);texture.colorSpace=T.SRGBColorSpace;texture.flipY=!cross&&id!=='caloi'&&id!=='harley'&&id!=='ktm450'&&id!=='gsx750'&&id!=='africaTwin';texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.userData.sharedAsset=true;textures.set(url,texture)}
   material.map=texture;
  }
  if(id==='gsx750'&&name.includes('trans')){
   material.transparent=true;material.opacity=name.includes('662F2F2F')?.18:.25;
   material.depthWrite=false;material.metalness=0;material.roughness=.12;
   material.color.setHex(0xc6d9df);material.map=null;
  }
  return [name,material] as const;
 }));
 const groups=new Map(model.parts.map(p=>{const g=new T.Group();g.name=p.name;g.position.fromArray(p.position);return [p.name,g]}));
 for(const p of model.parts){
  const group=groups.get(p.name)!;(p.parent?groups.get(p.parent)!:root).add(group);
  for(const m of p.meshes){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer(m.positions)),3));
   geometry.setAttribute('normal',new T.BufferAttribute(new Int16Array(buffer(m.normals)),3,true));
   if(m.uvs)geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(buffer(m.uvs)),2));
   geometry.setIndex(new T.BufferAttribute(new Uint32Array(buffer(m.indices)),1));
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const mesh=new T.Mesh(geometry,materials.get(m.material));mesh.name=p.name+'_'+m.material;
   if((id==='caloi'||id==='urban'||id==='xt660r'||id==='tiger800')&&m.material==='Mirror')mesh.name='FactoryMirror';
   if(id==='r1200gs'&&p.name==='Body'&&m.material==='object_0'){
    // Isolate the recessed optical faces from the shared black housing material.
    const positions=geometry.getAttribute('position'),indices=geometry.index!;
    const front:number[]=[],rear:number[]=[],other:number[]=[];
    for(let i=0;i<indices.count;i+=3){
     const triangle=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)];
     const center=new T.Vector3();
     for(const j of triangle)center.add(new T.Vector3().fromBufferAttribute(positions,j));
     center.multiplyScalar(1/3);
     const normals=geometry.getAttribute('normal');
     const facing=triangle.reduce((sum,j)=>sum+normals.getZ(j),0)/3;
     const left=((center.x+.065)/.054)**2+((center.y-1.012)/.055)**2<1;
     const right=((center.x-.065)/.048)**2+((center.y-1.005)/.032)**2<1;
     const headlamp=(left||right)&&center.z>.64&&center.z<.705&&facing>.35;
     const tailLamp=Math.abs(center.x)<.085&&center.y>.96&&center.y<1.01&&center.z<-1.035&&facing<-.35;
     (headlamp?front:tailLamp?rear:other).push(...triangle);
    }
    for(const [name,faces,color] of [['Body_Headlamp',front,0xd5dfe2],['Body_TailLens',rear,0x9b1010]] as const){
     const selected=geometry.clone();selected.setIndex([...faces]);
     const lensGeometry=selected.toNonIndexed();selected.dispose();lensGeometry.computeBoundingBox();
     const lens=new T.Mesh(lensGeometry,new T.MeshStandardMaterial({color,roughness:.3}));
     lens.name=name;group.add(lens);
    }
    geometry.setIndex(other);
   }

   if(id==='gsx750'&&p.name==='Body'){
    if(m.material==='Matte__FFFFFFFF__env_6_spec'){
     mesh.name='Body_Headlamp';mesh.material=mesh.material.clone();
     mesh.material.color.setHex(0xe5eef3);mesh.material.map=null;
    }
    if(m.material==='Matte__FFFF3C00__spec_RR'){
     mesh.name='Body_TailLens';mesh.material=mesh.material.clone();
    }
   }
   if(id==='africaTwin'&&m.material==='headlight')mesh.name='Body_Headlamp';
   if(id==='africaTwin'&&m.material==='tailLens')mesh.name='Body_TailLens';
   if(id==='twister'&&m.material==='FarolCB')mesh.name='Steering_Headlamp';
   if(p.name==='Body'&&((id==='twister'&&m.material==='LanternaCB')))mesh.name='Body_TailLens';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
   if((id==='harley'&&m.material==='spdglass')||((id==='tiger660'||id==='tiger800')&&m.material==='Glass'))mesh.castShadow=false;
  }
 }
 const body=groups.get('Body')!,steering=groups.get('Steering')!;
 const wheels=[groups.get('RearWheel')!,groups.get('FrontWheel')!];
 if(id==='twister'){
  // Match each hub to its tyre radius. Blend the fork and swingarm ends
  // into the raised chassis, keeping wheel geometry and wheelbase intact.
  root.updateMatrixWorld(true);
  const hubs=wheels.map(w=>w.getWorldPosition(new T.Vector3()));
  const drops=wheels.map((w,i)=>{
   const tyre=w.children.find(m=>m.name.endsWith('_pneu_borracha')) as T.Mesh;
   return hubs[i].y+tyre.geometry.boundingBox!.min.y;
  });
  body.traverse(part=>{
   if(!(part instanceof T.Mesh)||wheels.includes(part.parent as T.Group))return;
   const positions=part.geometry.getAttribute('position');
   const origin=part.getWorldPosition(new T.Vector3());
   for(let i=0;i<positions.count;i++){
    const y=origin.y+positions.getY(i),z=origin.z+positions.getZ(i);
    const axle=z>0?1:0,hub=hubs[axle];
    const nearHub=1-T.MathUtils.smoothstep(Math.hypot(y-hub.y,z-hub.z),.18,.39);
    const shift=twisterSeatLift-nearHub*(twisterSeatLift+drops[axle]);
    positions.setY(i,positions.getY(i)+shift-(part.parent===body?0:twisterSeatLift));
   }
   part.geometry.computeBoundingBox();part.geometry.computeBoundingSphere();
  });
  steering.position.y+=twisterSeatLift;
  wheels[0].position.y-=drops[0];
  wheels[1].position.y-=drops[1]+twisterSeatLift;
  // The packed material lost the GLB's transmission. Only the front cover
  // needs to reveal FarolCB behind it.
  const cover=steering.getObjectByName('Steering_translucido_incolor') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  cover.material=cover.material.clone();
  Object.assign(cover.material,{transparent:true,opacity:.16,metalness:0,depthWrite:false});
 }
 // Centres and outward slopes measured across the rubber grips in Steering space.
 const riderRig=cross?createRider(steering,1.61,.137,0x526b72,.24,.095,-.111,.36,0,-.15,{drop:0,sweep:.31},.18,.39):
 id==='caloi'?createRider(steering,1.43,.088,0x527f9a,.164,.021,-.093,.245,0,.014,{drop:0,sweep:.29},.137,.324):
 id==='urban'?createRider(steering,1.49,.149,0x526b72,.225,.027,-.12,.298,0,-.1,{drop:.08,sweep:.33}):
 id==='xt660r'?createRider(steering,1.6,.201,0x526b72,.25,.09,-.1865,.305,0,-.05,{drop:.048,sweep:.345}):
 id==='tiger660'?createRider(steering,1.51,.081,0x526b72,.25,.036,-.08,.322,0,-.05,{drop:0,sweep:.31}):
 id==='tiger800'?createRider(steering,1.6,.244,0x526b72,.25,.12,-.20465,.398,0,-.05,{drop:-.065,sweep:.436,sideOffsetZ:-.00335}):
 id==='biz'?createRider(steering,1.46,.125,0x526b72,.205,-.012,-.105,.249,0,-.027,{drop:0,sweep:.12}):
 id==='r15'?createRider(steering,1.39,.038,0x526b72,.235,.012,-.053,.270,.31,-.13,{drop:.41,sweep:.66}):
 id==='r1200gs'?createRider(steering,1.6,.153,0x526b72,.25,.14,-.163,.38,0,-.05,{drop:.066,sweep:.5}):
 id==='xj6'?createRider(steering,1.50,.133,0x526b72,.25,.045,-.149,.35,0,-.05,{drop:.05,sweep:.35}):
 id==='gsx750'?createRider(steering,1.38,-.007,0x526b72,.25,0,-.132,.28,.43,-.05,{drop:.45,sweep:.60}):
 id==='harley'?createRider(steering,1.41,.191,0x526b72,.25,-.065,-.276,.30,-.085,.19,{drop:.58,sweep:.91}):
 id==='ktm450'?createRider(steering,1.6,.117,0x526b72,.26,.11,-.113,.36,0,-.05,{drop:0,sweep:.35}):
 id==='twister'?createRider(steering,1.48,-.08,0x526b72,.25,twisterSeatLift,-.143,.36,0,-.05,{drop:0,sweep:.45}):
 createRider(steering,1.6,.162,0x526b72,.25,0,-.24,.365,0,-.05,{drop:.06,sweep:.44});
 const rider=riderRig.root;body.add(rider);
 const lamp=body.getObjectByName('Steering_Headlamp');
 if(lamp&&lamp.parent!==steering){root.updateMatrixWorld(true);steering.attach(lamp)}
 const paint=materials.get(id==='caloi'||id==='urban'||id==='xt660r'||id==='tiger660'||id==='tiger800'||id==='biz'||id==='r15'||id==='xj6'?'Paint':id==='harley'?'body_color':id==='ktm450'?'Orange_Metal':id==='africaTwin'?'vehicle_generic_smallspecmap_PRIMARY':id==='gsx750'?'Car_Paint_-_Red.001':id==='twister'?'cor_moto.002_Vermelha':'object_8');
 return {root,body,steering,wheels,rider,riderRig,paintMaterials:cross?(id==='yz450f'?[materials.get('FENDERS')!,materials.get('SHROUDS')!,materials.get('FORKGUARD')!]:[materials.get('FORKGUARD')!,materials.get('Honda_Red')!]):paint?[paint]:[]};
}

