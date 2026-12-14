import * as T from 'three';
import type {Obstacle} from './obstacle';
import {blocked,wallImpact} from './obstacle';

type Point={x:number;z:number};
export const homeLots=[5,5,3,5,5];
export type Home=ReturnType<typeof buildHome>;

// All street-facing lots point west. Local +Z leads out to the street.
export function buildHome(x:number,y:number,z:number,village:string,index:number,hits:Obstacle[]){
 const angle=-Math.PI/2,group=new T.Group();
 group.position.set(x,y,z);group.rotation.y=angle;
 group.name='Casa · '+village;
 const point=(u:number,v:number)=>({x:x-v,z:z+u});
 const entry={...point(-1.3,6.6),get name(){return group.name+(owned?'':' · À venda')}};
 const bay={...point(3.25,.4),heading:angle};
 const garage={...point(3.25,6.6),get name(){return 'Garagem · '+village+(owned?'':' · Fechada')}};
 const inside=(p:Point)=>Math.abs(p.z-z)<6&&Math.abs(p.x-x)<4.5;
 const inGarage=(p:Point)=>inside(p)&&p.z>z+.55;
 const bedside=point(-2.9,-2.5);
 const byBed=(p:Point)=>inside(p)&&p.z<z-2.35&&p.x>x+1.1;
 const atEntrance=(p:Point)=>p.x<x-4.4&&p.x>x-9.5&&p.z>z-3&&p.z<z+6;
 const barrier:Obstacle={...point(1.7,4.5),halfX:.12,halfZ:4,r:4.1};
 let owned=index===0;
 const walls:Obstacle[]=[];
 function block(u:number,v:number,w:number,d:number,solid=false){
  const o={...point(u,v),halfX:d/2,halfZ:w/2,r:Math.hypot(d,w)/2};
  hits.push(o);
  if(solid)walls.push(o);
 }
 // Bake the static walls and furnishings together; only the doors move.
 const positions:number[]=[],colors:number[]=[],normals:number[]=[];
 const cube=new T.BoxGeometry().toNonIndexed(),p=cube.attributes.position,n=cube.attributes.normal;
 function box(u:number,h:number,v:number,w:number,t:number,d:number,hex:number){
  const color=new T.Color(hex);
  for(let i=0;i<p.count;i++){
   positions.push(u+p.getX(i)*w,h+p.getY(i)*t,v+p.getZ(i)*d);
   normals.push(n.getX(i),n.getY(i),n.getZ(i));
   colors.push(color.r,color.g,color.b);
  }
 }
 const stucco=0xf2e5ca,wood=0x975d39,dark=0x29373a,glass=0x67a9ab,cream=0xfff1cf;
 const accent=[0x246d64,0x984831,0x406181,0x237e95,0x627345,0x493858][index];
 function wall(u:number,v:number,w:number,d:number,color=stucco){
  box(u,1.58,v,w,3.2,d,color);block(u,v,w,d,true);
  box(u,.095,v,w+.035,.19,d+.035,0x564c41);
 }
 function furniture(u:number,v:number,w:number,d:number,h:number,color:number){
  box(u,h/2,v,w,h,d,color);block(u,v,w,d);
 }
 box(0,-.1,0,12.15,.2,9.15,0xb19a78);
 box(3.25,.008,0,5.38,.016,9,0x6e787a);
 box(3.25,-.012,8,4.95,.046,7,0x9d9f97);
 box(-1.3,-.01,5.45,2.5,.036,2,0xcebfa4);
 for(let i=0;i<18;i++)box(-2.75,.004,i*.5-4.25,6.35,.008,.488,i%2?0xb98960:0xc5966b);
 wall(0,-4.5,12.2,.2);
 wall(-6,0,.2,9);wall(6,0,.2,9,accent);
 wall(.45,-2.6,.2,3.8);wall(.45,2.85,.2,3.3);
 box(.45,2.85,.25,.2,.65,1.9,stucco);
 wall(-4.1,4.5,3.8,.2);wall(.24,4.5,1.28,.2,accent);wall(5.81,4.5,.38,.2,accent);
 box(-1.3,2.86,4.5,1.8,.64,.2,accent);
 box(3.25,2.99,4.5,4.76,.39,.2,accent);
 box(0,3.23,0,12.9,.18,10.3,cream);
 box(0,3.44,0,13,.3,10.4,accent);
 box(-2.8,3.7,-.5,6.9,.3,8.6,0xb76545);
 box(-1.3,2.78,5.04,2.4,.16,1.25,wood);
 for(const face of [-1,1]){
  const front=4.5+face*.125;
  box(-4.1,1.64,front,2.54,1.57,.06,dark);
  for(const dx of [-.61,.61])box(-4.1+dx,1.64,front+face*.04,1.16,1.43,.04,glass);
  box(-4.1,.8,front,2.8,.13,.32,wood);
 }
 for(const u of [-2.23,-.37]){
  box(u,1.28,4.63,.115,2.56,.12,wood);
  box(u,2.21,4.72,.16,.31,.12,cream);
 }
 // Timber battens and a planted window box frame the street entrance.
 for(let i=0;i<9;i++)box(-5.95+i*.075,1.6,4.63,.045,3.1,.09,wood);
 box(-4.06,.54,4.83,2.68,.42,.48,0xb75c3d);
 box(-4.06,.72,4.83,2.74,.085,.54,0xd9885b);
 block(-4.06,4.83,2.74,.5);
 for(let i=0;i<12;i++){
  const h=.21+.11*Math.sin(i*1.5);
  box(-5.22+i*.21,.75+h/2,4.86,.215,h,.36,[0x40683b,0x6d903e,0x497648][i%3]);
 }
 // Illuminated house number on the column next to the shutter.
 const plaque=document.createElement('canvas');plaque.width=256;plaque.height=160;
 const ctx=plaque.getContext('2d')!;
 function drawSign(){
 ctx.fillStyle=owned?'#183636':'#9c361b';ctx.fillRect(0,0,256,160);
 ctx.fillStyle='#ffdda1';ctx.textAlign='center';ctx.font='bold 85px sans-serif';
 ctx.fillText(String(101+index*12),128,90);
 ctx.font='bold 30px sans-serif';ctx.fillText(owned?'GARAGEM':'À VENDA',128,134);
 }
 drawSign();
 const tex=new T.CanvasTexture(plaque);tex.colorSpace=T.SRGBColorSpace;
 const plate=new T.Mesh(new T.PlaneGeometry(.86,.54),new T.MeshBasicMaterial({map:tex}));
 plate.position.set(.31,1.74,4.613);group.add(plate);
 // Living room, bedroom and kitchen.
 wall(-4.19,-.75,3.46,.14,accent);
 furniture(-5.23,1.74,1.05,2.75,.43,accent);
 box(-5.7,.78,1.74,.2,.83,2.75,accent);
 for(const v of [.86,1.74,2.62])box(-5.17,.51,v,.88,.21,.84,0xe1caa3);
 box(-3.43,.02,1.71,2.22,.025,3.2,0x863f32);
 for(const v of [.29,3.13])box(-3.43,.035,v,2.2,.008,.065,0xe9bc70);
 furniture(-3.47,1.82,.82,1.38,.38,wood);
 box(-3.47,.4,1.82,.92,.075,1.46,0x553731);
 box(-3.47,.49,1.8,.33,.095,.43,cream);
 box(.29,1.56,2.74,.12,1.1,1.95,dark);
 box(.22,1.56,2.74,.035,.96,1.8,0x203344);
 furniture(-4.42,-2.75,2.15,2.65,.38,wood);
 box(-4.42,.5,-2.75,2.13,.29,2.6,cream);
 box(-4.42,.67,-2.38,2.15,.12,1.9,accent);
 for(const u of [-4.96,-3.9])box(u,.73,-3.71,.88,.2,.5,cream);
 furniture(-.93,-3.94,2.44,.78,.94,wood);
 box(-.93,.98,-3.94,2.52,.1,.83,cream);
 for(const u of [-1.7,-.95,-.2]){
  box(u,2.1,-4.15,.71,.84,.45,accent);
  box(u,.75,-3.53,.23,.04,.05,dark);
 }
 // A framed sunset on the divider, back cushions and a tiled backsplash.
 box(-4.1,1.86,-.65,1.98,1.21,.08,wood);
 box(-4.1,1.86,-.60,1.86,1.09,.04,0xf2b875);
 box(-3.7,2.07,-.565,.31,.31,.035,0xffebad);
 for(let j=0;j<20;j++){
  const h=.22+.23*Math.abs(Math.sin(j*.33+.78));
  box(-4.97+j*.092,1.33+h/2,-.56,.093,h,.035,0x427472);
  box(-4.97+j*.092,1.42,-.53,.093,.19,.035,0x21494b);
 }
 for(const v of [.87,1.74,2.61])box(-5.51,.86,v,.26,.61,.82,accent);
 for(let i=0;i<8;i++)box(-2+i*.298,1.36,-4.37,.29,.61,.08,i%2?0xc9ccc0:0xd6dbd4);
 box(-1.52,1.04,-3.9,.65,.045,.55,dark);
 box(-1.52,1.055,-3.9,.56,.04,.48,0x879398);
 box(-1.52,1.22,-4.2,.048,.39,.045,0x929b99);
 box(-1.52,1.4,-4.075,.05,.05,.3,0x929b99);
 // Parking guides and tool wall.
 for(const u of [2.05,4.45])box(u,.023,.4,.072,.012,4.6,0xffce57);
 box(3.25,.023,-1.9,2.47,.012,.07,0xffce57);
 furniture(3.3,-3.96,3.6,.82,.94,0x37494d);
 box(3.3,1,-3.96,3.73,.14,.87,wood);
 box(3.3,1.81,-4.33,3.46,1.31,.1,0x253233);
 for(let i=0;i<9;i++){
  const a=1.9+i*.35;
  box(a,1.85,-4.23,.06,.52,.07,0xb1c0bc);
  box(a,1.6,-4.23,.085,.26,.085,i%2?0xe36e34:0xf2b947);
  box(a,2.12,-4.23,.14,.12,.08,0xcbd6d2);
 }
 furniture(5.51,-1.62,.7,1.52,1.04,0x9e3526);
 for(let i=0;i<4;i++)box(5.14,.22+i*.21,-1.62,.055,.062,1.35,dark);
 for(const h of [.42,.62])box(5.88,h,0,.06,.085,8.8,h<.5?0xf5b644:cream);
 for(let i=0;i<4;i++)box(2+i*.86,.48,-3.52,.82,.79,.07,0x536268);
 for(let i=0;i<4;i++)box(2+i*.86,.76,-3.47,.35,.06,.06,0xbfc2be);
 for(const u of [-3.5,3.25])box(u,3.08,0,.36,.1,2.5,0xfff5d6);
 const g=new T.BufferGeometry();
 for(const [attr,data] of [['position',positions],['normal',normals],['color',colors]] as const)
  g.setAttribute(attr,new T.Float32BufferAttribute(data,3));
 cube.dispose();
 const shell=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.87,emissive:0x211c16}));
 shell.castShadow=shell.receiveShadow=true;group.add(shell);
 const door=new T.Mesh(new T.BoxGeometry(1.8,2.52,.085),new T.MeshStandardMaterial({color:wood}));
 door.position.set(-1.3,1.26,4.5);group.add(door);
 const shutter=new T.Group();shutter.position.set(3.25,2.82,4.5);group.add(shutter);
 const slats=new T.InstancedMesh(new T.BoxGeometry(4.76,.226,.12),new T.MeshStandardMaterial({color:0x516265}),12);
 for(let i=0;i<12;i++)slats.setMatrixAt(i,new T.Matrix4().makeTranslation(0,-.116-i*.234,0));
 shutter.add(slats);
 const light=new T.PointLight(0xffecce,12,10,1.65);
 light.position.set(-.3,2.75,.2);group.add(light);
 let previous=-1,opening=0;
 function setOwned(next:boolean){
  if(owned===next)return false;
  owned=next;drawSign();tex.needsUpdate=true;
  if(!owned)opening=0;
  return true;
 }
 function update(px:number,pz:number,now:number){
  const d=Math.hypot(px-x,pz-z);
  group.visible=d<480;
  light.visible=d<16;
  const dt=previous<0?1:Math.max(0,(now-previous)/1000);
  previous=now;
  opening=T.MathUtils.clamp(opening+(owned&&d<14?1:-1)*dt*1.65,0,1);
  const eased=opening*opening*(3-2*opening);
  shutter.scale.y=1-.965*eased;
  door.position.x=-1.3-1.83*eased;
 }
 // Clip the chase camera against the room walls, including the divider.
 function cameraLimit(camera:T.PerspectiveCamera,target:T.Vector3){
  if(Math.abs(target.x-x)>11||Math.abs(target.z-z)>12)return;
  const pos=camera.position;
  const dx=pos.x-target.x,dz=pos.z-target.z;
  let t=1;
  for(const o of walls){
   if(blocked(o,target.x,target.z,.06))continue;
   if(!wallImpact(o,target.x,target.z,dx,dz,.12))continue;
   let lo=0,hi=t;
   for(let i=0;i<9;i++){
    const mid=(lo+hi)/2;
    if(wallImpact(o,target.x,target.z,dx*mid,dz*mid,.12))hi=mid;else lo=mid;
   }
   t=lo;
  }
  if(t===1&&(!inside(target)||pos.y<=y+2.74))return;
  if(t<1)pos.lerp(target,1-t);
  if(inside(target))pos.y=Math.min(y+2.74,pos.y);
  camera.lookAt(target);
 }
 return {index,bedside,byBed,atEntrance,barrier,setOwned,get owned(){return owned},x,y,z,angle,halfWidth:6.4,halfDepth:5.1,entry,garage,bay,inside,inGarage,group,update,cameraLimit};
}
