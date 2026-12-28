import * as T from 'three';
import type {Ignition} from './ignition';

export function ignitionModel(steering:T.Group,y:number,z:number,width:number){
 const root=new T.Group(),key=new T.Group();
 steering.add(root);
 const rubber=new T.MeshStandardMaterial({color:0x191d23});
 const metal=new T.MeshStandardMaterial({color:0x797f84,metalness:.55,roughness:.48});
 const lamp=new T.MeshStandardMaterial({color:0x124838});
 const red=new T.MeshStandardMaterial({color:0xe33921});
 function part(parent:T.Group,geometry:T.BufferGeometry,material:T.Material,x:number,h:number,d:number){
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,h,d);parent.add(mesh);return mesh;
 }
 const socket=new T.Group();
 root.add(socket,key);
 socket.position.set(0,y-.021,z*.57);
 part(socket,new T.CylinderGeometry(.014,.016,.024,16),rubber,0,-.012,0);
 part(socket,new T.CylinderGeometry(.011,.011,.002,20),metal,0,.001,0);
 part(socket,new T.BoxGeometry(.009,.001,.0025),rubber,0,.002,0);
 part(socket,new T.SphereGeometry(.0016,8,6),lamp,-.012,.001,0);
 part(key,new T.BoxGeometry(.007,.018,.002),metal,0,-.003,0);
 const gripHeight=.012;
 part(key,new T.BoxGeometry(.021,.014,.006),rubber,0,gripHeight,0);
 part(key,new T.TorusGeometry(.005,.0008,6,16),metal,.009,.017,0);
 const housing=new T.Group();
 root.add(housing);
 housing.position.set(-width+.075,y+.006,z+.024);
 part(housing,new T.BoxGeometry(.036,.045,.047),rubber,0,0,0);
 const button=part(housing,new T.BoxGeometry(.024,.016,.01),red,0,-.009,-.032);
 return {root,socket,gripHeight,update(state:Ignition){
  root.visible=true;
  key.visible=state.visible;
  key.position.copy(socket.position);
  key.position.y+=state.lift*state.reach+.078*Math.sin(Math.PI*state.reach)*Number(state.lift>0);
  key.position.x+=width*(1-state.reach)*Number(state.lift>0);
  key.position.z+=(z-socket.position.z)*(1-state.reach)*Number(state.lift>0);
  key.rotation.y=-state.turn*1.1;
  lamp.emissive.setHex(state.inserted?0x17965a:0);
  button.position.z=-.026+.006*state.press;
 }};
}
