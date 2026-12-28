import * as T from 'three';
import type {VehicleId} from './vehicles';

// Dedicated instrument faces. Some exports share a material with unrelated bodywork.
const faces:Partial<Record<VehicleId,string[]>>={
 xt660r:['Steering_ID42'],biz:['Steering_Dash'],cg150:['Steering_Steering_Material13'],
 africaTwin:['Body_gauge2','Body_script_rt_dials_race'],harley:['Speedometer_spdglass'],
 twister:['Steering_vehiclelights__spec_FR_.002'],gsx750:['Body_Matte__FFFF6666'],
 tiger800:['Body_ID7712'],urban:['Instrument'],caloi:['Instrument']
};

// On models without a separate display mesh the LCD sits on the existing cluster.
// Neutral chassis coordinates in mm, face angle from vertical, width and height.
const screens:Partial<Record<VehicleId,[number,number,number,number,number,number]>>={
 sahara:[-9,1230,429,36,108,45],r15:[0,878,522,36,126,42],
 pop:[0,944,331,53,89,36],cub:[0,1058,209,62,78,32],
 xj6:[3,1024,496,31,105,36],
 r1200gs:[0,1186,494,39,96,39]
};

function lcd(id:VehicleId,body:T.Group,steering:T.Group){
 const [x,y,z,angle,w,h]=screens[id]!;
 const fixed=id==='sahara'||id==='pop'||id==='r15'||id==='r1200gs';
 const mount=fixed?body:steering;
 const material=new T.MeshBasicMaterial({color:0x101617});
 const screen=new T.Mesh(new T.PlaneGeometry(w/1000,h/1000),material);
 screen.name='Instrument';
 screen.position.set(x/1000,y/1000,z/1000);
 if(!fixed)screen.position.sub(steering.position);
 screen.rotation.set(0,Math.PI,0);
 screen.rotateX(-T.MathUtils.degToRad(angle));
 mount.add(screen);
 if(typeof document==='undefined')return (brightness:number)=>material.color.setHex(brightness?0x92def4:0x101617);
 const canvas=document.createElement('canvas');
 canvas.width=256;canvas.height=Math.round(256*h/w);
 const ctx=canvas.getContext('2d')!;
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 material.map=map;
 material.addEventListener('dispose',()=>map.dispose());
 let last=-2;
 return (brightness:number,speed:number)=>{
  const kmh=brightness?Math.round(Math.abs(speed)*3.6):-1;
  material.color.setHex(brightness?0xffffff:0x101617).multiplyScalar(brightness||1);
  if(last===kmh)return;
  last=kmh;
  if(kmh<0){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,canvas.height)}
  else{
   ctx.fillStyle='#92def4';ctx.fillRect(0,0,256,canvas.height);
   ctx.fillStyle='#142a34';ctx.textAlign='right';ctx.textBaseline='middle';
   ctx.font='bold italic 80px monospace';ctx.fillText(String(kmh),180,canvas.height/2);
   ctx.font='bold 18px sans-serif';ctx.fillText('km/h',240,canvas.height*.67);
  }
  map.needsUpdate=true;
 };
}

// Draw the scale independently from the dark glass on the imported gauges.
function analogDial(mount:T.Object3D,x:number,unit:string,maximum:number,tank=false){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d')!;
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshBasicMaterial({map});
 material.addEventListener('dispose',()=>map.dispose());
 const dial=new T.Mesh(new T.CircleGeometry(tank?.043:.038,40),material);
 if(tank)dial.position.set(0,.004,-.003);
 else dial.position.set(x,1.009,.397).sub(mount.position);
 dial.rotation.y=Math.PI;
 dial.rotateX(tank?-.99:-.66);
 mount.add(dial);
 let previous=-1;
 return (level:number,value:number)=>{
  material.color.setScalar(.045+.955*level);
  const step=Math.round(T.MathUtils.clamp(value/maximum,0,1)*180);
  if(previous===step)return;
  previous=step;
  ctx.fillStyle='#202225';ctx.fillRect(0,0,256,256);
  ctx.fillStyle='#ffdfa1';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 19px sans-serif';
  ctx.fillText(unit,128,188);
  for(let i=0;i<=40;i++){
   const angle=Math.PI*(.75+1.5*i/40);
   const dx=Math.cos(angle),dy=Math.sin(angle);
   ctx.save();ctx.translate(128,128);ctx.rotate(angle);
   ctx.fillRect(i%5?108:99,-2,i%5?9:18,4);ctx.restore();
   if(i%5===0)ctx.fillText(String(maximum*i/40),128+dx*78,128+dy*78);
  }
  ctx.save();ctx.translate(128,128);ctx.rotate(Math.PI*(.75+step/120));
  ctx.fillStyle='#ff5924';ctx.fillRect(-15,-4,111,8);ctx.restore();
  map.needsUpdate=true;
 };
}

export function bindInstruments(id:VehicleId,body:T.Group,steering:T.Group){
 if(screens[id])return lcd(id,body,steering);
 if(id==='harley'&&typeof document!=='undefined'){
  const speedometer=analogDial(body.getObjectByName('Speedometer')!,0,'km/h',240,true);
  return (level:number,speed:number)=>speedometer(level,level?Math.abs(speed)*3.6:0);
 }
 if(id==='cg150'&&typeof document!=='undefined'){
  const speedometer=analogDial(steering,.068,'km/h',160);
  const tachometer=analogDial(steering,-.066,'x1000',12);
  return (level:number,speed:number,rpm=0)=>{
   speedometer(level,level?Math.abs(speed)*3.6:0);
   tachometer(level,level?rpm/1000:0);
  };
 }
 const analog=id==='cg150'||id==='harley'||id==='urban'||id==='caloi';
 const lamps=(faces[id]??[]).map(name=>{
  const mesh=body.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const m=mesh.material=mesh.material.clone();
  const base=m.color.clone();
  // The CG's glass texture is solid black and would suppress the backlight.
  if(id!=='cg150')m.emissiveMap=m.map;
  m.emissive.setHex(analog?0xffce86:id==='xt660r'?0x45caff:0x82d9ef);
  m.roughness=.72;
  return (level:number)=>{
   m.color.copy(base).multiplyScalar(analog?.55:.015+level*.32);
   m.emissiveIntensity=level*(analog?.58:id==='africaTwin'?4:.95);
  };
 });
 let last=-1;
 return (level:number)=>{
  if(last===level)return;
  last=level;
  for(const light of lamps)light(level);
 };
}
