import * as T from 'three';

export function joint(parent:T.Object3D,name:string,x=0,y=0,z=0){
 const node=new T.Group();
 node.name=name;
 node.position.set(x,y,z);
 parent.add(node);
 return node;
}

// Animation inputs and contact readouts use rider coordinates. Only the unscaled
// pivots above the visible pieces carry transforms down the anatomical chain.
export function rigidChain(socket:T.Group,upperMesh:T.Mesh,lowerMesh:T.Mesh,tipMesh:T.Object3D,
 name:string,upperLength:number,lowerLength:number,upperRadius:number,lowerRadius:number,
 tipOffset:T.Vector3,minAngle:number,maxAngle:number){
 const upper=joint(socket,name+' proximal'),lower=joint(upper,name+' hinge',0,upperLength),
  tip=joint(lower,name+' distal',0,lowerLength);
 upper.add(upperMesh); lower.add(lowerMesh); tip.add(tipMesh);
 upperMesh.position.set(0,upperLength/2,0);
 lowerMesh.position.set(0,lowerLength/2,0);
 upperMesh.scale.set(upperRadius,upperLength,upperRadius);
 lowerMesh.scale.set(lowerRadius,lowerLength,lowerRadius);
 tipMesh.position.copy(tipOffset);

 const up=new T.Vector3(0,1,0),direction=new T.Vector3(),pole=new T.Vector3();
 const upperQ=new T.Quaternion(),lowerQ=new T.Quaternion();
 const upperPose=new T.Object3D(),lowerPose=new T.Object3D();
 upperPose.scale.copy(upperMesh.scale);lowerPose.scale.copy(lowerMesh.scale);
 // Angles at the hinge, measured between the two bones, in radians.
 const squared=upperLength*upperLength+lowerLength*lowerLength,twice=2*upperLength*lowerLength;
 const minReach=Math.sqrt(squared-twice*Math.cos(minAngle));
 const maxReach=Math.sqrt(squared-twice*Math.cos(maxAngle));
 const projectedUp=new T.Vector3();
 function apply(start:T.Vector3,end:T.Vector3,hint:T.Vector3,parentQ:T.Quaternion,tipQ:T.Quaternion,
                roadUp?:T.Vector3,minHeight=0){
  direction.subVectors(end,start);
  const raw=direction.length();
  if(raw>1e-8)direction.multiplyScalar(1/raw);else direction.set(0,-1,0);
  // The angle at the elbow/knee bounds both extension and flexion.
  const distance=T.MathUtils.clamp(raw,minReach,maxReach);
  pole.subVectors(hint,start);
  pole.addScaledVector(direction,-pole.dot(direction));
  if(pole.lengthSq()<1e-10){
   pole.set(0,0,1);
   if(Math.abs(direction.z)>.9)pole.set(0,1,0);
   pole.addScaledVector(direction,-pole.dot(direction));
  }
  pole.normalize();
  const along=(upperLength*upperLength-lowerLength*lowerLength+distance*distance)/(2*distance);
  const radius=Math.sqrt(Math.max(0,upperLength*upperLength-along*along));
  hint.copy(start).addScaledVector(direction,along);
  // The knee swings around the hip-to-ankle axis. Restrict that arc to
  // the part above the road without stretching either bone.
  if(roadUp&&hint.dot(roadUp)+radius*pole.dot(roadUp)<minHeight){
   projectedUp.copy(roadUp).addScaledVector(direction,-roadUp.dot(direction));
   const reach=radius*projectedUp.length();
   if(reach>1e-8){
    projectedUp.normalize();
    const lift=T.MathUtils.clamp((minHeight-hint.dot(roadUp))/reach,-1,1);
    pole.addScaledVector(projectedUp,-pole.dot(projectedUp));
    if(pole.lengthSq()<1e-12)pole.crossVectors(direction,projectedUp);
    pole.normalize().multiplyScalar(Math.sqrt(1-lift*lift)).addScaledVector(projectedUp,lift);
   }
  }
  hint.addScaledVector(pole,radius);
  end.copy(start).addScaledVector(direction,distance);
  upperQ.setFromUnitVectors(up,direction.subVectors(hint,start).normalize());
  lowerQ.setFromUnitVectors(up,direction.subVectors(end,hint).normalize());
  upper.quaternion.copy(parentQ).invert().multiply(upperQ);
  lower.quaternion.copy(upperQ).invert().multiply(lowerQ);
  tip.quaternion.copy(lowerQ).invert().multiply(tipQ);
  upperPose.position.copy(start).lerp(hint,.5);upperPose.quaternion.copy(upperQ);
  lowerPose.position.copy(hint).lerp(end,.5);lowerPose.quaternion.copy(lowerQ);
 }
 return {socket,upper,lower,tip,upperPose,lowerPose,maxReach,apply};
}
