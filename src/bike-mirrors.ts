import {validMirror,type MirrorChoice} from './custom-kit.mjs';
import * as T from 'three';
import {r15Mirrors} from './r15-details';
import {removeTwisterMirrors,twisterMirrors} from './twister-mirrors';
import {gsMirrorPart} from './imported-bike';
import {buildMirrorGlass,glassSelector} from './mirror-glass';
import type {VehicleId} from './vehicles';

// Points on the exported control clamps, in millimetres in the neutral bike frame.
// GSX and R15 mirrors bolt to the fairing instead of turning with the handlebars.
type Mount=[number,number,number];
const mounts:Record<VehicleId,[Mount,Mount]>={
 saveiro:[[-865,1005,651],[865,1005,690]],
 r1200gs:[[-234,1196,306],[234,1196,306]],
 pop:[[-209,1022,242],[209,1022,243]],
 cg150:[[-202,1043,216],[202,1043,216]],
 sahara:[[-223,1251,212],[223,1250,206]],
 cub:[[-236,1032,234],[221,1032,234]],
 tiger660:[[-231,1098,415],[246,1097,416]],
 xt660r:[[-206,1211,270],[212,1201,220]],tiger800:[[-272,1224,300],[285,1233,293]],africaTwin:[[-287,1194,251],[219,1183,256]],
 twister:[[-202,987,332],[201,987,332]],
 yz450f:[[-247,1227,253],[246,1225,253]],crf450r:[[-247,1227,253],[246,1225,253]],ktm450:[[-230,1203,295],[231,1214,296]],
 biz:[[-161,1015,292],[162,1015,294]],
 r15:[[-132,979,504],[134,979,504]],
 xj6:[[-197,1049,364],[197,1049,364]],
 harley:[[-220,1107,214],[221,1107,214]],
 gsx750:[[-137,981,597],[137,981,597]],
 caloi:[[-196,905,188],[196,905,188]],
 urban:[[-207,1050,260],[203,1060,260]],
};

// Half-open index spans of the factory stems, shells, indicators and glass.
// The same meshes also contain controls and chassis parts that must stay visible.
const stock:Partial<Record<VehicleId,Record<string,number[]>>>={
 tiger660:{Steering_Mirror:[0,11406],Steering_MirrorGlass:[0,84]},
 r1200gs:{Steering_object_0:[12585,16569],Steering_object_17:[0,144]},
 pop:{Steering_DarkMetal:[13596,14124],Steering_BlackPlastic:[10575,13743],Steering_MirrorGlass:[0,3168]},
 cub:{Steering_Atlas:[1824,2313]},
 gsx750:{Body_renan__spec:[990,28392],Body_Matte__FF00FFC8__spec_FR:[0,2733],
  Body_Matte__FFCCCCCC__spec:[0,69],Body_Matte__6BFFFFFF__prim_spec_trans:[0,2304]},
 africaTwin:{Steering_plastics_d:[6693,12447],Steering_wheeltexture:[0,138]},
 biz:{Steering_Mirror:[0,36096],Steering_MirrorGlass:[0,300]},
 xj6:{Steering_Mirror:[0,7956],Steering_MirrorGlass:[0,270]},
 harley:{Steering_Mirror:[0,228],Steering_chrome:[1230,4158,22746,23538,24768,26904]},
};

