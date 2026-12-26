import * as T from 'three';
import {r15Mirrors} from './r15-details';
import {gsMirrorPart} from './imported-bike';
import type {VehicleId} from './vehicles';

// Points on the exported control clamps, in millimetres in the neutral bike frame.
// GSX and R15 mirrors bolt to the fairing instead of turning with the handlebars.
type Mount=[number,number,number];
const mounts:Record<Exclude<VehicleId,'r1200gs'>,[Mount,Mount]>={
 pop:[[-209,1022,242],[209,1022,243]],
 cg150:[[-202,1043,216],[202,1043,216]],
 sahara:[[-223,1251,212],[223,1250,206]],
 cub:[[-236,1032,234],[221,1032,234]],
 xt660r:[[-206,1211,270],[212,1201,220]],tiger800:[[-272,1224,300],[285,1233,293]],africaTwin:[[-287,1194,251],[219,1183,256]],
 twister:[[-202,987,332],[201,987,332]],
 ktm450:[[-230,1203,295],[231,1214,296]],
 biz:[[-161,1015,292],[162,1015,294]],
 r15:[[-132,979,504],[134,979,504]],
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
 biz:{Steering_Mirror:[0,36096],Steering_MirrorGlass:[0,300]},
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
