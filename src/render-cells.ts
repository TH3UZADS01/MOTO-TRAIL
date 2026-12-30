import * as T from 'three';

// Road indices follow the survey. Trim contiguous ends, keeping one draw
// per material and all triangles between the first and last visible blocks.
export class RoadRange {
 private readonly blocks:T.Box3[]=[];
 private readonly stride=768;
 private readonly length:number;
 constructor(readonly mesh:T.Mesh){
  const g=mesh.geometry,index=g.index!,position=g.attributes.position;
  this.length=index.count;
  const v=new T.Vector3();
  for(let start=0;start<this.length;start+=this.stride){
   const box=new T.Box3(),end=Math.min(start+this.stride,this.length);
   for(let i=start;i<end;i++)box.expandByPoint(v.fromBufferAttribute(position,index.getX(i)));
   this.blocks.push(box.applyMatrix4(mesh.matrixWorld).expandByScalar(.01));
  }
 }
 private outside(i:number,view:T.Frustum,shadow?:T.Frustum){
  const b=this.blocks[i];
  return !view.intersectsBox(b)&&!(this.mesh.castShadow&&shadow?.intersectsBox(b));
 }
 clip(view:T.Frustum,shadow?:T.Frustum){
  let first=0,last=this.blocks.length-1;
  while(first<=last&&this.outside(first,view,shadow))first++;
  if(first>last)return false;
  while(last>first&&this.outside(last,view,shadow))last--;
  this.mesh.geometry.setDrawRange(first*this.stride,Math.min(this.length,(last+1)*this.stride)-first*this.stride);
  return true;
 }
 restore(){this.mesh.geometry.setDrawRange(0,Infinity)}
}

// The generator already freezes the transforms. Stop Three's scene walk at
// the cell root too, including for cells retained in the streaming cache.
export class StaticCell extends T.Group {
 readonly batches:{object:T.InstancedMesh;bounds:T.Box3}[]=[];
 readonly roads:RoadRange[]=[];
 readonly bounds=new T.Box3();
 freeze(){
  this.updateMatrixWorld(true);
  this.bounds.setFromObject(this);
  this.traverse(o=>{
   o.matrixAutoUpdate=false;
   o.matrixWorldAutoUpdate=false;
   if(o instanceof T.InstancedMesh){
    if(!o.count)o.visible=false;
    else{
     if(!o.boundingSphere)o.computeBoundingSphere();
     if(!o.boundingBox)o.computeBoundingBox();
     this.batches.push({object:o,bounds:o.boundingBox!.clone().applyMatrix4(o.matrixWorld)});
    }
   }else if(o instanceof T.Mesh){
    const g=o.geometry;
    if(!g.boundingSphere)g.computeBoundingSphere();
    // Only private, immutable road buffers. Terrain swaps its index with LOD.
    if((g.attributes.paving||g.attributes.profile)&&g.index?.count>768&&g.drawRange.count===Infinity)
     this.roads.push(new RoadRange(o));
   }
  });
 }
 override updateMatrixWorld(force?:boolean){
  if(this.matrixWorldAutoUpdate)super.updateMatrixWorld(force);
 }
}

export class RenderView {
 private projection=new T.Matrix4();
 readonly frustum=new T.Frustum();
 private sphere=new T.Sphere();
 set(camera:T.Camera){
  camera.updateMatrixWorld();
  this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  return this;
 }
 contains(x:number,y:number,z:number,radius:number){
  this.sphere.center.set(x,y,z);
  this.sphere.radius=radius;
  return this.frustum.intersectsSphere(this.sphere);
 }
}
