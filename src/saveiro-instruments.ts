import * as T from 'three';

// The two faces lean back with the cluster. Only needles move each frame.
export function saveiroInstruments(body:T.Group){
 const panel=new T.Group();panel.name='Instrumentos Saveiro';
 panel.position.set(.334,.925,.784);panel.rotation.set(.47,Math.PI,0);
 body.add(panel);
 const faces:T.MeshBasicMaterial[]=[];
 function face(name:string,x:number,y:number,width:number,height:number,w:number,h:number){
  const material=new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false});
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material);
  mesh.position.set(x,y,0);mesh.name=name;mesh.renderOrder=2;panel.add(mesh);faces.push(material);
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  material.map=map;
  return canvas.getContext('2d')!;
 }
 function gauge(x:number,max:number,step:number,label:string){
  const ctx=face(label,x,0,.108,.108,384,384);
  if(ctx){
   ctx.translate(192,192);ctx.fillStyle='#10141a';ctx.beginPath();ctx.arc(0,0,191,0,2*Math.PI);ctx.fill();
   ctx.strokeStyle='#818a93';ctx.lineWidth=5;ctx.stroke();ctx.textAlign='center';ctx.textBaseline='middle';
   for(let i=0;i<=max*5/step;i++){
    const value=i*step/5,a=(135+270*value/max)*Math.PI/180;
    const major=i%5===0,red=max===8&&value>=6.5;
    ctx.fillStyle=red?'#ff5138':'#fafbff';
    ctx.save();ctx.rotate(a);ctx.fillRect(major?146:162,-2,major?32:16,major?6:3);ctx.restore();
    if(major){ctx.font=max===8?'bold 29px Arial':'bold 24px Arial';ctx.fillText(String(value),117*Math.cos(a),117*Math.sin(a))}
   }
   ctx.fillStyle='#d9e3eb';ctx.font='bold 20px Arial';ctx.fillText(label,0,74);
  }
  const needle=new T.Group();needle.position.set(x,0,.001);panel.add(needle);
  const red=new T.MeshBasicMaterial({color:0xff361f,toneMapped:false,transparent:true});
  const hand=new T.Mesh(new T.PlaneGeometry(.049,.0023),red);
  hand.position.x=.019;hand.renderOrder=3;needle.add(hand);
  const cap=new T.Mesh(new T.CircleGeometry(.006,20),new T.MeshBasicMaterial({color:0x636971,transparent:true}));
  cap.position.z=.0005;cap.renderOrder=4;needle.add(cap);
  return (v:number,power:number)=>{
   needle.rotation.z=-Math.PI*(.75+1.5*T.MathUtils.clamp(v/max,0,1));
   red.color.setHex(0xff361f).multiplyScalar(power?1:.35);
  };
 }
 const tach=gauge(-.0875,8,1,'× 1000'),speedo=gauge(.0875,240,20,'km/h');
 const ctx=face('Computador de bordo',0,.015,.052,.078,240,360);
 let last='';
 return (power:number,speed:number,rpm=0,gear=0,high=false,km=0,reserve=false,fuel=0)=>{
  const v=Math.round(Math.abs(speed)*3.6),bars=Math.ceil(T.MathUtils.clamp(fuel,0,1)*10);
  tach(power?rpm/1000:0,power);speedo(power?v:0,power);
  for(const m of faces)m.color.setScalar(.24+.76*power);
  const key=[power,v,gear,high,Math.floor(km),reserve,bars].join('/');
  if(!ctx||key===last)return;
  last=key;ctx.fillStyle='#070f16';ctx.fillRect(0,0,240,360);
  if(power){
   ctx.fillStyle='#e2f5ff';ctx.textAlign='center';ctx.font='bold 94px Arial';ctx.fillText(String(v),120,93);
   ctx.font='bold 30px Arial';ctx.fillText('km/h',120,130);
   ctx.font='bold 68px Arial';ctx.fillText(gear===-1?'R':gear?String(gear):'N',120,205);
   if(high){ctx.fillStyle='#49baff';ctx.font='bold 27px Arial';ctx.fillText('D',40,191);for(let i=0;i<3;i++)ctx.fillRect(11,172+i*7,16,3)}
   for(let i=0;i<10;i++){
    ctx.fillStyle=i>=bars?'#253643':reserve?'#ffac32':'#deefff';
    ctx.fillRect(16+i*21,238,16,32);
   }
   ctx.fillStyle='#deefff';ctx.font='bold 32px monospace';ctx.fillText(Math.floor(km)+' km',120,326);
  }
  faces[2].map!.needsUpdate=true;
 };
}
