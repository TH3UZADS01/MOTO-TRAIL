import * as T from 'three';
import {chair,doneness,type Camp,type Spot} from './camp.mjs';

// Four room slots share geometry and materials. Build the furniture once, before the first ride.
export function campView(scene:T.Scene,camera:T.Camera){
 const frame=new T.Object3D(),color=new T.Color(),lit=new T.MeshLambertMaterial();
 const cube=new T.BoxGeometry(),round=new T.SphereGeometry(.5,10,6);
 const furniture=new T.InstancedMesh(cube,lit,180);
 const steel=0xb1b9b6,iron=0x252931,cream=0xffedcf;
 let count=0;
 function stamp(mesh:T.InstancedMesh,i:number,tint:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,rx=0,rz=0){
  frame.position.set(x,y,z);frame.rotation.set(rx,yaw,rz,'YXZ');frame.scale.set(w,h,d);frame.updateMatrix();
  mesh.setMatrixAt(i,frame.matrix);mesh.setColorAt(i,color.setHex(tint));
 }
 function box(tint:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,rx=0,rz=0){
  stamp(furniture,count++,tint,x,y,z,w,h,d,yaw,rx,rz);
 }
 // A-frame flysheet, contrasting seams, dark recessed entrance and ground mat.
 box(0x233239,0,.04,2.36,2.36,.1,1.78);
 for(const s of [-1,1]){
  box(0xcf562b,.58*s,.78,2.36,1.96,.05,1.82,0,0,-s*.927);
  for(const z of [1.44,3.27])box(0xfbb03a,.58*s,.78,z,1.99,.067,.05,0,0,-s*.927);
  box(0xffae41,1.14*s,.085,2.36,.11,.13,1.82);
  box(0xffb340,s*.75,.57,1.416,1.21,.115,.055,0,0,-s*.927);
  box(0x183939,s*.586,.78,2.86,1.96,.071,.076,0,0,-s*.927);
 }
 for(let i=0;i<18;i++)box(0x1c292f,0,.117+i*.08,3.18,2.17-i*.126,.088,.05);
 box(cream,0,1.56,2.36,.065,.06,1.96);
 box(0x316065,0,.145,2.13,1.46,.09,1.16);
 box(cream,-.32,.245,2.56,.55,.14,.26);
 for(let i=0;i<4;i++){
  const p=chair({x:0,y:0,z:0} as Camp,i),a=p.heading;
  const part=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0)=>
   box(c,p.x+x*Math.cos(a)+z*Math.sin(a),y,p.z-x*Math.sin(a)+z*Math.cos(a),w,h,d,a,rx);
  for(let j=-3;j<=3;j++){
   const hue=j%2?cream:[0x148c91,0x227cab,0xd74a36,0x198873][i];
   part(hue,j*.078,.39,0,.079,.035,.47);
   part(hue,j*.078,.675,-.29,.079,.6,.032,-.21);
  }
  for(const side of [-1,1]){
   for(const dir of [-1,1])part(steel,side*.29,.21,0,.034,.68,.034,dir*.91);
   part(steel,side*.29,.67,-.29,.032,.64,.032,-.21);
   part(cream,side*.29,.57,.035,.066,.035,.46);
   part(steel,side*.29,.49,.185,.026,.2,.026);
  }
 }
 // Cooler, aluminium tray and handle.
 box(0x007f90,2.12,.24,0,.68,.48,.48);
 box(cream,2.12,.51,0,.73,.09,.52);
 box(steel,2.12,.573,0,.6,.035,.4);
 box(cream,2.12,.31,-.25,.42,.054,.04);
 for(const s of [-1,1])box(steel,2.12+s*.19,.385,-.25,.038,.15,.036);
 // Portable charcoal grill.
 for(const s of [-1,1])for(const t of [-1,1])box(steel,s*.34,.32,t*.2,.036,.68,.036,0,t*.16);
 box(iron,0,.66,0,.97,.2,.61);
 for(let i=-9;i<=9;i++)box(steel,i*.049,.797,0,.013,.019,.61);
 for(const s of [-1,1]){
  box(iron,0,.76,s*.31,.99,.12,.03);
  box(0x914229,s*.54,.75,0,.12,.055,.24);
 }
 for(let i=0;i<11;i++){
  const a=i*2*Math.PI/11;
  box(i%2?0x716457:0x938476,.44*Math.sin(a),.078,-1.24+.44*Math.cos(a),.23,.19,.15,a,.12);
 }
 for(const a of [-.84,.96,1.62])box(0x6f3118,0,.16,-1.24,.14,.13,.72,a,.2);
 furniture.count=count;furniture.computeBoundingSphere();
 const hot=new T.MeshBasicMaterial({toneMapped:false});
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const ctx=canvas.getContext('2d')!,gradient=ctx.createRadialGradient(32,32,0,32,32,32);
 gradient.addColorStop(0,'#ffffffa0');gradient.addColorStop(.56,'#ffffff50');gradient.addColorStop(1,'#ffffff00');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
 const puff=new T.PlaneGeometry(),smokeMat=new T.MeshBasicMaterial({
  map:new T.CanvasTexture(canvas),transparent:true,opacity:.39,depthWrite:false,color:0xd7d6cf
 });
 const flame=new T.OctahedronGeometry(.5);
 function build(){
  const root=new T.Group(),food=new T.InstancedMesh(round,lit,4),
   fire=new T.InstancedMesh(flame,hot,18),smoke=new T.InstancedMesh(puff,smokeMat,10);
  for(const mesh of [food,fire])mesh.setColorAt(0,color);
  root.name='Acampamento';root.visible=false;
  const coal=new T.Mesh(cube,new T.MeshBasicMaterial({color:0xff5016}));coal.position.y=.768;coal.scale.set(.93,.02,.58);
  root.add(furniture.clone(),food,coal,fire,smoke);scene.add(root);
  for(const mesh of [food,fire,smoke]){mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)}
  return {root,food,fire,smoke};
 }
 const pool=Array.from({length:4},build);
 let active=0;
 return (camps:Camp[],pos:Spot,now:number)=>{
  let n=0,closest=32,sizzle=0,light:Camp|undefined;
  for(const c of camps){
   const distance=Math.hypot(c.x-pos.x,c.z-pos.z);
   if(distance>110||n===pool.length)continue;
   const {root,food,fire,smoke}=pool[n++];
   root.visible=true;root.position.set(c.x,c.y,c.z);
   if(distance<closest){closest=distance;light=c}
   const near=distance<26;
   let cooking=false;
   food.count=0;
   if(near)for(const piece of c.pieces){
    const i=food.count++,point=doneness(piece,now),bread=piece.item==='alho',sausage=piece.item==='linguica';
    const tint=point==='queimada'?0x30150e:bread?0xffcc72:point==='no ponto'||piece.flip?0x9f401d:piece.item==='frango'?0xffc1a1:0xe14137;
    const dx=i%2-.5,dz=(i>>1)-.5;
    if(!piece.served)cooking=true;
    stamp(food,i,tint,piece.served?2.12+dx*.27:dx*.43,piece.served?.63:.86,dz*(piece.served?.17:.27),
     piece.served?.25:.38,.115,sausage?.105:piece.served?.16:.24,.09*(i-1));
   }
   if(cooking)sizzle=Math.max(sizzle,1-distance/13);
   const t=now/1000;
   fire.count=near?18:6;smoke.count=near?(cooking?10:5):0;
   for(let i=0;i<fire.count;i++){
    const f=(t*.68+i*.37)%1;
    if(i<6){
     const h=.48+.18*Math.sin(t*8+i*5);
     stamp(fire,i,i%2?0xff6915:0xffdc49,.18*Math.sin(i),.17+h*.42,-1.24+.15*Math.cos(i),.24,h,.25,i,.16*Math.sin(5*t+i));
    }else stamp(fire,i,0xffb62c,.24*Math.sin(i+f),.33+f,-1.24+.21*Math.cos(i),.018,.044,.018);
   }
   for(let i=0;i<smoke.count;i++){
    const f=(t*.34+i*.2)%1,r=.72*Math.sin(f*Math.PI)+.02;
    frame.position.set(.42*f+.095*Math.sin(i+t),(i<5?.51:.85)+f*1.61,(i<5?-1.24:0)+.11*Math.sin(i));
    frame.scale.set(r,r,1);frame.quaternion.copy(camera.quaternion);frame.updateMatrix();
    smoke.setMatrixAt(i,frame.matrix);
   }
   for(const mesh of [fire,food,smoke]){
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
   }
  }
  while(active>n)pool[--active].root.visible=false;
  active=n;
  return {light,sizzle};
 };
}
