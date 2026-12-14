import * as T from 'three';

// Millimetres relative to the ankle, facing +Z. Batch skin, foam and
// strap into one mesh so the whole slide follows the existing foot joint.
export function cloudSlide(hex:number,side:number,skinColor:number){
 const xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
 const foam=new T.Color(hex),skin=new T.Color(skinColor);
 const ink=new T.Color(foam.getHSL({h:0,s:0,l:0}).l>.35?0x17191d:0xf5f6fa);
 function vertex(x:number,y:number,z:number,c:T.Color,shade=1){
  xyz.push(x/55,y/40,z/90);
  rgb.push(c.r*shade,c.g*shade,c.b*shade);
 }
 function grid(rows:number,cols:number,point:(i:number,j:number)=>void,closed=true){
  const start=xyz.length/3;
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
   point(i,j);
   if(i===0||(!closed&&j===cols-1))continue;
   const a=start+i*cols+j,b=start+i*cols+(j+1)%cols;
   indices.push(a-cols,b-cols,a,a,b-cols,b);
  }
 }
 // Rolled outsole, raised perimeter and recessed footbed.
 const sole=[
  [-40,0,.45],[-40,.87,.58],[-37,.96,.72],[-31,1,.86],
  [-13,1,1],[-6,.98,1],[-3,.93,1],[-5,.89,.84],[-10,.84,.78],[-10,0,.78]
 ];
 grid(sole.length,32,(i,j)=>{
  const [y,r,shade]=sole[i],a=j*Math.PI/16,s=Math.sin(a),c=Math.cos(a);
  const curve=(n:number)=>Math.sign(n)*Math.abs(n)**.78;
  vertex((61+5*c)*curve(s)*r,y+Math.max(0,c)**6*r*6,58+130*curve(c)*r,foam,shade);
 });
 // Heel, ankle and instep, tapering to five mirrored toes.
 const foot=[[-10,0,0,0],[-9,43,-56,138],[6,45,-57,145],[19,44,-51,122],
  [33,40,-43,79],[47,35,-35,42],[58,32,-32,31],[59,0,0,0]];
 grid(foot.length,20,(i,j)=>{
  const [y,w,back,front]=foot[i],a=j*Math.PI/10;
  const c=Math.cos(a),s=Math.sin(a);
  const broad=i<=3&&c>0;
  vertex(w*(broad?Math.sign(s)*Math.abs(s)**.52:s),y,
   (front+back+(front-back)*(broad?Math.sqrt(c):c))/2,skin);
 });
 for(let toe=0;toe<5;toe++){
  const radius=[13,10,9,8,7][toe];
  grid(6,10,(i,j)=>{
   const a=j*Math.PI/5,b=i*Math.PI/5,r=radius*Math.sin(b);
   vertex(side*([-31,-10,8,24,37][toe])+r*Math.sin(a),3-radius*.83*Math.cos(b),
    144-toe*3+20*Math.sin(b)*Math.cos(a),skin);
  });
 }
 // Sweep a padded arch over the instep. The two beads follow its edges.
 const band=[[0,-6],[0,0],[.025,2],[.06,2],[.09,0],[.91,0],[.94,2],[.975,2],[1,0],[1,-6],[0,-6]];
 function arch(a:number,t:number,pad:number,color:T.Color,shade=1){
  const h=Math.cos(a);
  vertex((58+2*t+pad)*Math.sin(a),-10+(75-29*t+pad)*h,31+98*t-10*h,color,shade);
 }
 grid(band.length,25,(i,j)=>{
  const [t,pad]=band[i];
  arch((.5-j/24)*Math.PI,t,pad,foam,pad<0?.68:1);
 },false);
 // Contrasting swept stripes follow the curvature of the strap.
 for(const t of [.36,.54])grid(2,13,(i,j)=>{
  const u=1-j/12;
  arch((u-.5)*1.26,t+.13*u+i*(.135-.09*u),1.4,ink);
 },false);
 const geometry=new T.BufferGeometry();
 geometry.name='Chinelo nuvem';
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 return geometry;
}
