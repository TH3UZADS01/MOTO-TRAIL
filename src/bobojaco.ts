import * as T from 'three';

// Rings run from hem to collar, with a narrow valley between padded panels.
export function quilted(piece:'torso'|'upperArm'|'forearm'|'hood',base:number,trim:number){
 const torso=piece==='torso',hood=piece==='hood';
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 const fabric=new T.Color(base),zip=new T.Color(trim);
 const segments=torso?40:hood?32:16;
 let row=0;
 function ring(y:number,w:number,d:number,z:number,light:number,fold=0){
  for(let i=0;i<segments;i++){
   const a=i*Math.PI*2/segments,c=Math.cos(a),s=Math.sin(a);
   const seam=torso&&i===0;
   const ripple=fold*Math.sin(5*a+y*13);
   positions.push(w*s*(1+ripple),y+fold*d*Math.cos(3*a),z+d*c*(1+ripple)-(seam?.005:0));
   const color=seam?zip:fabric;
   const shade=seam?1:light;
   colors.push(color.r*shade,color.g*shade,color.b*shade);
   if(row){
    const b=row*segments+i,n=row*segments+(i+1)%segments;
    indices.push(b-segments,n-segments,b,b,n-segments,n);
   }
  }
  row++;
 }
 if(hood){
  // Folded hood with a rolled edge and recessed lining, pivoting at the collar.
  ring(-.228,0,0,-.105,.45);
  ring(-.214,.072,.044,-.106,.68);
  ring(-.168,.124,.071,-.09,1,.055);
  ring(-.127,.135,.073,-.083,.82,.045);
  ring(-.117,.13,.068,-.081,.42);
  ring(-.091,.154,.082,-.071,1,.05);
  ring(-.042,.17,.091,-.057,.93,.045);
  ring(-.013,.164,.088,-.05,1.23,.06);
  ring(.004,.15,.077,-.047,.91,.05);
  ring(-.009,.127,.059,-.046,.46);
  ring(-.08,.095,.038,-.066,.23);
  ring(-.16,0,0,-.09,.16);
 }else{
  const bands=torso?8:4;
  const half=torso?.245:.52;
  const radii=(t:number)=>{
   if(torso){
    const shoulder=T.MathUtils.smoothstep(t,.84,1);
    return [.163+.028*t-.098*shoulder,.122+.016*t-.056*shoulder];
   }
   const r=piece==='upperArm'?1.26-.13*t:1.17-.29*t;
   return [r,r];
  };
  ring(-half,0,0,0,.45);
  for(let j=0;j<bands;j++)for(const u of [0,.13,.48,.85]){
   const t=(j+u)/bands,[x,z]=radii(t);
   const puff=Math.pow(Math.sin(u*Math.PI),.64);
   ring((2*t-1)*half,x*(1+.115*puff),z*(1+.15*puff),0,u===.48?1:.49+.61*puff,.014*puff);
  }
  const [x,z]=radii(1);
  ring(half,x,z,0,.5);
  ring(half,0,0,0,.45);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(indices);
 g.computeVertexNormals();
 return g;
}
