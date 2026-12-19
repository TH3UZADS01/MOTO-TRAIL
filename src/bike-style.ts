import * as T from 'three';

export type BikeStyle={finish?:'fosco'|'brilho'|'metalico';rimColor?:string;boxColor?:string;mirrors?:'r1200gs'};
export function bindBikeStyle(wheels:T.Group[],radii:number[],paint:T.MeshStandardMaterial[],box:T.MeshStandardMaterial){
 const factory=paint.map(m=>({roughness:m.roughness,metalness:m.metalness}));
 const originalBox=box.color.clone();
 const tape=new T.MeshStandardMaterial({roughness:.42,metalness:.12});
 const rings:T.Mesh[]=[];
 for(const [i,wheel] of wheels.entries()){
  const radius=radii[i];
  const geometry=new T.TorusGeometry(radius*.79,.008,6,56);
  for(const sign of [-1,1]){
   const ring=new T.Mesh(geometry,tape);
   ring.rotation.y=Math.PI/2;
   ring.position.x=sign*radius*(i===0?.177:.146);
   ring.visible=false;
   ring.name='Friso de roda';
   wheel.add(ring);rings.push(ring);
  }
 }
 function apply(style:BikeStyle={}){
  const {rimColor,finish,boxColor}=style;
  if(rimColor)tape.color.set(rimColor);
  for(const ring of rings)ring.visible=!!rimColor;
  if(boxColor)box.color.set(boxColor);else box.color.copy(originalBox);
  paint.forEach((m,i)=>{
   const values=finish==='metalico'?{roughness:.26,metalness:.68}:
    finish==='fosco'?{roughness:.94,metalness:.02}:
    finish==='brilho'?{roughness:.14,metalness:.16}:factory[i];
   m.roughness=values.roughness;m.metalness=values.metalness;
  });
 }
 return apply;
}
