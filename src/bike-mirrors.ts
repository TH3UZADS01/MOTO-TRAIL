import * as T from 'three';
import {gsMirrorPart} from './imported-bike';
import type {VehicleId} from './vehicles';

// Points on the exported control clamps, in millimetres in the neutral bike frame.
// GSX mirrors bolt to the fairing instead of turning with the handlebars.
type Mount=[number,number,number];
const mounts:Record<Exclude<VehicleId,'r1200gs'>,[Mount,Mount]>={
 pop:[[-209,1022,242],[209,1022,243]],
 cg150:[[-202,1043,216],[202,1043,216]],
 sahara:[[-223,1251,212],[223,1250,206]],
 cub:[[-236,1032,234],[221,1032,234]],
 africaTwin:[[-287,1194,251],[219,1183,256]],
 twister:[[-202,987,332],[201,987,332]],
 ktm450:[[-230,1203,295],[231,1214,296]],
 r15:[[-112,960,467],[114,960,467]],
 xj6:[[-197,1049,364],[197,1049,364]],
 harley:[[-220,1107,214],[221,1107,214]],
 gsx750:[[-137,981,597],[137,981,597]],
 caloi:[[-280,1120,210],[280,1120,210]],
 urban:[[-280,1020,210],[280,1020,210]],
};

// Half-open index spans of the factory stems, shells, indicators and glass.
// The same meshes also contain controls and chassis parts that must stay visible.
const stock:Partial<Record<VehicleId,Record<string,number[]>>>={
 pop:{Steering_DarkMetal:[13596,14124],Steering_BlackPlastic:[10575,13743],Steering_MirrorGlass:[0,3168]},
 cub:{Steering_Atlas:[1824,2313]},
 gsx750:{Body_renan__spec:[990,28392],Body_Matte__FF00FFC8__spec_FR:[0,2733],
  Body_Matte__FFCCCCCC__spec:[0,69],Body_Matte__6BFFFFFF__prim_spec_trans:[0,2304]},
 twister:{'Steering_plastico_fosco.002':[51399,51468,51471,51618,51630,51663,51666,51837,51849,51852],
  'Steering_espelho.002':[0,582]},
 africaTwin:{Steering_plastics_d:[6693,12447],Steering_wheeltexture:[0,138]},
 xj6:{Steering_Mirror:[0,7956],Steering_MirrorGlass:[0,270]},
 harley:{Steering_Mirror:[0,228],Steering_chrome:[1230,4158,22746,23538,24768,26904]},
};

// Handguards and mirrors share the same index buffer on the Africa Twin.
// Always rebuild from the original indices when either selection changes.
const guards:typeof stock={
 r1200gs:{Steering_object_0:[1299,2043,2154,2898]},
 africaTwin:{Steering_plastics_d:[13971,21066]},
 ktm450:{Steering_Orange_Plastics:[0,1848,7719,9444],Steering_Dark_Plastics:[2166,2844,9666,10164,13578,13758]}
};
function splitStock(parent:T.Group,id:VehicleId){
 const original=parent.children.filter(o=>o.name==='FactoryMirror');
 const names=new Set([...Object.keys(stock[id]??{}),...Object.keys(guards[id]??{})]);
 const changes=Array.from(names,name=>{
  const mesh=parent.getObjectByName(name) as T.Mesh;
  const geometry=mesh.geometry,index=geometry.index!;
  const before=index.array.slice();
  return (replace:boolean,protect:boolean)=>{
   // On the shared mesh the mirror spans precede the handguard spans.
   const ranges=[...(replace?stock[id]?.[name]??[]:[]),...(protect?guards[id]?.[name]??[]:[])];
   let start=0,count=0;
   for(let i=0;i<ranges.length;i+=2){
    index.array.set(before.subarray(start,ranges[i]),count);
    count+=ranges[i]-start;
    start=ranges[i+1];
   }
   index.array.set(before.subarray(start),count);
   index.needsUpdate=true;
   geometry.setDrawRange(0,ranges.length?count+before.length-start:Infinity);
  };
 });
 return (replace:boolean,protect:boolean)=>{
  for(const mesh of original)mesh.visible=!replace;
  for(const change of changes)change(replace,protect);
 };
}

// The R15 fairing has no stock mirrors in the source mesh.
function r15Mirrors(parent:T.Group,anchors:T.Vector3[]){
 const black=new T.MeshStandardMaterial({color:0x191b22,roughness:.45});
 const silver=new T.MeshStandardMaterial({color:0x94b3c8,metalness:.35,roughness:.22});
 const up=new T.Vector3(0,1,0);
 for(const [i,point] of anchors.entries()){
  const side=i?1:-1;
  const mount=new T.Group();
  mount.name='FactoryMirror';
  mount.position.copy(point);
  const end=new T.Vector3(side*.197,.113,-.038);
  const stalk=new T.Mesh(new T.CylinderGeometry(.009,.015,end.length(),8),black);
  stalk.position.copy(end).multiplyScalar(.5);
  stalk.quaternion.setFromUnitVectors(up,end.clone().normalize());
  const base=new T.Mesh(new T.SphereGeometry(.024,10,6),black);
  base.scale.set(.8,1,1.55);
  const shell=new T.Group();
  shell.position.copy(end);
  shell.rotation.set(.09,-side*.25,side*.21);
  const housing=new T.Mesh(new T.SphereGeometry(1,16,10),black);
  housing.scale.set(.088,.044,.038);
  const glass=new T.Mesh(housing.geometry,silver);
  glass.scale.set(.078,.035,.011);
  glass.position.z=-.029;
  shell.add(housing,glass);
  mount.add(base,stalk,shell);
  parent.add(mount);
 }
}

export function bindMirrors(id:VehicleId,bike:{body:T.Group;steering:T.Group}){
 const parent=id==='r15'||id==='gsx750'?bike.body:bike.steering;
 const anchors=id==='r1200gs'?[]:mounts[id].map(p=>parent.worldToLocal(new T.Vector3(...p).multiplyScalar(.001)));
 if(id==='r15')r15Mirrors(parent,anchors);
 let pair:T.Group|undefined,toggle:ReturnType<typeof splitStock>|undefined,protectedBar=false;
 return (enabled:boolean,protect=false)=>{
  enabled=enabled&&id!=='r1200gs';
  protect=protect&&!!guards[id];
  if(enabled===!!pair?.visible&&protectedBar===protect)return;
  protectedBar=protect;
  toggle??=splitStock(parent,id);
  toggle(enabled,protect);
  if(!enabled){if(pair)pair.visible=false;return}
  if(!pair){
   pair=new T.Group();pair.name='R1200GS_Mirrors';
   const stem=gsMirrorPart(false),glass=gsMirrorPart(true);
   stem.position.y=glass.position.y=.021;
   const socket=new T.Mesh(new T.CylinderGeometry(.015,.019,.037,8),stem.material);
   socket.position.y=.006;
   for(const [i,point] of anchors.entries()){
    const mount=new T.Group();
    mount.position.copy(point);mount.scale.x=i?1:-1;
    for(const part of [socket,stem,glass]){
     const mesh=part.clone();mesh.castShadow=mesh.receiveShadow=true;mount.add(mesh);
    }
    pair.add(mount);
   }
   parent.add(pair);
  }

  pair.visible=enabled;
 };
}
