import {saveiroInstruments} from './saveiro-instruments';
import {tigerSportInstruments} from './tiger-sport-instruments';
import * as T from 'three';
import {getVehicle,type VehicleId} from './vehicles';

type Update=(brightness:number,speed:number,rpm?:number,gear?:number,beamIndicator?:boolean,km?:number,reserve?:boolean,fuel?:number,hour?:number,day?:number,headlightOn?:boolean)=>void;
type Draw=(ctx:CanvasRenderingContext2D,kmh:number,rpm:number,gear:string,high:boolean,reserve:boolean)=>void;

// Neutral chassis coordinates in mm, tilt from vertical, width and height.
// The XT and GSX displays are offset from the centre of the cluster.
type Screen=[number,number,number,number,number,number];
const screens:Partial<Record<VehicleId,Screen>>={
 sahara:[-9,1230,429,36,108,45],r15:[0,878,522,36,126,42],
 xj6:[43,1023,498,31,80,40],r1200gs:[0,1186,494,39,96,39],
 xt660r:[-41,1160,372,51,78,40],twister:[-2,947,409,16,110,40],
 gsx750:[63,913,596,44,60,43],tiger800:[-5,1279,481,35,134,80],
 africaTwin:[0,1204,485,17,77,31]
};

export function beamIndicator(id:VehicleId,headlightOn:boolean,highBeam:boolean){
 return headlightOn&&(id==='pop'||highBeam);
}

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
 let lastSpeed=-1,lastRpm=-1,lastGear='',lastHigh=false,lastReserve=false;
 return (level,speed,rpm=0,gear=0,high=false,_km=0,reserve=false)=>{
  if(!level&&!ctx)return;
  if(!level&&!analog){material.color.setScalar(.002);return}
  material.color.setScalar(level||.045);
  if(typeof document==='undefined')return;
  const reading=instrumentReading(level?speed:0,level?rpm:0,gear);
  const label=level?reading.gear:'';
  high=!!level&&high;reserve=!!level&&reserve;
  if(lastSpeed===reading.kmh&&lastRpm===reading.rpm&&lastGear===label&&lastHigh===high&&lastReserve===reserve)return;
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
  lastHigh=high;lastReserve=reserve;
  draw(ctx,lastSpeed,lastRpm,label,high,reserve);
  material.map!.needsUpdate=true;
 };
}

