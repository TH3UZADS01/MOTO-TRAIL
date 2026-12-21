import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const up=v(0,1,0);
const pad=(x:number,y:number,z:number,r:number)=>new RoundedBoxGeometry(x,y,z,2,r);

function strut(a:T.Vector3,b:T.Vector3,start:number,end:number){
 const axis=b.clone().sub(a);
 const mid=a.clone().lerp(b,.5);
 return new T.CylinderGeometry(end,start,axis.length(),10)
  .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
  .translate(mid.x,mid.y,mid.z);
}

// Batch fixed details of the same finish into one draw call.
function part(parent:T.Group,name:string,material:T.MeshStandardMaterial,...pieces:T.BufferGeometry[]){
 const geometry=mergeGeometries(pieces.map(p=>p.index?p.toNonIndexed():p));
 const mesh=new T.Mesh(geometry,material);
 mesh.name=name;
 mesh.castShadow=mesh.receiveShadow=true;
 parent.add(mesh);
}

export function r15Mirrors(parent:T.Group,anchors:T.Vector3[]){
 const black=new T.MeshStandardMaterial({color:0x191c21,roughness:.48});
 const glass=new T.MeshStandardMaterial({color:0xa4bfce,metalness:.26,roughness:.17});
 const alloy=new T.MeshStandardMaterial({color:0x84858a,metalness:.48});
 // Trace the rising outer tip and narrower inner corner in the plane of the glass.
 const shape=new T.Shape();
 shape.moveTo(-.076,-.018);
 shape.quadraticCurveTo(-.066,.017,-.034,.03);
 shape.lineTo(.067,.049);
 shape.quadraticCurveTo(.086,.052,.082,.032);
 shape.lineTo(.071,-.015);
 shape.quadraticCurveTo(.064,-.041,.018,-.043);
 shape.lineTo(-.05,-.038);
 shape.quadraticCurveTo(-.079,-.036,-.076,-.018);
 const shell=new T.ExtrudeGeometry(shape,{depth:.014,curveSegments:5,bevelThickness:.009,bevelSize:.004,bevelSegments:2});
 const lens=new T.ShapeGeometry(shape,5).scale(.92,.85,1);
 // Reverse the lens winding without reversing the asymmetric outline.
 const index=lens.index!;
 for(let i=0;i<index.count;i+=3){
  const a=index.getX(i);
  index.setX(i,index.getX(i+1));index.setX(i+1,a);
 }
 lens.computeVertexNormals();
 for(const [i,anchor] of anchors.entries()){
  const mount=new T.Group();
  mount.name='FactoryMirror';
  mount.position.copy(anchor);
  mount.scale.x=i?1:-1;
  const joint=v(.015,.026,-.002),elbow=v(.074,.118,-.052),tip=v(.104,.147,-.067);
  part(mount,'Mirror base and arm',black,
   pad(.049,.016,.079,.008).rotateX(.54).rotateZ(-.26).translate(0,.007,0),
   strut(v(0,0,0),joint,.022,.016),strut(joint,elbow,.010,.008),
   strut(elbow,tip,.008,.014),new T.SphereGeometry(.016,10,7).translate(joint.x,joint.y,joint.z));
  part(mount,'Mirror pivot',alloy,strut(v(.024,.026,-.002),v(.032,.026,-.002),.007,.007));
  const head=new T.Group();
  head.position.set(.164,.17,-.082);
  head.rotation.set(.09,-.29,.19);
  const housing=new T.Mesh(shell,black);
  housing.castShadow=true;
  const pane=new T.Mesh(lens,glass);
  pane.position.z=-.0095;
  pane.name='R15 mirror glass';
  head.add(housing,pane);
  mount.add(head);
  parent.add(mount);
 }
}

export function r15Tail(body:T.Group,frame:T.Group){
 const tail=new T.Group();
 tail.name='R15 rear fender';
 const black=new T.MeshStandardMaterial({color:0x1d2025,roughness:.55});
 const trim=new T.MeshStandardMaterial({color:0x393d42,roughness:.4});
 const amber=new T.MeshStandardMaterial({color:0xff871c,emissive:0x411402});
 const clear=new T.MeshStandardMaterial({color:0xe2eef5,transparent:true,opacity:.42,roughness:.16,depthWrite:false});
 const red=new T.MeshStandardMaterial({color:0xb51117,emissive:0x480000});
 // The two rails start under the seat, leaving the tail light unobstructed.
 const carrier:T.BufferGeometry[]=[
  pad(.163,.037,.133,.012).rotateX(.34).translate(0,.784,-.702),
  pad(.153,.039,.097,.012).translate(0,.769,-.945),
  pad(.092,.022,.042,.005).translate(0,.798,-.979)
 ];
 const housings:T.BufferGeometry[]=[],lenses:T.BufferGeometry[]=[],bulbs:T.BufferGeometry[]=[];
 for(const side of [-1,1]){
  carrier.push(
   strut(v(side*.069,.79,-.675),v(side*.048,.766,-.954),.019,.013),
   strut(v(side*.069,.788,-.725),v(side*.053,.75,-.891),.014,.009),
   strut(v(side*.065,.772,-.942),v(side*.131,.777,-.95),.015,.011));
  housings.push(new T.SphereGeometry(1,12,8).scale(.043,.022,.025).translate(side*.156,.777,-.951));
  lenses.push(new T.SphereGeometry(1,12,8).scale(.041,.021,.017).translate(side*.156,.777,-.966));
  bulbs.push(new T.SphereGeometry(1,10,6).scale(.018,.014,.009).translate(side*.16,.777,-.972));
 }
 part(tail,'Fender rails',black,...carrier);
 part(tail,'Indicator pods',trim,...housings);
 part(tail,'Amber bulbs',amber,...bulbs);
 part(tail,'Clear indicators',clear,...lenses);
 part(tail,'Rear reflector',red,pad(.093,.023,.009,.004).translate(0,.768,-.995));
 part(tail,'Licence lamp',clear,pad(.065,.008,.019,.003).translate(0,.786,-.987));
 // Keep the plate backing flush with the frame even if its rake changes.
 const backing=new T.Group();
 backing.position.copy(frame.position);
 backing.quaternion.copy(frame.quaternion);
 part(backing,'Plate carrier',black,
  pad(.146,.146,.018,.006).translate(0,.028,-.016),
  pad(.128,.047,.044,.007).translate(0,.096,-.026));
 tail.add(backing);
 body.add(tail);
}
