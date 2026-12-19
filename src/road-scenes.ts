import * as T from 'three';

type Piece=(shape:string,color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>T.Mesh;
const white=0xf3f3e6,black=0x202328,orange=0xf97814,red=0xd52625;
function cone(piece:Piece,x:number,z:number){
 piece('box',black,x,.04,z,.42,.08,.42);
 piece('cone',orange,x,.41,z,.36,.75,.36);
 piece('log',white,x,.44,z,.19,.11,.19);
}

export function works(piece:Piece,width:number){
 const edge=width/2;
 for(const sign of [-1,1]){
  // Leave a four metre corridor between the rows, mirrored at both approaches.
  for(let i=0;i<=5;i++){
   const z=sign*(3+i*3),x=edge+3-Math.max(0,i-1)*1.25;
   cone(piece,x-2,z);cone(piece,x+2,z);
  }
  const z=sign*3;
  piece('box',black,0,1,z,2,.94,.14);
  piece('box',black,0,.35,z,.12,.7,.12);
  for(const s of [-1,1])for(const x of [-.45,.32])
   piece('box',0xffce23,x,1+s*.16,z,.59,.13,.17).rotation.z=-s*.62;
 }
 // Road roller, steel drums and open cab.
 for(const x of [-1,1])piece('log',0x494749,x,.49,0,1,1.55,1).rotation.x=Math.PI/2;
 piece('box',0xf5ac23,0,1,0,2.9,.53,1.38);
 piece('box',black,-.75,1.42,0,.6,.38,.76);
 for(const z of [-.56,.56])piece('box',black,-1,1.87,z,.1,1.45,.1);
 piece('box',0xffbd28,-.44,2.59,0,1.58,.14,1.45);
}

export function accident(piece:Piece,width:number){
 const x=width/4+.2;
 for(let i=-3;i<=3;i++)cone(piece,.14,i*2);
 // Ambulance
 piece('box',white,x,1.43,-2,2.1,2.18,3.7);
 piece('box',white,x,.81,.5,2,1,1.65);
 piece('box',0x23404e,x,1.68,.26,1.91,.83,.92);
 piece('box',white,x,2.12,.26,2.03,.12,1.02);
 piece('box',black,x,.72,1.35,1,.34,.1);
 for(const s of [-1,1]){
  piece('box',white,x+s*.77,.92,1.35,.39,.24,.11);
  piece('box',red,x+s*1.05,1,-2,.04,.26,3.7);
  for(const [h,w] of [[.86,.26],[.26,.86]]){
   piece('box',red,x+s*1.06,1.82,-2,.05,h,w);
   piece('box',red,x,1.82,-3.86,w,h,.05);
  }
  for(const z of [-2.97,.49])piece('log',black,x+s,.41,z,.82,.26,.82).rotation.z=Math.PI/2;
  const light=piece('box',s>0?0xff1926:0x287bff,x+s*.58,2.62,-.46,.64,.21,.36);
  light.name='beacon';
  (light.material as T.MeshStandardMaterial).emissive.copy((light.material as T.MeshStandardMaterial).color);
 }
 // Overturned compact car
 piece('box',0x316892,x,1,4,1.12,1.94,3.2);
 piece('box',0x23373e,x+.79,1,4,.54,1.7,1.96);
 for(const y of [.34,1.66])for(const z of [3,5])piece('log',black,x-.49,y,z,.64,.26,.64);
}

export function fallenTree(piece:Piece,width:number){
 piece('log',0x64432c,0,.32,0,.64,width+1,.64).rotation.z=Math.PI/2;
 piece('log',0xdca975,-width/2-.51,.32,0,.51,.04,.51).rotation.z=Math.PI/2;
 for(const s of [-1,1]){
  piece('log',0x624126,width/2-.5,.51,s*.61,.24,2.5,.24).rotation.set(s*.9,0,-.87);
  piece('rock',s===1?0x43662a:0x305224,width/2+.5,.81,s*1.19,2.9,2.18,2.6);
 }
 piece('rock',0x547535,width/2+1.75,.94,0,3.3,2.52,3.1);
}

export function capybaras(piece:Piece,parent:T.Group){
 for(let i=0;i<3;i++){
  const body=new T.Group();parent.add(body);
  body.scale.setScalar(i===0?1:.73);
  const part=(...args:Parameters<Piece>)=>{const m=piece(...args);body.add(m);return m};
  part('rock',0x956138,0,.51,0,1.18,.72,.58);
  part('rock',0xa26c40,.49,.77,0,.6,.5,.47);
  part('rock',0x573a29,.74,.74,0,.24,.23,.39);
  for(const side of [-1,1]){
   part('rock',black,.58,.86,.199*side,.07,.07,.07);
   part('rock',0x694127,.38,.99,.15*side,.11,.15,.11);
   for(const end of [-1,1])part('box',0x62412d,end*.31,.21,side*.145,.13,.41,.12).userData.step=side*end;
  }
 }
}
