import * as T from 'three';

// Normalised to the rider's head. +Z is forward, +Y is up.
type Point = [number,number,number];
const shell=0x8d9294, ridge=0xb1b6b5, graphite=0x383d42, rubber=0x171a1e,
      vent=0x090d10, lime=0xd3ed38, glass=0x19242c;

export function trailHelmetGeometry(){
 const vertices:number[]=[],colors:number[]=[];
 const color=new T.Color();
 function tri(a:Point,b:Point,c:Point,ink:number){
  vertices.push(...a,...b,...c);
  color.setHex(ink);
  for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
 }
 function quad(a:Point,b:Point,c:Point,d:Point,ink:number){
  tri(a,b,c,ink);tri(a,c,d,ink);
 }
 // The chin sweeps down and forward. Recess the eye port inside the
 // cheek rails and lip of the brow, leaving an actual step on each side.
 const profile=[
  // height, width, rear, nose, forward drop
  [-.63,.79,-.81,1.46,.38],[-.56,.88,-.91,1.55,.39],
  [-.34,.98,-1,1.61,.31],[-.19,1,-1.025,1.65,.22],
  [-.105,1.01,-1.04,1.55,.19],[.05,1.02,-1.05,1.08,0],
  [.32,1.01,-1.03,1.08,0],[.44,.99,-1,1.11,0],
  [.56,.95,-.96,1.05,0],[.74,.82,-.86,.9,0],
  [.91,.61,-.69,.63,0],[1.015,.34,-.43,.31,0],[1.05,.12,-.21,.09,0]
 ];
 const steps=48,edge=9;
 function ring(k:number,j:number):Point{
  const [y,r,back,nose,drop]=profile[k],angle=j*2*Math.PI/steps;
  const sin=Math.sin(angle),cos=Math.cos(angle),front=Math.max(0,cos);
  const chin=k<=4;
  const z=cos<0?-back*cos:nose*cos*(chin?1-.29*sin*sin:1);
  const lip=k===4?.15*Math.pow(front,48):k===3?.075*Math.pow(front,48):0;
  return [r*sin,y-drop*front-(chin?.035*k*Math.sin(Math.abs(angle)*2)*front*front:0)+lip,z];
 }
 function inset(k:number,j:number):Point{
  const [x,y,z]=ring(k,j);
  return [x*.93,y+(k===4?.052:k===7?-.06:0),z*(k===4?.61:.91)];
 }
 for(let j=-steps/2;j<steps/2;j++){
  const side=Math.abs(j+.5);
  for(let k=0;k<profile.length-1;k++){
   const port=k>=4&&k<7&&side<edge;
   const point=port?inset:ring;
   let ink=shell;
   if(k===0||k===3||k===7)ink=rubber;
   if(k===2)ink=graphite;
   if(port)ink=k===5?glass:vent;
   if(side>=edge && side<edge+2 && k>=4 && k<7)ink=rubber;
   if(side>=12 && side<21 && k>=3 && k<=6){
    const offset=side-12-(k-3)*1.55;
    ink=offset>=0&&offset<3?lime:offset>=-1&&offset<4?graphite:shell;
   }
   quad(point(k,j),point(k,j+1),point(k+1,j+1),point(k+1,j),ink);
  }
  if(side<edge)for(const k of [4,7]){
   quad(ring(k,j),ring(k,j+1),inset(k,j+1),inset(k,j),rubber);
  }
  tri([0,1.054,-.06],ring(12,j),ring(12,j+1),shell);
  tri([0,-.63,0],ring(0,j+1),ring(0,j),rubber);
 }
 for(const sign of [-1,1]){
  const j=sign*edge;
  for(let k=4;k<7;k++)quad(ring(k,j),inset(k,j),inset(k+1,j),ring(k+1,j),rubber);
  // Twin triangular chin vents with a raised centre rib and louvers.
  const a:Point=[sign*.026,-.32,1.687],b:Point=[sign*.356,-.53,1.54],c:Point=[sign*.06,-.843,1.603];
  tri(a,b,c,vent);
  const bridge=(p:Point):Point=>[p[0],p[1],p[2]-.15];
  quad(a,b,bridge(b),bridge(a),graphite);
  quad(b,c,bridge(c),bridge(b),rubber);
  quad(c,a,[0,-.31,1.7],[0,-.85,1.616],graphite);
  const between=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t+.012];
  for(const t of [.28,.54,.78])quad(between(a,c,t),between(b,c,t),between(b,c,t+.055),between(a,c,t+.055),graphite);
  for(let n=4;n<7;n++){
   const cheek=(k:number,i:number):Point=>{
    const [x,y,z]=ring(k,sign*i);
    return [x*1.009,y,z*1.009];
   };
   quad(cheek(2,n),cheek(2,n+1),cheek(3,n+1),cheek(3,n),vent);
  }

  // Sculpted peak. The centre spine runs from the crown into the
  // leading edge, with an open slot in each wing and a folded rim.
  const sections=[
   // forward, half-width, centre height, fall to edge, swept-back tip
   [.16,.31,1.08,.035,0],[.73,.53,.92,.105,.03],
   [1.11,.84,.81,.20,.09],[1.53,.94,.81,.28,.17],
   [1.85,.88,.76,.28,.24],[1.98,.77,.71,.25,.21]
  ];
  const bands=[0,.22,.5,.79,1];
  function peak(row:number,col:number,lower=false):Point{
   const [z,width,y,fall,sweep]=sections[row],u=bands[col];
   return [sign*width*u,y-fall*u*u-(lower?.048:0),z-sweep*u];
  }
  function rim(i:number,j:number,k:number,l:number,ink:number){
   quad(peak(i,j),peak(k,l),peak(k,l,true),peak(i,j,true),ink);
  }
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
   if(i===3&&j===2){
    rim(i,j,i+1,j,graphite);rim(i,j+1,i+1,j+1,graphite);
    rim(i,j,i,j+1,graphite);rim(i+1,j,i+1,j+1,graphite);
    continue;
   }
   for(const under of [false,true])quad(peak(i,j,under),peak(i+1,j,under),peak(i+1,j+1,under),peak(i,j+1,under),
    under?graphite:j===0&&i===3?lime:j===0||j===3?ridge:shell);
   if(j===3)rim(i,4,i+1,4,graphite);
   if(i===4)rim(5,j,5,j+1,rubber);
  }
  const pivot:Point=[sign*1.05,.43,.09];
  const upper:Point=[sign*.94,.68,.37],lower:Point=[sign*1.01,.37,.56];
  quad(pivot,upper,peak(2,4),lower,shell);
  quad(upper,peak(1,3),peak(2,3),peak(2,4),ridge);
  quad(lower,peak(2,4),peak(3,4),[sign*.94,.45,1.01],graphite);
  rim(0,0,0,1,graphite);rim(0,1,0,2,graphite);rim(0,2,0,3,graphite);rim(0,3,0,4,graphite);
  for(let i=0;i<12;i++){
   const bolt=(n:number,r:number):Point=>[sign*1.065,.47+r*Math.cos(n*Math.PI/6),.21+r*Math.sin(n*Math.PI/6)];
   quad(bolt(i,.094),bolt(i+1,.094),bolt(i+1,.052),bolt(i,.052),rubber);
   tri(bolt(i,0),bolt(i,.052),bolt(i+1,.052),graphite);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 return geometry;
}