function lcd(id:VehicleId,body:T.Group,steering:T.Group,placement:Screen){
 const [x,y,z,angle,w,h]=placement;
 const moving=id==='xt660r'||id==='twister'||id==='xj6';
 const mount=moving?steering:body;
 const screen=new T.Mesh(new T.PlaneGeometry(w/1000,h/1000),new T.MeshBasicMaterial());
 screen.position.set(x/1000,y/1000,z/1000);
 if(moving)screen.position.sub(steering.position);
 screen.rotation.y=Math.PI;
 screen.rotateX(-T.MathUtils.degToRad(angle));
 mount.add(screen);
 const limit=getVehicle(id).redlineRpm;
 const dark=id==='africaTwin'||id==='r1200gs'||id==='r15'||id==='sahara';
 const paper=dark?'#0b1825':id==='xt660r'?'#47c8ff':'#9de5ef';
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

function popInstruments(body:T.Group):Update{
 // Match the tapered recess to the left of the ignition switch.
 const outline=[[5,110],[8,92],[88,15],[112,5],[834,5],[839,12],[792,76],[690,107],
  [678,116],[503,308],[484,316],[287,316],[228,311],[71,273],[54,260]];
 const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x/840,1-y/320)));
 const geometry=new T.ShapeGeometry(shape);
 geometry.translate(-.5,-.5,0).scale(.140,.053,1);
 const face=new T.Mesh(geometry,new T.MeshBasicMaterial());
 face.position.set(.025,.933,.327);
 face.rotation.y=Math.PI;
 face.rotateX(-T.MathUtils.degToRad(53));
 body.add(face);
 const update=surface(face,840,320,(ctx,speed,_,gear,high,reserve)=>{
  function polygon(points:number[][]){
   ctx.beginPath();
   for(const [x,y] of points)ctx.lineTo(x,y);
   ctx.closePath();
  }
  ctx.fillStyle='#17181c';ctx.fillRect(0,0,840,320);
  polygon(outline);
  ctx.lineJoin='round';
  for(const [width,color] of [[25,'#323235'],[15,'#a2a3a6'],[8,'#494a50']] as const){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  // The printed scale extends one tick beyond 100 km/h.
  const angle=(kmh:number)=>Math.PI*(.97+kmh*.0093);
  ctx.save();ctx.translate(319,230);ctx.scale(1,.82);
  ctx.strokeStyle=ctx.fillStyle='#f4f3ef';
  ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(0,0,214,angle(0),angle(110));ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,119,.87*Math.PI,2.13*Math.PI);ctx.stroke();
  ctx.font='italic 900 39px Arial';
  for(let i=0;i<=110;i+=10){
   const a=angle(i);
   if(i%20===0){
    ctx.lineWidth=9;
    ctx.beginPath();ctx.arc(0,0,229,a+.02,angle(Math.min(110,i+20))-.025);ctx.stroke();
    if(i===0)ctx.fillText('0',-145,46);
    else ctx.fillText(String(i),158*Math.cos(a),158*Math.sin(a),68);
   }
   ctx.save();ctx.rotate(a);
   if(i===0)ctx.fillRect(191,-18,42,36);
   else if(i%20===0)ctx.fillRect(196,-3,36,6);
   else ctx.fillRect(188,-1.5,27,3);
   ctx.restore();
  }
  ctx.font='italic bold 30px Arial';ctx.fillText('km/h',0,60);
  ctx.beginPath();ctx.arc(0,0,30,0,2*Math.PI);ctx.fillStyle='#38393e';ctx.fill();
  ctx.rotate(angle(Math.min(speed,110)));
  ctx.fillStyle='#ff5924';polygon([[-36,-8],[207,-3],[207,3],[-36,8]]);ctx.fill();
  ctx.fillStyle='#ff9662';ctx.fillRect(-34,-5,235,2);
  ctx.restore();

  function lamp(points:number[][],on:boolean,color:string){
   polygon(points);
   ctx.fillStyle=on?color:'#272a30';ctx.fill();
   ctx.strokeStyle=ctx.fillStyle=on?'#ffffff':'#838990';ctx.lineWidth=4;
  }
  lamp([[42,104],[108,40],[158,40],[161,46],[91,129],[49,119]],gear==='N','#009c55');
  ctx.font='bold 32px Arial';ctx.fillText('N',98,85);
  ctx.save();ctx.translate(762,48);
  lamp([[-47,-23],[42,-23],[16,15],[-21,27]],high,'#016aff');
  ctx.beginPath();ctx.moveTo(-6,-14);ctx.lineTo(-6,13);
  ctx.bezierCurveTo(23,13,23,-14,-6,-14);ctx.stroke();
  for(let i=0;i<4;i++)ctx.fillRect(-27,-13+i*7,16,4);
  ctx.restore();
  ctx.save();ctx.translate(652,60);
  lamp([[-71,-34],[41,-34],[71,12],[-14,40],[-26,39]],reserve,'#e57900');
  ctx.strokeRect(-19,-20,25,39);ctx.fillRect(-24,17,35,5);ctx.fillRect(-19,-4,25,5);
  ctx.beginPath();ctx.moveTo(6,-1);ctx.lineTo(13,-1);
  ctx.bezierCurveTo(13,23,24,23,24,7);
  ctx.lineTo(24,-8);ctx.lineTo(14,-18);ctx.stroke();
  ctx.restore();
 },true);
 // Only transitions into and out of neutral affect this face.
 return (level,speed,_,gear=0,high,km,reserve)=>update(level,speed,0,gear?1:0,high,km,reserve);
}