// Handguards and mirrors share the same index buffer on the Africa Twin.
// Always rebuild from the original indices when either selection changes.
const guards:typeof stock={
 tiger660:{Steering_Guards:[0,2412]},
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
   // The GS and Africa Twin store these disjoint spans in opposite orders.
   const ranges=[...(replace?stock[id]?.[name]??[]:[]),...(protect?guards[id]?.[name]??[]:[])].sort((a,b)=>a-b);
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

type Rig={body:T.Group;steering:T.Group};
type Factory=(id:VehicleId)=>Rig;
type Donor=Exclude<MirrorChoice,'none'>;
const templates=new Map<Donor,T.Group>();
const parentOf=(id:VehicleId,bike:Rig)=>id==='r15'||id==='gsx750'?bike.body:bike.steering;
const point=(p:Mount)=>new T.Vector3(...p).multiplyScalar(.001);

// Copy just the factory triangles on one side. Controls, guards and the
// rest of the source bike never become part of the cached accessory.
function extract(id:Donor,mesh:T.Mesh,ranges:number[],side:number,origin:T.Vector3){
 const g=mesh.geometry,index=g.index!,pos=g.attributes.position;
 const select=glassSelector(id,mesh),glassOffsets:number[]=[];
 const ids=new Map<number,number>(),faces:number[]=[];
 for(let r=0;r<ranges.length;r+=2)for(let k=ranges[r];k<ranges[r+1];k+=3){
  const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
  if((pos.getX(a)+pos.getX(b)+pos.getX(c))*side<=0)continue;
  if(select?.(k))glassOffsets.push(faces.length);
  for(const v of [a,b,c]){
   if(!ids.has(v))ids.set(v,ids.size);
   faces.push(ids.get(v)!);
  }
 }
 if(!faces.length)return;
 const geometry=new T.BufferGeometry();
 for(const key of ['position','normal','uv']){
  const attr=g.getAttribute(key);
  if(!attr)continue;
  const values=new Float32Array(ids.size*attr.itemSize);
  for(const [v,i] of ids)for(let j=0;j<attr.itemSize;j++)values[i*attr.itemSize+j]=attr.getComponent(v,j);
  geometry.setAttribute(key,new T.BufferAttribute(values,attr.itemSize));
 }
 geometry.setIndex(faces);
 geometry.applyMatrix4(mesh.matrixWorld).translate(-origin.x,-origin.y,-origin.z);
 const part=new T.Mesh(geometry,mesh.material);
 if(glassOffsets.length)part.userData.glassOffsets=glassOffsets;
 part.castShadow=part.receiveShadow=true;
 return part;
}

function donorTemplate(id:Donor,build:Factory){
 const cached=templates.get(id);
 if(cached)return cached;
 const pair=new T.Group();
 pair.name=id.toUpperCase()+'_Mirrors';
 if(id==='r15')r15Mirrors(pair,[new T.Vector3(),new T.Vector3()]);
 else if(id==='twister')twisterMirrors(pair,[new T.Vector3(),new T.Vector3()]);
 else if(id==='r1200gs'){
  const stem=gsMirrorPart(false),glass=gsMirrorPart(true);
  glass.name='Steering_object_17';
  stem.position.y=glass.position.y=.021;
  const socket=new T.Mesh(new T.CylinderGeometry(.015,.019,.037,8),stem.material);
  socket.position.y=.006;
  for(const side of [-1,1]){
   const mount=new T.Group();mount.scale.x=side;
   for(const part of [socket,stem,glass]){
    part.castShadow=part.receiveShadow=true;mount.add(part.clone());
   }
   pair.add(mount);
  }
 }else{
  const parent=parentOf(id,build(id));
  parent.updateWorldMatrix(true,true);
  for(const i of [0,1]){
   const mount=new T.Group();
   // The Cub and Vespa supply one mirror. Reflect it for the other side.
   const source=id==='cub'||id==='caloi'?1:i,origin=point(mounts[id][source]);
   if(source!==i)mount.scale.x=-1;
   for(const mesh of parent.children){
    if(!(mesh instanceof T.Mesh))continue;
    const spans=stock[id]?.[mesh.name];
    if(spans){
     const part=extract(id,mesh,spans,source?1:-1,origin);
     if(part)mount.add(part);
    }else if(mesh.name==='FactoryMirror'){
     if(mesh.geometry.index&&mesh.position.lengthSq()===0){
      const part=extract(id,mesh,[0,mesh.geometry.index.count],source?1:-1,origin);
      if(part)mount.add(part);
     }else{
      const part=mesh.clone();
      mesh.matrixWorld.decompose(part.position,part.quaternion,part.scale);
      if((part.position.x>0)!==!!source)continue;
      part.position.sub(origin);mount.add(part);
     }
    }
   }
   pair.add(mount);
  }
 }
 pair.traverse(o=>{
  if(o instanceof T.Mesh){
   for(const map of [o.material.map,o.material.roughnessMap])if(map)map.userData.sharedAsset=true;
  }
 });
 templates.set(id,pair);
 return pair;
}

export function bindMirrors(id:VehicleId,bike:Rig,build:Factory){
 const parent=parentOf(id,bike);
 const anchors=mounts[id].map(p=>parent.worldToLocal(point(p)));
 if(id==='r15')r15Mirrors(parent,anchors);
 if(id==='twister'){
  removeTwisterMirrors(parent);
  twisterMirrors(parent,anchors);
 }
 const pairs=new Map<Donor,T.Group>();
 let active:MirrorChoice|undefined,toggle:ReturnType<typeof splitStock>|undefined,protectedBar=false;
 const panes=new Map<VehicleId,T.Group>();
 let current:T.Group|undefined;
 function reflect(texture:T.Texture|null){
  if(!texture||active==='none'){
   if(current)current.visible=false;
   return false;
  }
  const model=active??id;
  if(!current){
   current=panes.get(model);
   if(!current){
    current=buildMirrorGlass(model,parent,active?pairs.get(active):undefined);
    panes.set(model,current);
    if(current.children.length)parent.add(current);
   }
  }
  current.visible=true;
  for(const pane of current.children){
   const material=(pane as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material;
   if(material.map!==texture){material.map=texture;material.needsUpdate=true}
  }
  return current.children.length>0;
 }
 function apply(choice:MirrorChoice|undefined,protect=false){
  if(choice===id||!validMirror(choice))choice=undefined;
  protect=protect&&!!guards[id];
  if(active===choice&&protectedBar===protect)return;
  if(current)current.visible=false;
  current=undefined;
  protectedBar=protect;
  toggle??=splitStock(parent,id);
  toggle(choice!==undefined,protect);
  if(active&&active!=='none')pairs.get(active)!.visible=false;
  active=choice;
  if(!choice||choice==='none')return;
  let pair=pairs.get(choice);
  if(!pair){
   pair=donorTemplate(choice,build).clone();
   // Each rendered bike owns disposable geometry and materials.
   pair.traverse(o=>{
    if(o instanceof T.Mesh){o.geometry=o.geometry.clone();o.material=o.material.clone()}
   });
   pair.children.forEach((mount,i)=>mount.position.copy(anchors[i]));
   parent.add(pair);pairs.set(choice,pair);
  }
  pair.visible=true;
 }
 return {apply,reflect};
}
