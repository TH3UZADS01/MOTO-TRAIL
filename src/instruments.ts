import * as T from 'three';
import {getVehicle,type VehicleId} from './vehicles';

type Update=(brightness:number,speed:number,rpm?:number,gear?:number)=>void;
type Draw=(ctx:CanvasRenderingContext2D,kmh:number,rpm:number,gear:string)=>void;

// Neutral chassis coordinates in mm, tilt from vertical, width and height.
// The XT and GSX displays are offset from the centre of the cluster.
type Screen=[number,number,number,number,number,number];
const screens:Partial<Record<VehicleId,Screen>>={
 sahara:[-9,1230,429,36,108,45],r15:[0,878,522,36,126,42],
 pop:[0,951,336,53,89,36],cub:[0,1058,209,62,78,32],
 xj6:[43,1023,498,31,80,40],r1200gs:[0,1186,494,39,96,39],
 xt660r:[-41,1160,372,51,78,40],twister:[-2,947,409,16,110,40],
 gsx750:[63,913,596,44,60,43],tiger800:[-5,1279,481,35,134,80],
 africaTwin:[0,1204,485,17,77,31]
};

export function instrumentReading(speed:number,rpm:number,gear:number){
 return {kmh:Math.round(Math.abs(speed)*3.6),rpm:Math.round(rpm/100)*100,gear:String(gear||'N')};
}

// Keep the unlit panel inexpensive on parked bikes. Upload a new texture only
// when a displayed value changes. Battery dimming only changes the tint.
function surface(mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>,width:number,height:number,draw:Draw,analog=false):Update{
 const material=mesh.material;
 material.color.setHex(0x101617);
 mesh.name='Instrument';
 let ctx:CanvasRenderingContext2D|undefined;
 let lastSpeed=-1,lastRpm=-1,lastGear='';
 return (level,speed,rpm=0,gear=0)=>{
  if(!level&&!ctx)return;
  if(!level&&!analog){material.color.setScalar(.002);return}
  material.color.setScalar(level||.045);
  if(typeof document==='undefined')return;
  const reading=instrumentReading(level?speed:0,level?rpm:0,gear);
  const label=level?reading.gear:'';
  if(lastSpeed===reading.kmh&&lastRpm===reading.rpm&&lastGear===label)return;
  if(!ctx){
   const canvas=document.createElement('canvas');
   canvas.width=width;canvas.height=height;
   ctx=canvas.getContext('2d')!;
   const map=new T.CanvasTexture(canvas);
   map.colorSpace=T.SRGBColorSpace;
   material.map=map;material.needsUpdate=true;
   material.addEventListener('dispose',()=>map.dispose());
  }
  lastSpeed=reading.kmh;lastRpm=reading.rpm;lastGear=label;
  draw(ctx,lastSpeed,lastRpm,label);
  material.map!.needsUpdate=true;
 };
}

function lcd(id:VehicleId,body:T.Group,steering:T.Group,placement:Screen){
 const [x,y,z,angle,w,h]=placement;
 const moving=id==='xt660r'||id==='twister'||id==='cub'||id==='xj6';
 const mount=moving?steering:body;
 const screen=new T.Mesh(new T.PlaneGeometry(w/1000,h/1000),new T.MeshBasicMaterial());
 screen.position.set(x/1000,y/1000,z/1000);
 if(moving)screen.position.sub(steering.position);
 screen.rotation.y=Math.PI;
 screen.rotateX(-T.MathUtils.degToRad(angle));
 mount.add(screen);
 const limit=getVehicle(id).redlineRpm;
 const dark=id==='africaTwin'||id==='r1200gs'||id==='r15'||id==='sahara';
 const paper=dark?'#0b1825':id==='xt660r'?'#47c8ff':id==='cub'||id==='pop'?'#c2dbbf':'#9de5ef';
 const ink=dark?'#f6fbff':'#071b25';
 const accent=dark?'#57d9ff':ink;
 const width=320,height=Math.round(width*h/w);
 const gsx=id==='gsx750',africa=id==='africaTwin';
 return surface(screen,width,height,(ctx,speed,rpm,gear)=>{
  ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  ctx.textAlign='center';ctx.textBaseline='middle';
  const segments=24;
  for(let i=0;i<segments;i++){
   ctx.fillStyle=i>=Math.round(segments*rpm/limit)?(dark?'#254153':'#00000025'):
    i>=segments*.85?'#ff502d':accent;
   const rise=height*(.07+.07*i/segments);
   ctx.fillRect(5+i*13,height*.17-rise,11,rise);
  }
  ctx.fillStyle=ink;
  ctx.font='italic 900 '+Math.min(112,Math.round(height*.72))+'px Arial';
  ctx.fillText(String(speed),gsx?159:africa?130:94,height*(africa?.63:.52),gsx?140:165);
  ctx.font='bold 23px Arial';ctx.fillText('km/h',gsx?168:africa?251:206,gsx?height*.74:height*.63);
  if(africa)return;
  ctx.fillStyle=gear==='N'?'#147c49':accent;
  const left=gsx?8:242;
  ctx.fillRect(left,height*.23,72,height*.7);
  ctx.fillStyle=gear==='N'?'white':paper;
  ctx.font='900 '+Math.min(85,Math.round(height*.63))+'px Arial';
  ctx.fillText(gear,left+36,height*.61,66);
  ctx.fillStyle=accent;
  ctx.font='bold '+Math.round(height*.24)+'px Arial';
  if(!gsx)ctx.fillText(rpm+' RPM',118,height*.89,220);
 });
}

