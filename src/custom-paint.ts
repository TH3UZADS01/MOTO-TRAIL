import * as T from 'three';
import type {BikeStyle,RimFit} from './bike-style';
import type {VehicleId} from './vehicles';
import type {Kit} from './custom-kit.mjs';

// Packed models can share a single material across the tank, fairings and wheels.
// Record neutral coordinates before steering, suspension and wheel roll are applied.
const saddle:Record<VehicleId,string>={
 pop:'Seat',cub:'Atlas',cg150:'Material0',sahara:'Material3',gsx750:'Material.001',twister:'COURINO',
 biz:'Seat',r15:'Seat',xj6:'Seat',harley:'seat',xt660r:'Seat',saveiro:'Seat',tiger660:'Seat',tiger800:'Seat',africaTwin:'leather5',r1200gs:'object_2',yz450f:'SEAT',crf450r:'SEAT',ktm450:'Black_Seat',urban:'BANCO',caloi:'Seat'
};
const frame:Record<VehicleId,string[]>={
 pop:['BlackPlastic','DarkMetal'],cub:['Atlas'],cg150:['Material11','Material0'],sahara:['Material1'],
 gsx750:['renan__spec'],twister:['plastico_fosco.002','Matte__FF5B5B5B__spec_.003'],
 biz:['Frame'],r15:['Frame'],xj6:['Frame'],harley:['black_chrome'],xt660r:['Metal'],saveiro:['Metal'],tiger660:['Metal'],tiger800:['Metal'],africaTwin:['plastics_d'],r1200gs:['object_0','object_15'],
 yz450f:['METAL'],crf450r:['METAL'],ktm450:['Orange_Metal'],urban:['PINTURA_PRETA'],caloi:['Frame']
};
export function customPaint(id:VehicleId,body:T.Group,wheels:T.Group[],fits:readonly RimFit[],paint:T.MeshStandardMaterial[],seatY:number,skip:T.Object3D[]){
 const parts:{mesh:T.Mesh;transform:T.Matrix4;zone:number}[]=[];
 body.updateWorldMatrix(true,true);
 function visit(o:T.Object3D,wheel=-1){
  if(skip.includes(o))return;
  if(wheels.includes(o as T.Group))wheel=wheels.indexOf(o as T.Group);
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&o.geometry.hasAttribute('dirtStart')&&o.name!=='Friso de roda'){
   const transform=(wheels[wheel]??body).matrixWorld.clone().invert().multiply(o.matrixWorld);
   const name=o.material.name.replace(/^Body_/,'');
   const seat=o.parent===body&&name===saddle[id];
   const chassis=o.parent===body&&frame[id].includes(name);
   const zone=wheel>=0?(name==='WheelAlloy'?-5:fits[wheel][0]):seat&&chassis?-4:seat?-2:chassis?-3:
    paint.includes(o.material)||/Fuel_Tank|TANQUE|Orange_Plastics|remap_SECONDARY/.test(o.name)?-1:0;
   parts.push({mesh:o,transform,zone});
  }
  o.children.forEach(child=>visit(child,wheel));
 }
 visit(body);
 const uniforms={
  kitWheel:{value:new T.Color()},kitTank:{value:new T.Color()},kitPanel:{value:new T.Color()},
  kitFrame:{value:new T.Color()},kitSeat:{value:new T.Color()},kitThread:{value:new T.Color()},
  kitInk:{value:new T.Color()},kitOptions:{value:new T.Vector4()},kitHeight:{value:seatY},kitStep:{value:['caloi','cub','pop'].includes(id)?1:0}
 };
 let ready=false;
 function install(){
  const materials=new Set<T.MeshStandardMaterial>();
  const v=new T.Vector3();
  for(const {mesh,transform,zone} of parts){
   const p=mesh.geometry.attributes.position,coords=new Float32Array(4*p.count);
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(transform);
    v.toArray(coords,4*i);coords[i*4+3]=zone;
   }
   mesh.geometry.setAttribute('kitCoord',new T.BufferAttribute(coords,4));
   materials.add(mesh.material as T.MeshStandardMaterial);
  }
  for(const material of materials){
   const soil=material.onBeforeCompile.bind(material);
   material.customProgramCacheKey=()=>'bike-kit-grime-v1';
   material.onBeforeCompile=(shader,renderer)=>{
    soil(shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute vec4 kitCoord; varying vec4 kitP;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\nkitP=kitCoord;');
    shader.fragmentShader=declarations+shader.fragmentShader
     .replace('#include <color_fragment>','#include <color_fragment>\n'+coating);
   };
   material.needsUpdate=true;
  }
  ready=true;
 }
 function tint(color:T.Color,hex?:string){
  if(hex)color.set(hex);else color.setRGB(-1,-1,-1);
 }
 return (kit:Kit,finish:BikeStyle['finish'])=>{
  const special=finish==='perolizado'?1:finish==='cromado'?2:0;
  if(!ready){
   if(!special&&!kit.wheel&&!kit.tank&&!kit.fairing&&!kit.frame&&!kit.seat&&!kit.thread&&!kit.graphics&&!kit.carbon&&!kit.wheels)return;
   install();
  }
  tint(uniforms.kitWheel.value,kit.wheel);tint(uniforms.kitTank.value,kit.tank);
  tint(uniforms.kitPanel.value,kit.fairing);tint(uniforms.kitFrame.value,kit.frame);
  tint(uniforms.kitSeat.value,kit.seat);tint(uniforms.kitThread.value,kit.thread);
  tint(uniforms.kitInk.value,kit.ink??'#ffffff');
  uniforms.kitOptions.value.set(kit.wheels?1:0,['','tank','fairing','both'].indexOf(kit.carbon??''),
   ['','race','rally','number','bolt'].indexOf(kit.graphics??''),special);
 };
}

