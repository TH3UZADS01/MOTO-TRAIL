import * as T from 'three';

// The generator already freezes the transforms. Stop Three's scene walk at
// the cell root too, including for cells retained in the streaming cache.
export class StaticCell extends T.Group {
 readonly batches:{object:T.InstancedMesh;bounds:T.Box3}[]=[];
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
   }else if(o instanceof T.Mesh&&!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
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
