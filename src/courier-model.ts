import * as T from 'three';
import {createBike,disposeBike} from './vehicle-models';
import {applyBikeColor,DEFAULT_COLORS} from './paint';
import type {Courier} from './couriers.mjs';

// Bake the actual loaned bike, accessories and a seated rider once. Cluster
// vertices within each part separately so paint never bleeds across materials.
export class Batch {
 constructor(private density=36){}
 private positions:number[]=[];
 private colors:number[]=[];
 private indices:number[]=[];
 private counts:number[]=[];

 add(mesh:T.Mesh,origin:T.Vector3){
  const g=mesh.geometry,pos=g.attributes.position,col=g.attributes.color;
  const material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
  if(!pos||!material?.visible||material.opacity<.45)return;
  // Workshop swaps shorten drawRange without deleting the original buffers.
  // Exclude hidden triangles and their vertices from the cluster averages.
  const order=g.index?.array,count=order?.length??pos.count;
  const start=g.drawRange.start,end=Math.min(count,start+g.drawRange.count);
  if(end-start<3)return;
  const used=order&&(start>0||end<count)?new Uint8Array(pos.count):undefined;
  if(used&&order)for(let i=start;i<end;i++)used[order[i]]=1;
  const tint='color' in material&&material.color instanceof T.Color?material.color:new T.Color();
  const cells=new Map<number,number>(),remap=new Uint32Array(pos.count);
  const v=new T.Vector3();
  for(let i=order?0:start;i<(order?pos.count:end);i++){
   if(used&&!used[i])continue;
   v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).sub(origin);
   const key=Math.round(v.x*this.density)*1048576+Math.round(v.y*this.density)*1024+Math.round(v.z*this.density);
   let j=cells.get(key);
   if(j===undefined){
    j=this.counts.length;
    cells.set(key,j);
    this.counts.push(1);
    this.positions.push(v.x,v.y,v.z);
    if(col&&material.vertexColors)this.colors.push(tint.r*col.getX(i),tint.g*col.getY(i),tint.b*col.getZ(i));
    else this.colors.push(tint.r,tint.g,tint.b);
   }else{
    this.counts[j]++;
    this.positions[j*3]+=v.x;this.positions[j*3+1]+=v.y;this.positions[j*3+2]+=v.z;
   }
   remap[i]=j;
  }
  for(let i=start;i+2<end;i+=3){
   const a=remap[order?order[i]:i],b=remap[order?order[i+1]:i+1],c=remap[order?order[i+2]:i+2];
   if(a!==b&&a!==c&&b!==c)this.indices.push(a,b,c);
  }
 }

 mesh(material:T.Material){
  for(let i=0;i<this.positions.length;i++)this.positions[i]/=this.counts[Math.floor(i/3)];
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.setIndex(this.indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return new T.Mesh(g,material);
 }
}

export function courierModel(r:Courier,preparing:boolean){
 const source=createBike(r.bike);
 let keepSource=false;
 try{
  source.applyStyle(r);
  applyBikeColor(source,r.color||DEFAULT_COLORS[r.bike]);
  source.riderRig.setOutfit({top:'motoboy'},{top:parseInt(r.vest.slice(1),16)});
  source.cargo.visible=true;
  // Remote bikes arrive mid-ride. Don't run geometry reduction on a live frame.
  if(!preparing){
   source.root.traverse(o=>{if(o instanceof T.Light)o.visible=false});
   keepSource=true;
   return {root:source.root,cargo:source.cargo,dispose:()=>disposeBike(source),
    update(speed:number,dt:number,night:number){
     source.roll(speed*dt,false);
     source.riderRig.update(speed,0,dt,false,0,0,false,0,0,false);
     source.headlight?.update(night,true,false);
    }};
  }
  source.riderRig.update(12,0,1);
  if(source.headlight)source.headlight.lens.material.opacity=1;
  source.root.updateMatrixWorld(true);

  const root=new T.Group();
  root.name='courier-'+r.bike;
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.74,side:T.DoubleSide});
  const body=new Batch(),front=new Batch(),rear=new Batch(),lamp=new Batch();
  const light=new T.MeshStandardMaterial({color:0xffefce,emissive:0xffefce,side:T.DoubleSide});
  const zero=new T.Vector3(),hubs=source.wheels.map(w=>new T.Vector3().setFromMatrixPosition(w.matrixWorld));
  source.root.traverseVisible(o=>{
   if(!(o instanceof T.Mesh))return;
   if(o===source.headlight?.lens){lamp.add(o,zero);return}
   for(let part:T.Object3D|null=o;part;part=part.parent){
    if(part===source.wheels[0]){rear.add(o,hubs[0]);return}
    if(part===source.wheels[1]){front.add(o,hubs[1]);return}
   }
   body.add(o,zero);
  });
  const wheels=[rear.mesh(paint),front.mesh(paint)];
  wheels.forEach((w,i)=>w.position.copy(hubs[i]));
  root.add(body.mesh(paint),...wheels);
  if(source.headlight)root.add(lamp.mesh(light));
  const cargo=new T.Group();
  cargo.applyMatrix4(source.cargo.matrixWorld);
  root.add(cargo);
  return {root,cargo,update(speed:number,dt:number,night:number){
   wheels.forEach((w,i)=>w.rotation.x+=speed*dt/Math.max(.12,hubs[i].y));
   light.emissiveIntensity=2*night;
  },dispose(){
   const materials=new Set<T.MeshStandardMaterial>();
   root.traverse(o=>{
    if(o instanceof T.Mesh){o.geometry.dispose();materials.add(o.material)}
   });
   for(const m of materials){m.map?.dispose();m.dispose()}
  }};
 }finally{if(!keepSource)disposeBike(source)}
}
