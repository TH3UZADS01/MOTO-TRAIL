import {natureMaterial} from './nature-materials';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {isTree,plantAt,type Plant} from './biomes';
// Shared low-poly meshes; each chunk only owns instance buffers, never these geometries.
export function vegetationFactory(){
 const joined=(parts:T.BufferGeometry[])=>{const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g};
 const ell=(x:number,y:number,z:number,sx:number,sy:number,sz:number)=>new T.IcosahedronGeometry(1,0).scale(sx,sy,sz).translate(x,y,z);
 const cylinder=(x:number,y:number,z:number,r:number,h:number)=>new T.CylinderGeometry(r,r*1.15,h,6).translate(x,y,z);
 const geometries:Record<Plant,T.BufferGeometry>={
  broadleaf:joined([ell(0,6,0,3.5,3.2,3),ell(1.8,5.5,.6,2.2,2.4,2.3)]),
  pine:joined([new T.ConeGeometry(3.1,6,7).translate(0,5,0),new T.ConeGeometry(2.1,4,7).translate(0,8,0)]),
  palm:joined(Array.from({length:7},(_,i)=>new T.SphereGeometry(1,6,4).scale(.45,.2,3.4).rotateX(.2).translate(0,8,2.2).rotateY(i*Math.PI*2/7))),
  cactus:joined([cylinder(0,1.8,0,.32,3.6),cylinder(.85,2,0,.22,1.7),cylinder(-.7,1.5,0,.2,1.4),new T.CylinderGeometry(.2,.2,1.6,6).rotateZ(Math.PI/2).translate(.1,1.4,0)]),
  shrub:joined([ell(0,.65,0,1.5,.8,1.1),ell(.8,.5,.4,.8,.6,.8)]),
  grass:joined(Array.from({length:3},(_,i)=>new T.ConeGeometry(.35,.9,3).translate((i-1)*.3,.45,0).rotateY(i*1.3)))
 };
 const bark=natureMaterial('bark',0x6b5944),foliage=natureMaterial('leaves');
 const trunkGeometry=new T.CylinderGeometry(.24,.4,1,6),dummy=new T.Object3D();
 return function makeVegetation(samples:{x:number;y:number;z:number;s:number;r:number;rotation:number;tint:number;kind?:Plant}[]){
  const group=new T.Group(),details=new T.Group(),hits:{x:number;z:number;r:number}[]=[];group.add(details);
  const counts=new Map<Plant,number>();
  let treeCount=0;
  const kinds=samples.map(p=>{
   const kind=p.kind??plantAt(p.x,p.z,p.r);
   counts.set(kind,(counts.get(kind)??0)+1);
   if(isTree(kind))treeCount++;
   return kind;
  });
  const meshes=new Map<Plant,T.InstancedMesh>();
  for(const [kind,count] of counts){
   const mesh=new T.InstancedMesh(geometries[kind],foliage,count);
   mesh.count=0;
   meshes.set(kind,mesh);
   (kind==='grass'||kind==='shrub'?details:group).add(mesh);
  }
  const trunks=treeCount?new T.InstancedMesh(trunkGeometry,bark,treeCount):null;
  if(trunks){trunks.count=0;group.add(trunks)}
  for(const [index,p] of samples.entries()){
   const kind=kinds[index],m=meshes.get(kind)!;
   dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.rotation,0);dummy.scale.set(p.s,p.s*(.85+p.tint*.3),p.s);dummy.updateMatrix();m.setMatrixAt(m.count,dummy.matrix);
   const dry=kind==='cactus'||kind==='shrub';
   const leaf=new T.Color().setHSL(dry?.19:.29+p.tint*.075,dry?.24:.62,dry?.25+p.tint*.13:.16+p.tint*.12);
   m.setColorAt(m.count++,leaf);
   if(trunks&&isTree(kind)){const h=(kind==='palm'?8:4)*(.85+p.tint*.3);dummy.position.y=p.y+h*p.s/2;dummy.scale.set(p.s,h*p.s,p.s);dummy.updateMatrix();trunks.setMatrixAt(trunks.count++,dummy.matrix);hits.push({x:p.x,z:p.z,r:.45*p.s})}else if(kind==='cactus')hits.push({x:p.x,z:p.z,r:.45*p.s});
  }
  group.traverse(o=>{if(o instanceof T.InstancedMesh){o.castShadow=true;o.receiveShadow=true;o.computeBoundingBox();o.computeBoundingSphere()}});
  return {group,details,hits};
 };
}

