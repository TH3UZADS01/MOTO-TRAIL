import {lots} from './parking.mjs';
import {buildingMaterial,type Finish} from './building-materials';
import {floors} from './floors';
import * as T from 'three';
import {homeDesigns,buildFacade} from './home-designs';
import type {Obstacle} from './obstacle';
import {blocked,wallImpact} from './obstacle';

type Point={x:number;z:number};
export const homeLots=[5,5,3,5,5];
export type Home=ReturnType<typeof buildHome>;

// All street-facing lots point west. Local +Z leads out to the street.
export function buildHome(x:number,y:number,z:number,village:string,index:number,hits:Obstacle[]){
 const design=homeDesigns[index],{sx,sz,stucco,accent,wood,glass,cream,dark}=design;
 const villa=index===6,front= villa?10.5:4.5,halfWidth=villa?10:6;
 const angle=-Math.PI/2,group=new T.Group();
 group.scale.set(sx,1,sz);
 group.position.set(x,y,z);group.rotation.y=angle;
 group.name='Casa · '+village;
 const point=(u:number,v:number)=>({x:x-v*sz,z:z+u*sx});
 const entry={...point(-1.3,front+2.1/sz),get name(){return group.name+(owned?'':visiting?' · Visita':' · À venda')}};
 const bays=lots[index],bay=bays[0];
 const garage={...point(3.25,front+2.1/sz),get name(){return 'Garagem · '+village+(owned||visiting?'':' · Fechada')}};
 const inside=(p:Point)=>Math.abs(p.z-z)<halfWidth*sx&&Math.abs(p.x-x)<4.5*sz;
 const inGarage=(p:Point)=>inside(p)&&p.z>z+.55*sx;
 const bedside=point(-2.9,-2.5);
 const byBed=(p:Point)=>inside(p)&&p.z<z-2.35*sx&&p.x>x+1.1*sz;
 const atEntrance=(p:Point)=>p.x<x-front*sz+.1&&p.x>x-front*sz-5&&p.z>z-3*sx&&p.z<z+halfWidth*sx;
 const barrier:Obstacle={...point(villa?3.7:1.7,front),halfX:.12,halfZ:villa?6:4*sx,r:villa?6.1:4*sx+.1};
 let owned=index===0,visiting=false;
 const walls:Obstacle[]=[];
 function block(u:number,v:number,w:number,d:number,solid=false){
  w*=sx;d*=sz;
  const o={...point(u,v),halfX:d/2,halfZ:w/2,r:Math.hypot(d,w)/2};
  hits.push(o);
  if(solid)walls.push(o);
 }
 // Bake the static walls and furnishings together; only the doors move.
 const batches=new Map<Finish|'plain',{positions:number[];colors:number[];normals:number[]}>();
 const cube=new T.BoxGeometry().toNonIndexed(),p=cube.attributes.position,n=cube.attributes.normal;
 function box(u:number,h:number,v:number,w:number,t:number,d:number,hex:number,roll=0){
  const finish=hex===wood||hex===design.floor||hex===design.plank?'timber':
   roll&&d>10?'terracotta':hex===stucco||hex===accent?'stucco':
   hex===0x6e787a||hex===0x9d9f97||hex===0xb19a78?'concrete':'plain';
  let batch=batches.get(finish);
  if(!batch){batch={positions:[],colors:[],normals:[]};batches.set(finish,batch)}
  const {positions,colors,normals}=batch;
  const color=new T.Color(hex),c=Math.cos(roll),s=Math.sin(roll);
  for(let i=0;i<p.count;i++){
   const dx=p.getX(i)*w,dy=p.getY(i)*t;
   positions.push(u+c*dx-s*dy,h+s*dx+c*dy,v+p.getZ(i)*d);
   normals.push(c*n.getX(i)-s*n.getY(i),s*n.getX(i)+c*n.getY(i),n.getZ(i));
   colors.push(color.r,color.g,color.b);
  }
 }
 function wall(u:number,v:number,w:number,d:number,color=stucco){
  box(u,1.58,v,w,3.2,d,color);block(u,v,w,d,true);
  box(u,.095,v,w+.035,.19,d+.035,0x564c41);
 }
 function furniture(u:number,v:number,w:number,d:number,h:number,color:number){
  box(u,h/2,v,w,h,d,color);block(u,v,w,d);
 }
 function support(u:number,top:number,v:number,w:number,d:number){
  const p=point(u,v);
  floors.slab(p.x,y+top,p.z,d*sz,w*sx);
 }
 function slab(u:number,h:number,v:number,w:number,t:number,d:number,color:number){
  box(u,h,v,w,t,d,color);support(u,h+t/2,v,w,d);
 }
 slab(0,-.1,0,12.15,.2,9.15,0xb19a78);
 slab(3.25,.008,0,5.38,.016,9,0x6e787a);
 slab(3.25,-.012,8,4.95,.046,7,0x9d9f97);
 slab(-1.3,-.01,5.45,2.5,.036,2,0xcebfa4);
 support(-2.75,.008,0,6.35,9);
 for(let i=0;i<18;i++)box(-2.75,.004,i*.5-4.25,6.35,.008,.488,i%2?design.floor:design.plank);
 wall(0,-4.5,2*halfWidth+.2,.2);
 wall(-halfWidth,0,.2,9);wall(halfWidth,0,.2,9,accent);
 if(villa){
  // Extend the living space and the garage four metres on each side.
  slab(0,-.13,0,20.2,.24,9.15,0xb19a78);
  slab(7.75,.008,0,4.5,.016,9,0x6e787a);
  slab(7.75,-.012,8.7,4.55,.046,8.4,0x9d9f97);
  slab(-1.3,-.018,9.8,2.5,.045,7.6,0xcebfa4);
  support(-8,.008,0,4,9);
  for(let i=0;i<18;i++)box(-8,.004,i*.5-4.25,4,.008,.488,design.plank);
  wall(-8.1,4.5,4,.2);
  box(-8,1.72,4.62,3,1.75,.07,dark);
  for(const u of [-8.72,-7.28])box(u,1.72,4.67,1.36,1.6,.055,glass);
  box(-8,2.78,4.96,3.6,.15,1.05,wood);
  furniture(-8,1.75,1.55,2.4,.74,wood);
  box(-8,.78,1.75,1.7,.12,2.56,cream);
  for(const u of [-9.15,-6.85])for(const v of [1.1,2.4]){
   furniture(u,v,.55,.55,.46,accent);
   box(u+(u<-8?-.24:.24),.74,v,.09,.55,.55,wood);
  }
  for(const u of [6.45,8.85])slab(u,.0165,.4,.07,.001,4.6,0xffce57);
  slab(7.65,.0165,-1.9,2.47,.001,.07,0xffce57);
  furniture(8.5,-4,2.6,.65,2.4,accent);
  for(const u of [7.7,8.5,9.3])box(u,1.25,-3.65,.74,2.15,.065,0x536268);
  for(const u of [-8,7.65])box(u,3.08,0,.36,.1,2.5,0xfff5d6);
  // A shaded terrace and a deep canopy over the garage.
  box(5.15,3.43,5.93,10.7,.26,2.34,accent);
  for(let i=0;i<18;i++)box(.28+i*.58,3.25,5.86,.16,.12,2.4,wood);
  for(const u of [-9.2,-.8])for(const v of [-3.7,3.8])box(u,4.69,v,.26,2.5,.26,wood);
  for(const u of [-9.2,-.8])box(u,5.96,0,.33,.27,8.76,wood);
  for(let i=0;i<16;i++)box(-5,6.14,-4.1+i*.55,9.8,.19,.31,cream);
  box(-5,4.04,4.25,9.7,.88,.09,glass);
  box(-5,4.51,4.25,9.7,.09,.14,wood);
  // Perimeter walls and the wide, gated forecourt.
  function fence(u:number,v:number,w:number,d:number){
   box(u,.98,v,w,2,d,cream);box(u,2,v,w+.08,.14,d+.08,accent);
   block(u,v,w,d,true);
  }
  for(const u of [-13,13])fence(u,1,.24,19);
  fence(0,-8.5,26.2,.24);fence(-7.6,front,10.8,.25);fence(11.3,front,3.4,.25);
  for(const u of [-2.38,9.78]){
   box(u,1.4,front,.46,2.8,.48,accent);
   box(u,2.87,front,.4,.15,.4,0xffde98);
  }
  for(let i=0;i<15;i++)box(-11.6+i*.55,1.35,front+.15,.17,1.12,.12,wood);
  box(-7.5,.33,6.9,6.5,.66,1.3,wood);block(-7.5,6.9,6.5,1.3);
  for(let i=0;i<10;i++)box(-10.34+i*.63,.84,6.9,.6,.64+.24*Math.sin(i*2),1,0x488061);
 }
 wall(.45,-2.6,.2,3.8);wall(.45,2.85,.2,3.3);
 box(.45,2.85,.25,.2,.65,1.9,stucco);
 wall(-4.1,4.5,3.8,.2);wall(.24,4.5,1.28,.2,accent);wall(halfWidth-.19,4.5,.38,.2,accent);
 box(-1.3,2.86,4.5,1.8,.64,.2,accent);
 box(villa?5.25:3.25,2.99,4.5,villa?8.76:4.76,.39,.2,accent);
 box(0,3.23,0,2*halfWidth+.9,.18,10.3,cream);
 buildFacade(index,box,block);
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
 if(index>=2)for(let i=0;i<9;i++)box(-5.95+i*.075,1.6,4.63,.045,3.1,.09,wood);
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
 ctx.fillStyle=owned||visiting?'#183636':'#9c361b';ctx.fillRect(0,0,256,160);
 ctx.fillStyle='#ffdda1';ctx.textAlign='center';ctx.font='bold 85px sans-serif';
 ctx.fillText(String(101+index*12),128,90);
 ctx.font='bold 30px sans-serif';ctx.fillText(owned?'GARAGEM':visiting?'VISITA':'À VENDA',128,134);
 }
 drawSign();
 const tex=new T.CanvasTexture(plaque);tex.colorSpace=T.SRGBColorSpace;
 const plate=new T.Mesh(new T.PlaneGeometry(.86,.54),new T.MeshBasicMaterial({map:tex}));
 const porchPost=index===4?6.55:index===1?6:index===2?5.94:0;
 if(porchPost)plate.position.set(index===4?-.12:index===1?-.17:-.18,1.74,porchPost+.13);
 else plate.position.set(villa?-2.87:.31,1.74,villa?10.81:4.613);
 group.add(plate);
 // Living room, bedroom and kitchen.
 wall(-4.19,-.75,3.46,.14,accent);
 furniture(-5.23,1.74,1.05,2.75,.43,accent);
 box(-5.7,.78,1.74,.2,.83,2.75,accent);
 for(const v of [.86,1.74,2.62])box(-5.17,.51,v,.88,.21,.84,0xe1caa3);
 slab(-3.43,.02,1.71,2.22,.025,3.2,design.rug);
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
 // Interior finishes vary without changing the clear path to the bed.
 if(index===0){
  box(-4.42,.99,-4.32,2.4,.98,.12,wood);
 }else if(index===1){
  for(let i=0;i<5;i++)box(-4.46+i*.36,1.06,-4.29,.31,1.04,.17,i%2?wood:accent);
 }else if(index===2){
  for(let i=0;i<8;i++)box(-5.87+i*.4,1.64,-4.36,.38,3.05,.09,wood);
  for(const z of [-3.55,-1.45,1.1,3.44])box(-2.75,3.04,z,6.38,.2,.14,wood);
 }else if(index===4){
  for(let i=0;i<8;i++)box(-2+i*.298,1.36,-4.31,.18,.18,.045,accent,Math.PI/4);
  box(-4.42,1.05,-4.27,2.34,.88,.13,accent);
 }else{
  // Upholstered headboards and a pair of brass pendants in the premium homes.
  for(let i=0;i<6;i++)box(-5.42+i*.4,1.04,-4.27,.38,1.28,.18,accent);
  for(const u of [-5.72,-3.14]){
   box(u,2.58,-3.94,.025,1.16,.025,dark);
   box(u,1.98,-3.94,.27,.23,.27,0xbc8c47);
   box(u,1.85,-3.94,.22,.06,.22,cream);
  }
  for(let i=0;i<5;i++)box(-5.22+i*.45,.741,-2.38,.04,.015,1.86,cream);
 }
 if(villa){
  // Built-in sideboard and shelving along the back of the dining wing.
  furniture(-8,-3.98,3.65,.68,.89,wood);
  box(-8,.94,-3.98,3.78,.12,.8,cream);
  for(let i=0;i<4;i++)box(-9.36+i*.91,.48,-3.62,.87,.76,.06,accent);
  for(const h of [1.62,2.29]){
   box(-8,h,-4.11,3.62,.08,.48,wood);
   for(let i=0;i<9;i++)box(-9.4+i*.31,h+.22,-4.05,.18,.36,.18,[cream,accent,0xb96545][i%3]);
  }
 }
 // Parking guides and tool wall.
 for(const u of [2.05,4.45])slab(u,.0165,.4,.072,.001,4.6,0xffce57);
 slab(3.25,.0165,-1.9,2.47,.001,.07,0xffce57);
 furniture(3.3,-3.96,3.6,.82,.94,0x37494d);
 box(3.3,1,-3.96,3.73,.14,.87,wood);
 box(3.3,1.81,-4.33,3.46,1.31,.1,0x253233);
 for(let i=0;i<(index===0?3:index===1?5:9);i++){
  const a=1.9+i*.35;
  box(a,1.85,-4.23,.06,.52,.07,0xb1c0bc);
  box(a,1.6,-4.23,.085,.26,.085,i%2?0xe36e34:0xf2b947);
  box(a,2.12,-4.23,.14,.12,.08,0xcbd6d2);
 }
 if(index>=2){
 furniture(5.51,-1.62,.7,1.52,1.04,0x9e3526);
 for(let i=0;i<4;i++)box(5.14,.22+i*.21,-1.62,.055,.062,1.35,dark);
 }
 for(const h of [.42,.62])box(5.88,h,0,.06,.085,8.8,h<.5?0xf5b644:cream);
 for(let i=0;i<4;i++)box(2+i*.86,.48,-3.52,.82,.79,.07,0x536268);
 for(let i=0;i<4;i++)box(2+i*.86,.76,-3.47,.35,.06,.06,0xbfc2be);
 for(const u of [-3.5,3.25])box(u,3.08,0,.36,.1,2.5,0xfff5d6);
 for(const [finish,{positions,normals,colors}] of batches){
  const g=new T.BufferGeometry();
  for(const [attr,data] of [['position',positions],['normal',normals],['color',colors]] as const)
   g.setAttribute(attr,new T.Float32BufferAttribute(data,3));
  const material=finish==='plain'?new T.MeshStandardMaterial({vertexColors:true,roughness:.87,emissive:0x211c16}):
   buildingMaterial(finish,0xffffff,true);
  const shell=new T.Mesh(g,material);
  shell.castShadow=shell.receiveShadow=true;group.add(shell);
 }
 cube.dispose();
 const door=new T.Mesh(new T.BoxGeometry(1.8,2.52,.085),buildingMaterial('timber',wood));
 door.position.set(-1.3,1.26,4.5);group.add(door);
 const shutter=new T.Group();shutter.position.set(3.25,2.82,4.5);group.add(shutter);
 const slats=new T.InstancedMesh(new T.BoxGeometry(4.76,.226,.12),buildingMaterial('enamel',design.shutter),12);
 for(let i=0;i<12;i++)slats.setMatrixAt(i,new T.Matrix4().makeTranslation(0,-.116-i*.234,0));
 shutter.add(slats);
 const gate=new T.Group();
 if(villa){
  shutter.position.x=5.25;shutter.scale.x=8.76/4.76;
  gate.position.set(3.7,0,front);
  const grill=new T.InstancedMesh(new T.BoxGeometry(11.8,.17,.13),buildingMaterial('enamel',dark),11);
  for(let i=0;i<11;i++)grill.setMatrixAt(i,new T.Matrix4().makeTranslation(0,.12+i*.19,0));
  gate.add(grill);group.add(gate);
 }
 const lampPosition=group.localToWorld(new T.Vector3(-.3,2.75,.2));
 let previous=-1,opening=0;
 function setOwned(next:boolean,guest=false){
  if(owned===next&&visiting===guest)return false;
  owned=next;visiting=guest;drawSign();tex.needsUpdate=true;
  if(!owned&&!visiting)opening=0;
  return true;
 }
 function update(px:number,pz:number,now:number){
  const d=Math.hypot(px-x,pz-z);
  group.visible=d<480;
  const dt=previous<0?1:Math.max(0,(now-previous)/1000);
  previous=now;
  const before=opening;
  opening=T.MathUtils.clamp(opening+((owned||visiting)&&d<(villa?24:14)?1:-1)*dt*1.65,0,1);
  if(before===opening&&dt!==1)return;
  const eased=opening*opening*(3-2*opening);
  shutter.scale.y=1-.965*eased;
  if(villa)gate.position.y=-2.25*eased;
  door.position.x=-1.3-1.83*eased;
 }
 // Clip the chase camera against the room walls, including the divider.
 function cameraLimit(camera:T.PerspectiveCamera,target:T.Vector3){
  if(Math.abs(target.x-x)>front+7||Math.abs(target.z-z)>halfWidth+7)return;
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
 return {index,lampPosition,bedside,byBed,atEntrance,barrier,setOwned,get owned(){return owned},get visiting(){return visiting},get doorsOpen(){return opening>=.95},x,y,z,angle,halfWidth:(halfWidth+.4)*sx,halfDepth:5.1*sz,entry,garage,bay,bays,inside,inGarage,group,update,cameraLimit};
}

// Keep one light in the scene even when all houses are culled. Changing the
// number of visible lights recompiles the lit materials during the first visit.
export function homeLighting(scene:T.Scene,homes:Home[]){
 const light=new T.PointLight(0xffecce,0,10,1.65);
 light.name='Luz residencial';
 scene.add(light);
 let lastX=Infinity,lastZ=Infinity;
 return (x:number,z:number,time:number)=>{
  for(const home of homes)home.update(x,z,time);
  if(x===lastX&&z===lastZ)return;
  lastX=x;lastZ=z;
  let nearest:Home|undefined,range=26;
  for(const home of homes){
   const distance=Math.hypot(x-home.x,z-home.z);
   if(distance<range){nearest=home;range=distance}
  }
  if(nearest)light.position.copy(nearest.lampPosition);
  light.intensity=12*(1-T.MathUtils.smoothstep(range,16,26));
 };
}
