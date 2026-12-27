import * as T from 'three';

export type HandLevers={clutchLever?:number;frontBrake?:number};

// Right hand, millimetres relative to the grip. The left hand mirrors local X.
// Each section is [x, y, z, half width, half thickness, bend in degrees].
type Section=[number,number,number,number,number,number];
function model(gloved:boolean){
 const closed:number[]=[],open:number[]=[],reach:number[]=[],pull:number[]=[],indices:number[]=[],shades:number[]=[];
 const nails:number[]=[],pads:number[]=[];
 function vertex(out:number[],section:Section,u:number,v:number){
  const [x,y,z,w,h,degrees]=section,a=degrees*Math.PI/180;
  out.push(x+w*u,y+h*v*Math.cos(a),z+h*v*Math.sin(a));
 }
 function loft(grip:Section[],relaxed:Section[],tones:number[],sides=10,palm=false,cover=grip,squeeze=grip){
  const start=closed.length/3;
  for(let j=0;j<grip.length;j++){
   const row=start+j*sides;
   for(let k=0;k<sides;k++){
    const a=k*2*Math.PI/sides;
    // A flatter back and palm than the oval sections of the fingers.
    const u=Math.cos(a),v=Math.sin(a)*(palm?1+.37*u*u:1);
    vertex(closed,grip[j],u,v);
    vertex(open,relaxed[j],u,v);
    vertex(reach,cover[j],u,v);
    vertex(pull,squeeze[j],u,v);
    shades.push(tones[j]*(v<-.25?.83:1));
    const i=row+k,next=row+(k+1)%sides;
    if(j)indices.push(i-sides,next-sides,i,next-sides,next,i);
    if(k>0&&k<sides-1){
     if(!j)indices.push(row,next,i);
     if(j===grip.length-1)indices.push(row,i,next);
    }
   }
  }
 }
 const extra=gloved?1.3:0;
 const palm:Section[]=[
  [0,0,-57,28,22,0],[0,1,-50,30,23,0],[0,3,-41,29,22,0],
  [1,8,-31,32,21,0],[1,16,-21,36,17,0],[0,23,-11,39,12,0],
  [0,26,0,40,10,0],[0,25,9,39,8,0],[0,23,15,35,5,0]
 ];
 const relaxed:Section[]=[
  ...palm.slice(0,3),[1,3,-29,32,21,0],[1,3,-16,36,19,0],[0,3,-3,39,16,0],
  [0,3,10,40,14,0],[0,2,22,39,11,0],[0,1,30,36,7,0]
 ];
 loft(palm,relaxed,[.78,.91,.93,1,1,1,1,.97,.8],16,true);
 if(gloved){
  const strap:Section[]=[[0,0,-56,30,24,0],[0,0,-54,32,26,0],[0,2,-43,32,25,0],[0,3,-41,30,23,0]];
  loft(strap,strap,[.4,.69,.65,.36],16,true);
  const tab:Section[]=[[0,24,-54,13,1,0],[0,26,-52,16,2,0],[0,26,-46,16,2,0],[0,25,-44,13,1,0]];
  loft(tab,tab,[.27,.42,.42,.22],8,true);
 }
 // Stagger the knuckles and taper the fingertips around the handlebar.
 for(const [x,r,length] of [[29,9.7,69],[9,10,76],[-11,9.3,70],[-29,8.1,55]]){
  const w=r+extra,short=(76-length)/21;
  const grip:Section[]=[
   [x*.91,25,-4,w*.69,6,0],[x,25,10,w,10+extra,18],
   [x,19,22,w*.94,w,45],[x,10,27,w*.91,w*.97,72],
   [x,3,28,w*.84,w*.86,90],[x,-5,27,w*.86,w*.88,110],
   [x,-14,23+short*2,w*.78,w*.82,133],[x,-20,15+short*5,w*.76,w*.79,150],
   [x,-23,7+short*10,w*.66,w*.67,165],[x,-23,4+short*10,w*.32,w*.36,170]
  ];
  const relaxed:Section[]=grip.map(([,,,width,height],j)=>{
   const t=j/9;
   return [x*(.94+.21*t),3-(18+short*6)*t*t,10+length*t,width,height,32*t];
  });
  // Only the index and middle fingers leave the grip. The first two rings
  // remain fixed to the knuckles while the fingertips hook over the lever.
  function leverPose(path:[number,number,number][]):Section[]{
   if(x<0)return grip;
   return grip.map((ring,j)=>{
    if(j<2)return ring;
    const [y,z,bend]=path[j-2];
    return [x,y,z-(76-length)*(j-1)/12,ring[3],ring[4],bend];
   });
  }
  const cover=leverPose([[25,22,4],[24,33,8],[22,44,14],[19,54,23],
   [14,63,39],[7,69,61],[0,71,84],[-4,71,97]]);
  const squeeze=leverPose([[25,22,9],[22,32,25],[16,41,48],[7,47,72],
   [-3,48,98],[-12,45,128],[-17,39,149],[-19,35,159]]);
  loft(grip,relaxed,gloved?[.72,1.24,.94,.72,.53,.93,.63,.92,.8,.56]:
   [.92,1.04,1,.98,.87,1,.93,1,1,.97],12,false,cover,squeeze);
  if(gloved){
   // Raised protectors, with a recessed dark edge along the knuckles.
   const start=shades.length;
   loft([[x*.87,34,-9,5,2,0],[x*.93,35,-4,8.7,3.5,0],
    [x,35,6,9,4,10],[x,33,13,7,3,25],[x,31,16,5,1,34]],
    [[x*.87,15,1,5,2,0],[x*.93,16,7,8.7,3.5,0],
     [x,15,17,9,4,7],[x,13,23,7,3,12],[x,11,26,5,1,16]],
    [.23,.64,.75,.52,.2],10,true);
   for(let i=start;i<shades.length;i++)pads.push(i);
  }else{
   // Nail bed on the outside of the distal phalanx.
   const last=shades.length-12;
   for(const row of [last-24,last-12])for(const k of [2,3,4])nails.push(row+k);
   // Blend the knuckles into the broad back of the hand.
   const knuckle=x*.92,drop=Math.abs(x)>20?2:0;
   loft([[knuckle*.8,30,-12,3,1,0],[knuckle*.93,32-drop,-4,6,2,0],
    [knuckle,33-drop,3,8,3.7,6],[x,31-drop,9,7,3,15],[x,27,15,5,2,26]],
    [[knuckle*.8,14,-5,3,1,0],[knuckle*.93,14-drop,6,6,2,0],
     [knuckle,14-drop,14,8,3.5,5],[x,11-drop,21,7,3,12],[x,8,28,5,2,17]],
    [.96,1,1.03,1,.95],8);
  }
 }
 // Oppose the fingers from the inside, passing behind and below the grip.
 const w=11+extra;
 const thumb:Section[]=[
  [18,16,-27,14,12,95],[28,8,-28,17,13,89],[34,-4,-27,15,w,72],
  [37,-16,-21,13,w,51],[38,-24,-12,w*.96,w*.9,26],
  [36,-27,-3,w*.84,w*.81,4],[35,-27,3,w*.45,w*.45,-6]
 ];
 const freeThumb:Section[]=[
  [21,2,-25,14,13,35],[32,-5,-17,14,13,38],[40,-11,-8,13,w,34],
  [46,-17,3,w,w,31],[49,-21,13,w*.91,w*.9,23],
  [50,-24,22,w*.84,w*.81,18],[50,-25,26,w*.45,w*.45,14]
 ];
 loft(thumb,freeThumb,[.94,1,.93,1,.85,1,.88],12);
 if(!gloved)for(const k of [2,3,4])nails.push(shades.length-24+k,shades.length-36+k);

 function surface(points:number[]){
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.scale(1/45,1/40,1/55);
  g.computeVertexNormals();
  return g;
 }
 const geometry=surface(closed),poses=[surface(open),surface(reach),surface(pull)];
 geometry.morphAttributes.position=poses.map(p=>p.attributes.position);
 geometry.morphAttributes.normal=poses.map(p=>p.attributes.normal);
 geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(shades.length*3),3));
 return {geometry,shades,nails,pads};
}

// Build both poses once. Riders own their GPU buffers and individual colours.
const templates=new Map<boolean,ReturnType<typeof model>>();
export function handGeometry(gloved=true,hex=0x684430){
 let template=templates.get(gloved);
 if(!template){template=model(gloved);templates.set(gloved,template)}
 const geometry=template.geometry.clone();
 const tint=new T.Color(hex),colors=geometry.attributes.color;
 template.shades.forEach((s,i)=>colors.setXYZ(i,tint.r*s,tint.g*s,tint.b*s));
 tint.lerp(new T.Color(gloved?0x212327:0xffd1bc),gloved?.8:.48);
 for(const i of template.pads){
  const s=template.shades[i];
  colors.setXYZ(i,tint.r*s,tint.g*s,tint.b*s);
 }
 for(const i of template.nails)colors.setXYZ(i,tint.r,tint.g,tint.b);
 return geometry;
}