function cubInstruments(steering:T.Group):Update{
 const face=new T.Mesh(new T.CircleGeometry(.030,64),new T.MeshBasicMaterial());
 face.position.set(0,1.076,.251).sub(steering.position);
 face.rotation.y=Math.PI;
 face.rotateX(-T.MathUtils.degToRad(65));
 steering.add(face);
 const update=surface(face,512,512,(ctx,speed,_,gear)=>{
  function disc(x:number,y:number,r:number,color:string){
   ctx.fillStyle=color;
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  }
  disc(256,256,256,'#bac1ca');
  disc(256,256,248,'#101115');
  ctx.textAlign='center';ctx.textBaseline='middle';
  // Only the outer end of the needle is visible around the LCD.
  const angle=(kmh:number)=>Math.PI*(1+kmh/120);
  for(let i=0;i<=120;i+=2){
   const a=angle(i),x=Math.cos(a),y=Math.sin(a);
   ctx.fillStyle='#f7f8ff';
   ctx.save();ctx.translate(256,256);ctx.rotate(a);
   ctx.fillRect(148,-2,i%10===0?26:14,4);
   ctx.restore();
   if(i%20===0){
    ctx.font='bold 32px Arial';
    ctx.fillText(String(i),256+204*x,256+204*y,60);
   }
  }
  ctx.save();ctx.translate(256,256);ctx.rotate(angle(Math.min(speed,120)));
  ctx.fillStyle='#ff4927';ctx.fillRect(131,-6,65,12);ctx.restore();
  disc(256,256,140,'#777c84');
  disc(256,256,133,'#17191d');
  disc(256,256,125,'#d3dfed');
  if(!gear)return;
  ctx.fillStyle='#101b2a';
  ctx.font='bold 24px Arial';ctx.fillText('GEAR',256,174);
  ctx.font='900 138px Arial';ctx.fillText(gear,256,256);
  ctx.fillRect(161,313,190,3);
  ctx.font='bold 30px Arial';ctx.fillText(speed+' km/h',256,339);
  disc(388,390,24,gear==='N'?'#22ed88':'#14392d');
  ctx.fillStyle=gear==='N'?'#082e20':'#719489';
  ctx.font='bold 32px Arial';ctx.fillText('N',388,390);
 },true);
 return (level,speed,_,gear)=>update(level,speed,0,gear);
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
 const radius=id==='caloi'?.041:tank?.043:twin?.038:biz?.041:gsx?.045:xj?.037:.065;
 const face=new T.Mesh(new T.CircleGeometry(radius,48),new T.MeshBasicMaterial());
 if(tank)face.position.set(0,.004,-.003);
 else if(gsx)face.position.set(-.015,.916,.588);
 else if(xj)face.position.set(-.052,1.014,.487).sub(steering.position);
 else if(twin)face.position.set(tach?-.066:.068,1.009,.397).sub(steering.position);
 else if(biz)face.position.set(.001,1.032,.210).sub(steering.position);
 else if(id==='caloi'){
  face.position.set(0,1.001,.214).sub(steering.position);
  face.scale.y=.48;
 }else face.position.set(0,1.165,-.14);
 face.rotation.y=Math.PI;
 face.rotateX(id==='caloi'?-1.24:tank?-.99:twin?-.66:biz?-1.01:gsx?-.77:xj?-.54:-.83);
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

// Build one clean backing per shared dial, sampling the paint immediately
// above and below the baked needle. Never modify the source texture.
const mlBackings=new WeakMap<T.Texture,HTMLCanvasElement>();
function mlBacking(source:T.Texture,tach:boolean){
 const cached=mlBackings.get(source);
 if(cached)return cached;
 const canvas=document.createElement('canvas');
 canvas.width=source.image.width;canvas.height=source.image.height;
 const ctx=canvas.getContext('2d')!;
 ctx.drawImage(source.image,0,0);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 const data=pixels.data,stride=canvas.width*4;
 for(let x=126;x<=337;x++){
  const mid=Math.round(181+(x-180)*(tach ? .225 : .34));
  const half=x<212?18:14;
  const start=(mid-half)*stride+x*4,end=(mid+half)*stride+x*4;
  for(let i=start+stride;i<end;i+=stride){
   const t=(i-start)/(end-start);
   const red=data[i]-data[i+1];
   if(red<12 && (x<310 || Math.abs(t-.5)>.32))continue;
   const shade=Math.min(53,data[start+1]*(1-t)+data[end+1]*t);
   data[i]=shade+3;data[i+1]=shade;data[i+2]=shade+5;
  }
 }
 ctx.putImageData(pixels,0,0);
 mlBackings.set(source,canvas);
 return canvas;
}

// Angles in the mirrored source image, at each numbered tick. The first
// and last intervals on both factory scales are shorter than the others.
const mlKmh=[.35,0,-.64,-1.32,-1.86,-2.5,-3.14,-3.56];
const mlRpm=[.225,0,-.32,-.67,-1.02,-1.36,-1.74,-2.08,-2.45,-2.8,-3.14,-3.48];
function mlAngle(ticks:number[],position:number){
 const i=Math.min(Math.floor(position),ticks.length-2);
 return T.MathUtils.lerp(ticks[i],ticks[i+1],position-i);
}

// ML faces are mirrored in the SketchUp atlas. Work in the original image
// coordinates so the bezels, numbers and switch icons stay on the stock UVs.
function mlFace(steering:T.Group,index:number){
 const mesh=steering.getObjectByName('Steering_PAINEL_'+index) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const material=mesh.material,source=material.map;
 let ctx:CanvasRenderingContext2D|undefined,last=-1,tripStart:number|undefined;
 return (level:number,value:number,km=0)=>{
  if(!source?.image?.width)return;
  material.emissiveIntensity=level*.85;
  if(!ctx){
   const canvas=document.createElement('canvas');
   canvas.width=source.image.width;canvas.height=source.image.height;
   ctx=canvas.getContext('2d')!;
   const map=new T.CanvasTexture(canvas);
   map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
   material.map=material.emissiveMap=map;
   material.emissive.setHex(0xffffff);
   material.needsUpdate=true;
  }
  // The lower mechanical counter tracks tenths since this bike was mounted.
  const tenths=Math.floor(km*10);
  if(level)tripStart=Math.min(tripStart??tenths,tenths);
  const state=value+tenths*1000;
  if(last===state)return;
  last=state;
  ctx.drawImage(index===3?source.image:mlBacking(source,index===1),0,0);
  if(index===3){
   // Leave the unconnected turn indicator dark.
   ctx.fillStyle='rgba(0,0,0,.69)';
   ctx.fillRect(0,0,159,135);
   if(!(value&1))ctx.fillRect(0,135,159,78);
   if(!(value&2))ctx.fillRect(0,213,159,78);
   ctx.globalCompositeOperation='lighter';
   if(value&1){ctx.fillStyle='#1251ba';ctx.fillRect(17,149,127,59)}
   if(value&2){ctx.fillStyle='#049843';ctx.fillRect(17,216,127,64)}
   ctx.globalCompositeOperation='source-over';
  }else{
   const tach=index===1;
   if(!tach){
    ctx.save();ctx.translate(172,132);ctx.scale(-1,1);
    ctx.fillStyle='#161719';ctx.fillRect(-66,-16,132,32);
    ctx.fillStyle='#eee8dd';ctx.textAlign='center';ctx.font='bold 30px monospace';
    ctx.fillText(String(Math.floor(km)%1000000).padStart(6,'0'),0,10);
    const trip=String((tenths-(tripStart??tenths))%10000).padStart(4,'0');
    ctx.fillStyle='#161719';ctx.fillRect(-62,98,125,34);
    ctx.fillStyle='#eee8dd';ctx.fillRect(32,98,31,34);
    ctx.font='bold 30px monospace';
    for(let i=0;i<4;i++){
     if(i===3)ctx.fillStyle='#161719';
     ctx.fillText(trip[i],-46+i*31,125);
    }
    ctx.restore();
   }
   ctx.save();ctx.translate(180,181);
   ctx.rotate(tach?mlAngle(mlRpm,value/10):mlAngle(mlKmh,value/20));
   ctx.fillStyle='#fc392a';
   ctx.beginPath();ctx.moveTo(-39,-7);ctx.lineTo(151,-3);ctx.lineTo(151,3);ctx.lineTo(-39,7);ctx.fill();
   ctx.fillStyle='#fff7e6';ctx.fillRect(144,-3,10,6);
   ctx.fillStyle='#38373a';ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fill();
   ctx.restore();
  }
  material.map!.needsUpdate=true;
 };
}

function mlInstruments(steering:T.Group):Update{
 const tach=mlFace(steering,1),speedo=mlFace(steering,2),lamps=mlFace(steering,3);
 return (level,speed,rpm=0,gear=0,high=false,km=0)=>{
  tach(level,T.MathUtils.clamp(Math.round(rpm/100),0,110));
  speedo(level,Math.min(140,Math.round(Math.abs(speed)*3.6)),km);
  lamps(level,level?Number(high)+(gear===0?2:0):0);
 };
}

export function bindInstruments(id:VehicleId,body:T.Group,steering:T.Group):Update{
 if(id==='saveiro')return saveiroInstruments(body);
 if(id==='tiger660')return tigerSportInstruments(body);
 if(id==='urban')return mlInstruments(steering);
 if(id==='cub')return cubInstruments(steering);
 if(id==='pop')return popInstruments(body);
 if((id==='ktm450'||id==='yz450f'||id==='crf450r'))return ()=>{};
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