const declarations=`
varying vec4 kitP;
uniform vec3 kitWheel,kitTank,kitPanel,kitFrame,kitSeat,kitThread,kitInk;
uniform vec4 kitOptions;
uniform float kitHeight,kitStep;
`;
const coating=`
vec3 pKit=kitP.xyz;
float hKit=pKit.y-kitHeight;
float zKit=pKit.z;
float sideKit=abs(pKit.x);
if(kitP.w< -4.5){
 if(kitOptions.x>0.5)discard;
 if(kitWheel.r>=0.)diffuseColor.rgb=kitWheel;
}else if(kitP.w>0.0){
 float rKit=length(pKit.yz)/kitP.w;
 bool discKit=sideKit>.052&&rKit<.64;
 if(kitOptions.x>0.5 && rKit>.31 && rKit<1.012&&!discKit)discard;
 if(kitWheel.r>=0.0 && rKit>.37 && rKit<1.012&&!discKit)diffuseColor.rgb=kitWheel;
}else if(abs(kitP.w+1.)<.5){
 bool tankKit=kitStep>0.?(zKit>-.13&&zKit<.29&&hKit>-.46):(zKit>-.13&&zKit<.36&&hKit>-.24);
 vec3 panelKit=tankKit?kitTank:kitPanel;
 if(panelKit.r>=0.0)diffuseColor.rgb=panelKit;
 vec2 uvKit=vec2(zKit,hKit);
 if(kitOptions.y==3.0||kitOptions.y==(tankKit?1.0:2.0)){
  vec2 weave=uvKit*126.0+sideKit*51.0;
  float strand=mod(floor(weave.x)+floor(weave.y),2.0);
  diffuseColor.rgb=vec3(.017,.021,.028)*(.62+strand+.4*sin(6.28*mix(weave.x,weave.y,strand)));
 }
 if(kitOptions.w>0.0){
  #ifdef FLAT_SHADED
  vec3 nKit=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  #else
  vec3 nKit=normalize(vNormal);
  #endif
  float edgeKit=1.0-abs(dot(nKit,normalize(vViewPosition)));
  if(kitOptions.w==1.0)diffuseColor.rgb+=mix(vec3(.04,.014,.01),vec3(.12,.19,.32),edgeKit)*edgeKit;
  else{
   float horizonKit=reflect(-normalize(vViewPosition),nKit).y;
   diffuseColor.rgb=mix(vec3(.12,.13,.16),vec3(.85,.92,1.),smoothstep(-.08,.04,horizonKit))
      +vec3(.45)*exp(-14.*abs(horizonKit+.18));
  }
 }
 float stripeKit=fract((zKit-.53*hKit)*2.4);
 float gKit=kitOptions.z;
 bool markKit=false;
 if(gKit==1.)markKit=stripeKit<.14||(stripeKit>.19&&stripeKit<.23);
 if(gKit==2.)markKit=abs(hKit+.16-.26*zKit)<.048&&mod(floor(zKit*39.)+floor(hKit*39.),2.)<1.;
 vec2 badgeKit=fract((uvKit+vec2(.08,.23))*vec2(3.,4.));
 if(gKit==3.)markKit=badgeKit.y>.16&&badgeKit.y<.86&&
   ((badgeKit.y>.73&&abs(badgeKit.x-.5)<.26)||abs(badgeKit.x-.3-.52*badgeKit.y)<.065);
 if(gKit==4.)markKit=abs(stripeKit-.5+.2*step(.5,badgeKit.y))<.09;
 if(markKit&&sideKit>.065)diffuseColor.rgb=kitInk;
}else{
 bool cushionKit=(abs(kitP.w+2.)<.5||abs(kitP.w+4.)<.5)&&zKit<.035&&zKit>-.85&&sideKit<.208&&hKit>-.198&&hKit<.09;
 if(cushionKit){
  if(kitSeat.r>=0.0)diffuseColor.rgb=kitSeat;
  if(kitThread.r>=0.0&&fract(zKit*42.)<.58&&abs(sideKit-.112)<.0025&&hKit>-.107)
   diffuseColor.rgb=kitThread;
 }else if(kitFrame.r>=0.0&&kitP.w< -2.5&&sideKit<.22&&zKit>-.54&&zKit<.30&&
    (kitStep>0.?(hKit<-.16&&hKit>-.55&&sideKit<.14):(hKit>-.48&&hKit<-.10+.32*zKit&&hKit>-.39+.5*zKit)))
  diffuseColor.rgb=kitFrame;
}
`;
