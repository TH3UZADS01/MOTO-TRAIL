import * as T from 'three';
import type {Ignition} from './ignition';

export function ignitionModel(steering:T.Group,y:number,z:number,width:number){
 const root=new T.Group(),key=new T.Group();
 steering.add(root);
 const rubber=new T.MeshStandardMaterial({color:0x191d23});
 const metal=new T.MeshStandardMaterial({color:0xc9ced4,metalness:.46,roughness:.32});
 const lamp=new T.MeshStandardMaterial({color:0x124838});
 const red=new T.MeshStandardMaterial({color:0xe33921});
 function part(parent:T.Group,geometry:T.BufferGeometry,material:T.Material,x:number,h:number,d:number){
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,h,d);parent.add(mesh);return mesh;
 }
 const socket=new T.Group();
 root.add(socket,key);
 socket.position.set(0,y+.025,z*.57);
 part(socket,new T.CylinderGeometry(.026,.032,.058,16),rubber,0,-.029,0);
 part(socket,new T.CylinderGeometry(.025,.025,.004,20),metal,0,.002,0);
 part(socket,new T.BoxGeometry(.019,.003,.005),rubber,0,.004,0);
 part(socket,new T.SphereGeometry(.0045,8,6),lamp,-.023,.004,0);
 part(key,new T.BoxGeometry(.012,.035,.003),metal,0,-.006,0);
 part(key,new T.BoxGeometry(.037,.024,.012),rubber,0,.022,0);
 part(key,new T.TorusGeometry(.011,.0018,6,16),metal,.017,.032,0);
 part(key,new T.BoxGeometry(.009,.019,.013),red,0,.022,0);
 const housing=new T.Group();
 root.add(housing);
 housing.position.set(-width+.075,y+.006,z+.024);
 part(housing,new T.BoxGeometry(.036,.045,.047),rubber,0,0,0);
 const button=part(housing,new T.BoxGeometry(.024,.016,.01),red,0,-.009,-.032);
 return {root,socket,update(state:Ignition){
  root.visible=true;
  key.visible=state.visible;
  key.position.copy(socket.position);
  key.position.y+=state.lift*state.reach+.078*Math.sin(Math.PI*state.reach)*Number(state.lift>0);
  key.position.x+=width*(1-state.reach)*Number(state.lift>0);
  key.position.z+=(z-socket.position.z)*(1-state.reach)*Number(state.lift>0);
  key.rotation.y=-state.turn*1.1;
  lamp.emissive.setHex(state.inserted?0x33ff91:0);
  button.position.z=-.026+.006*state.press;
 }};
}
