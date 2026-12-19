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
 harley:{Steering_Mirror:[0,228],Steering_chrome:[1230,4158,22746,23538,24768,26904]},
};

function splitStock(parent:T.Group,id:VehicleId){
 const original=parent.children.filter(o=>o.name==='FactoryMirror');
 const changes=Object.entries(stock[id]??{}).map(([name,ranges])=>{
  const mesh=parent.getObjectByName(name) as T.Mesh;
  const geometry=mesh.geometry,index=geometry.index!;
  const before=index.array.slice();
  return (replace:boolean)=>{
   let start=0,count=0;
   if(replace)for(let i=0;i<ranges.length;i+=2){
    index.array.set(before.subarray(start,ranges[i]),count);
    count+=ranges[i]-start;
    start=ranges[i+1];
   }
   index.array.set(before.subarray(start),count);
   index.needsUpdate=true;
   geometry.setDrawRange(0,replace?count+before.length-start:Infinity);
  };
 });
 return (replace:boolean)=>{
  for(const mesh of original)mesh.visible=!replace;
  for(const change of changes)change(replace);
 };
}

export function bindMirrors(id:VehicleId,bike:{body:T.Group;steering:T.Group}){
 if(id==='r1200gs')return (_enabled:boolean)=>{};
 const parent=id==='gsx750'?bike.body:bike.steering;
 const anchors=mounts[id].map(p=>parent.worldToLocal(new T.Vector3(...p).multiplyScalar(.001)));
 let pair:T.Group|undefined,toggle:ReturnType<typeof splitStock>|undefined;
 return (enabled:boolean)=>{
  if(enabled===!!pair?.visible)return;
  if(!pair){
   toggle=splitStock(parent,id);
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
  toggle!(enabled);
  pair.visible=enabled;
 };
}
