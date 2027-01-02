import * as T from 'three';
import {dateLabel} from './finance';

// The fixed binnacle combines a segmented monochrome LCD and a colour TFT.
export function tigerSportInstruments(body:T.Group){
 const screen=body.getObjectByName('Body_Display') as T.Mesh;
 const material=new T.MeshBasicMaterial({color:0x06090c,toneMapped:false,side:T.DoubleSide});
 screen.material=material;
 screen.name='Instrument';
 let ctx:CanvasRenderingContext2D|undefined,last='';
 return (level:number,speed:number,rpm=0,gear=0,high=false,_km=0,reserve=false,fuel=1,hour=12,day=0,headlightOn=high)=>{
  if(!level||typeof document==='undefined'){material.color.setHex(0x05070a);return}
  material.color.setScalar(level);
  const kmh=Math.round(Math.abs(speed)*3.6),rev=Math.round(rpm/250);
  const bars=Math.ceil(T.MathUtils.clamp(fuel,0,1)*8),minutes=Math.floor(hour*60);
  const key=[kmh,rev,gear,headlightOn,high,reserve,bars,minutes,day].join('/');
  if(key===last)return;
  if(!ctx){
   const canvas=document.createElement('canvas');
   canvas.width=640;canvas.height=500;
   ctx=canvas.getContext('2d')!;
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   material.map=map;material.needsUpdate=true;
   material.addEventListener('dispose',()=>map.dispose());
  }
  last=key;
  const c=ctx,white='#f2fcff',lime='#a3ff00',cyan='#30c9ff';
  c.resetTransform();c.fillStyle='#030508';c.fillRect(0,0,640,500);
  c.setTransform(.92,0,0,.94,25.6,16);
  c.textAlign='center';c.textBaseline='middle';
  function label(value:string,x:number,y:number,size:number,color=white){
   c.font='bold '+size+'px Arial';c.fillStyle=color;c.fillText(value,x,y);
  }
  function line(x:number,y:number,X:number,Y:number,color='#50606b',width=2){
   c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
  }
  const angle=(i:number)=>Math.PI*(1.065+.87*i/12);
  for(let i=0;i<=12;i++){
   const a=angle(i);
   label(String(i),320+250*Math.cos(a),283+250*Math.sin(a),22,i===12?'#ff5741':white);
   if(i===12)break;
   c.beginPath();c.arc(320,283,232,a+.012,angle(i+1)-.012);
   c.strokeStyle=white;c.lineWidth=3;c.stroke();
  }
  for(let i=0;i<48;i++){
   const a=angle(i/4);
   c.beginPath();c.arc(320,283,213,a+.004,angle((i+1)/4)-.004);
   c.strokeStyle=i>=rev?'#152029':i>=44?'#ff4535':white;c.lineWidth=23;c.stroke();
  }
  label('RPM × 1000',143,245,13);
  label('E',233,115,16);label('F',407,115,16);
  for(let i=0;i<8;i++){
   c.fillStyle=i>=bars?'#233039':reserve?'#ffaa16':white;
   c.fillRect(249+18*i,101,14,25);
  }
  // Seven-segment speed readout, right aligned to the units.
  const digits=String(kmh);
  for(let i=0;i<digits.length;i++){
   const x=380-(digits.length-i)*57;
   const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'][Number(digits[i])];
   c.save();c.translate(x,144);c.transform(1,0,-.07,1,0,0);
   for(const [j,[X,Y,w,h]] of [[5,0,37,8],[39,5,8,34],[39,44,8,34],[5,75,37,8],[0,44,8,34],[0,5,8,34],[5,37,37,8]].entries()){
    c.fillStyle=segments.includes('abcdefg'[j])?white:'#0c1115';c.fillRect(X,Y,w,h);
   }
   c.restore();
  }
  label('km/h',426,211,25);
  for(const sign of [-1,1]){
   for(const y of [275,333,389])line(320+sign*149,y,320+sign*185,y,'#65747e',1);
  }
  line(205,254,435,254);line(214,432,426,432);
  label(String(gear||'N'),320,309,102,gear?white:lime);
  const pad=(n:number)=>String(n).padStart(2,'0');
  label(pad(Math.floor(minutes/60)%24)+':'+pad(minutes%60),320,374,36);
  label(dateLabel(day),320,411,28,cyan);
  label('TRIUMPH',320,457,20,'#81909c');
  function lamp(x:number,y:number,text:string,on:boolean,color:string){
   c.beginPath();c.arc(x,y,21,0,Math.PI*2);c.fillStyle=on?color:'#101519';
   c.shadowBlur=on?13:0;c.shadowColor=color;c.fill();c.shadowBlur=0;
   c.strokeStyle=on?white:'#273039';c.lineWidth=2;c.stroke();
   if(!on)return;
   const symbol=symbols[text];
   if(symbol){
    c.save();c.translate(x,y);c.strokeStyle='#160f08';c.lineWidth=2.4;c.stroke(new Path2D(symbol));c.restore();
   }else label(text,x,y,text.length>1?15:30,'#080b0e');
  }
  lamp(94,282,'FUEL',reserve,'#ffaa16');lamp(106,334,'FI',!rpm,'#ffab19');
  lamp(134,382,'OIL',!rpm,'#ff4741');lamp(546,282,high?'HI':'LO',headlightOn,high?'#378fff':'#63ed79');
  lamp(534,334,'ABS',kmh<5,'#ffb214');lamp(506,382,'N',!gear,lime);
  material.map!.needsUpdate=true;
 };
}

const symbols:Record<string,string>={
 FI:'M-11 -5H-6L-4 -9H5L7 -5H11V6H7L4 9H-4L-8 5H-11Z M-15 -4V5 M-4 -13H5 M0 -13V-9 M12 -2L16 -5V5L12 2',
 OIL:'M-14 -5H3L5 -2L14 -6L5 6H-9Z M-8 -10H0 M-4 -10V-5 M13 2L11 7L14 8L15 6Z',
 FUEL:'M-12 11H6 M-9 11V-11H3V11 M-9 -2H3 M3 1H6V6Q6 11 11 8V-5L6 -10 M8 -8V-4H11',
 HI:'M1 -10Q-3 0 1 10C17 10 17 -10 1 -10Z M-4 -7H-14 M-5 0H-15 M-4 7H-14',
 LO:'M1 -10Q-3 0 1 10C17 10 17 -10 1 -10Z M-4 -9L-14 -5 M-5 -2L-15 2 M-4 5L-14 9'
};