function africaLowerDisplay(body:T.Group){
 const screen=new T.Mesh(new T.PlaneGeometry(.045,.066),new T.MeshBasicMaterial());
 screen.position.set(0,1.143,.465);
 screen.rotation.y=Math.PI;
 screen.rotateX(-.29);
 body.add(screen);
 return surface(screen,144,192,(ctx,_,rpm,gear)=>{
  ctx.fillStyle='#071d40';ctx.fillRect(0,0,144,192);
  ctx.fillStyle=gear==='N'?'#78ffb1':'#a2e5ff';
  ctx.textAlign='center';
  ctx.font='900 italic 100px Arial';ctx.fillText(gear,72,87);
  ctx.fillRect(12,102,120,3);
  ctx.font='bold 42px Arial';ctx.fillText(String(rpm),72,149,125);
  ctx.font='bold 23px Arial';ctx.fillText('RPM',72,180);
 });
}

// The CG has a pair of gauges. Single-dial bikes use the lower window for RPM.
function dial(id:VehicleId,body:T.Group,steering:T.Group,tach=false){
 const tank=id==='harley',twin=id==='cg150',biz=id==='biz';
 const gsx=id==='gsx750',xj=id==='xj6';
 const mount=tank?body.getObjectByName('Speedometer')!:gsx?body:steering;
 const radius=tank?.043:twin?.038:biz?.041:gsx?.045:xj?.037:.065;
 const face=new T.Mesh(new T.CircleGeometry(radius,48),new T.MeshBasicMaterial());
 if(tank)face.position.set(0,.004,-.003);
 else if(gsx)face.position.set(-.015,.916,.588);
 else if(xj)face.position.set(-.052,1.014,.487).sub(steering.position);
 else if(twin)face.position.set(tach?-.066:.068,1.009,.397).sub(steering.position);
 else if(biz)face.position.set(.001,1.032,.210).sub(steering.position);
 else face.position.set(0,id==='caloi'?1.16:1.165,-.14);
 face.rotation.y=Math.PI;
 face.rotateX(tank?-.99:twin?-.66:biz?-1.01:gsx?-.77:xj?-.54:-.83);
 mount.add(face);
 const limit=getVehicle(id).redlineRpm;
 const maximum=tach?(twin?12000:16000):tank?240:twin?160:biz?120:80;
 const ticks=tach?maximum/1000*5:40;
 const ink=biz?'#bcefff':'#ffdfa1';
 return surface(face,256,256,(ctx,speed,rpm,gear)=>{
  ctx.fillStyle='#141b20';ctx.fillRect(0,0,256,256);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 19px Arial';
  for(let i=0;i<=ticks;i++){
   const angle=Math.PI*(.75+1.5*i/ticks);
   const value=maximum*i/ticks;
   ctx.fillStyle=tach&&value>=limit?'#ff5828':ink;
   ctx.save();ctx.translate(128,128);ctx.rotate(angle);
   ctx.fillRect(i%5?108:99,-2,i%5?9:18,4);ctx.restore();
   if(i%(tach?10:5)===0)ctx.fillText(String(tach?value/1000:value),128+Math.cos(angle)*88,128+Math.sin(angle)*88);
  }
  ctx.save();ctx.translate(128,128);
  ctx.rotate(Math.PI*(.75+1.5*Math.min(1,(tach?rpm:speed)/maximum)));
  ctx.fillStyle='#ff5924';ctx.fillRect(-15,-4,119,8);ctx.restore();
  ctx.fillStyle=ink;ctx.font='bold 17px Arial';
  ctx.fillText(tach?'×1000': 'km/h',128,83);
  ctx.fillStyle='#101418';ctx.fillRect(74,144,108,48);
  ctx.fillStyle=ink;ctx.font='bold 42px Arial';
  ctx.fillText(String(tach?rpm:speed),128,170,106);
  if(!twin&&!tach&&gear){
   ctx.fillStyle=rpm>=limit*.9?'#ff653e':ink;
   ctx.font='bold 22px Arial';ctx.fillText(rpm+' RPM',128,210,122);
  }
  if(gear&&id!=='caloi'&&!tach){
   ctx.fillStyle=gear==='N'?'#7dffaa':ink;
   ctx.fillRect(107,102,42,42);ctx.fillStyle='#102029';
   ctx.font='900 40px Arial';ctx.fillText(gear,128,125);
  }
 },true);
}

export function bindInstruments(id:VehicleId,body:T.Group,steering:T.Group):Update{
 if(id==='ktm450')return ()=>{};
 const placement=screens[id];
 const main=placement?lcd(id,body,steering,placement):dial(id,body,steering);
 const secondary=id==='africaTwin'?africaLowerDisplay(body):
  id==='cg150'||id==='gsx750'||id==='xj6'?dial(id,body,steering,true):undefined;
 // Retain the warning lights around the LCD, without lighting the baked digits.
 const lamps:Partial<Record<VehicleId,string>>={
  xt660r:'Steering_ID42',biz:'Steering_Dash',africaTwin:'Body_gauge2'
 };
 const name=lamps[id];
 const lamp=name?(body.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material:undefined;
 if(lamp){
  lamp.emissiveMap=lamp.map;
  lamp.emissive.setHex(id==='xt660r'?0x45caff:0x82d9ef);
  lamp.color.multiplyScalar(.015);
 }
 return (level,speed,rpm=0,gear=0)=>{
  if(lamp)lamp.emissiveIntensity=level*(id==='africaTwin'?4:.95);
  main(level,speed,rpm,gear);
  secondary?.(level,speed,rpm,gear);
 };
}
