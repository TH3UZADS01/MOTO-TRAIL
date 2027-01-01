import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {RiderRig} from './rider';
import type {VehicleId} from './vehicles';

// Half-open index spans of the blades and ball ends in the packed Steering
// meshes. Their housings, switches, mirrors and guards stay on the bar.
const fixed:Partial<Record<VehicleId,Record<string,number[]>>>={
 // ML chrome also contains the handlebar tube between the blade spans.
 urban:{CROMADO:[0,102,150,153,168,495,5433,5436,5439,5442,5469,5484,5559,5562,
  5571,5772,5778,5781,5787,5808,5811,5865]},
 pop:{Rubber:[3432,5160]},
 cub:{Atlas:[3540,3702]},
 cg150:{Steering_Material0:[12135,12369,16989,25551]},
 sahara:{Steering_Material2:[1803,2613]},
 gsx750:{Material:[0,12312]},
 xt660r:{Metal:[26271,28836,29289,31854]},
 r1200gs:{object_12:[72,1368]},
 africaTwin:{gray56:[1140,4386]},
 tiger660:{Lever:[0,1371]},
 tiger800:{ID156:[5994,11760],ID1736:[19980,23487]},
 harley:{chrome:[0,1230,23538,24768]},
 xj6:{ID618:[5808,6102,6369,6669]},
 ktm450:{Shiny_Aluminium:[0,1230,19302,20544]},
 biz:{Rubber:[5088,5121,5145,5154,5181,5187,5190,5196,5727,5739,5745,5769,6090,6099,
  6108,6111,6231,6237,6240,6246,6285,6291,6495,6504,6639,6645,6714,6726,6900,6906,
  6912,6915,6945,6951,7065,7071,7113,7221,7275,7284,7305,7308,7848,7854,7899,8373]},
 r15:{Metal:[0,858,882,888,897,906,909,915,921,942,948,957,963,966,981,1002,1011,1020,
  1026,1032,1038,1047,1053,1401,1581,3333]},
};

// Resolve interleaved faces only once, even when a room spawns several bikes.
function stockBlades(id:VehicleId,steering:T.Group){
 const geometry=(name:string)=>(steering.getObjectByName('Steering_'+name) as T.Mesh).geometry;
 if(id==='twister'&&!fixed.twister){
  const g=geometry('mascara_tanque'),p=g.attributes.position,idx=g.index!.array;
  const ranges:number[]=[];
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   if(Math.abs(p.getX(a)+p.getX(b)+p.getX(c))>.230*3&&
      p.getZ(a)+p.getZ(b)+p.getZ(c)>-.052*3&&p.getY(a)+p.getY(b)+p.getY(c)<-.075*3)ranges.push(i,i+3);
  }
  fixed.twister={mascara_tanque:ranges};
 }
 if(id==='r15'&&!fixed.r15!.Rubber){
  // The R15 duplicates the lever surfaces in the rubber material, in a
  // different triangle order. Match positions before masking the metal.
  const metal=geometry('Metal'),rubber=geometry('Rubber'),spans=fixed.r15!.Metal;
  const point=new T.Vector3(),key=(g:T.BufferGeometry,i:number)=>
   point.fromBufferAttribute(g.attributes.position,g.index!.getX(i)).toArray().join();
  const vertices=new Set<string>(),ranges:number[]=[];
  for(let j=0;j<spans.length;j+=2)for(let i=spans[j];i<spans[j+1];i++)vertices.add(key(metal,i));
  for(let i=0;i<rubber.index!.count;i+=3)if(vertices.has(key(rubber,i)))ranges.push(i,i+3);
  fixed.r15!.Rubber=ranges;
 }
 for(const [name,spans] of Object.entries(fixed[id]??{})){
  const index=geometry(name).index!.array;
  // Collapse only these triangles. Workshop swaps address the original index
  // offsets, including the Harley mirrors in the same chrome buffer.
  for(let j=0;j<spans.length;j+=2)index.fill(index[spans[j]],spans[j],spans[j+1]);
 }
}

function join(parts:T.BufferGeometry[]){
 const g=mergeGeometries(parts);
 for(const part of parts)part.dispose();
 return g;
}

// In grip coordinates, +X runs from the hinge towards the bar end. Leave
// clearance for the ring and little fingers when the lever is fully pulled.
function blade(){
 const tip=new T.Vector3(.145,0,.046);
 const curve=new T.CatmullRomCurve3([
  new T.Vector3(),new T.Vector3(.025,0,.009),new T.Vector3(.061,0,.012),
  new T.Vector3(.086,0,.016),new T.Vector3(.123,0,.032),
  new T.Vector3(.136,0,.036),tip
 ]);
 return join([
  new T.CylinderGeometry(.011,.011,.011,12),
  new T.TubeGeometry(curve,16,.0056,8,false),
  new T.SphereGeometry(.0085,10,6).translate(tip.x,tip.y,tip.z)
 ]);
}

function bracket(){
 return join([
  new T.CylinderGeometry(.019,.019,.02,12).rotateZ(Math.PI/2).translate(0,0,-.036),
  new T.BoxGeometry(.017,.019,.025).translate(0,0,-.015),
  new T.CylinderGeometry(.006,.006,.023,10)
 ]);
}

const bladeTemplate=blade(),bracketTemplate=bracket();

export function bindHandlebarLevers(id:VehicleId,steering:T.Group,rig:RiderRig){
 stockBlades(id,steering);
 const dark=id==='pop'||id==='biz'||id==='r15'||id==='tiger800';
 const metal=new T.MeshStandardMaterial({color:dark?0x414448:0xbcc2c5,metalness:.48,roughness:.34});
 const base=new T.MeshStandardMaterial({color:0x35383c,metalness:.36,roughness:.52});
 const handle=bladeTemplate.clone(),housing=bracketTemplate.clone();
 const axis=new T.Vector3(0,1,-.27).normalize();
 return rig.limbs.filter(({side,lever})=>{
  lever.enabled=!(id==='biz'&&side===1);
  return lever.enabled;
 }).map(({side,gripCenter,gripRotation,lever})=>{
  const mount=new T.Group();
  mount.name=side===1?'Clutch perch':'Front brake perch';
  mount.quaternion.copy(gripRotation);
  mount.position.set(-side*.09,.004,.036).applyQuaternion(gripRotation).add(gripCenter);
  mount.scale.x=side;
  const fixedPart=new T.Mesh(housing,base),arm=new T.Mesh(handle,metal);
  arm.name=side===1?'Clutch lever':'Front brake lever';
  arm.castShadow=arm.receiveShadow=fixedPart.castShadow=fixedPart.receiveShadow=true;
  mount.add(fixedPart,arm);
  steering.add(mount);
  lever.move=amount=>arm.quaternion.setFromAxisAngle(axis,amount*.265);
  return arm;
 });
}
