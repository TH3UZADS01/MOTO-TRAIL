import * as T from 'three';

// Sections in unscaled rider metres, from bottom to top. The front of the
// rider is +Z. Each section belongs to a single articulated piece of clothing.
type Section = [height:number, halfWidth:number, back:number, front:number, offsetX?:number];
type Point = [number,number,number];

export function surface(){
 const positions:number[]=[],colors:number[]=[];
 const palette=new Map<number,T.Color>();
 function triangle(a:Point,b:Point,c:Point,hex:number){
  let tint=palette.get(hex);
  if(!tint){tint=new T.Color(hex);palette.set(hex,tint)}
  positions.push(...a,...b,...c);
  for(let i=0;i<3;i++)colors.push(tint.r,tint.g,tint.b);
 }
 function loft(rows:Section[],sides:number,paint:(band:number,side:number)=>number,
  shape?:(point:Point,row:number,angle:number)=>void){
  const rings=rows.map(([y,width,back,front,x=0],row)=>
   Array.from({length:sides},(_,i)=>{
    const angle=(i+.5)*2*Math.PI/sides;
    const p:Point=[x+width*Math.sin(angle),y,(front+back+(front-back)*Math.cos(angle))/2];
    shape?.(p,row,angle);
    return p;
   }));
  for(let k=0;k<rings.length-1;k++){
   const lower=rings[k],upper=rings[k+1];
   for(let i=0;i<sides;i++){
    const next=(i+1)%sides,color=paint(k,Math.min(next,sides-next));
    triangle(lower[i],lower[next],upper[next],color);
    triangle(lower[i],upper[next],upper[i],color);
   }
  }
  for(const k of [0,rings.length-1]){
   const [y,,back,front,x=0]=rows[k],ring=rings[k];
   const center:Point=[x,y,(front+back)/2];
   for(let i=0;i<sides;i++){
    const a=ring[i],b=ring[(i+1)%sides];
    triangle(center,k?a:b,k?b:a,paint(k?k-1:0,0));
   }
  }
 }
 function geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
 }
 return {loft,triangle,geometry};
}

export function fittedJacket(){
 const jacket=surface();
 // Shaped front panels follow the bust. The narrow centre strip is the zip.
 const fullness=[0,0,0,0,.006,.023,.039,.042,.033,.021,.012,0,0,0,0];
 jacket.loft([
  [-.226,.156,-.115,.105],[-.202,.145,-.106,.101],[-.171,.129,-.094,.096],
  [-.126,.113,-.084,.092],[-.083,.115,-.088,.096],[-.041,.128,-.096,.109],
  [-.004,.149,-.105,.136],[.034,.161,-.111,.146],[.077,.165,-.114,.136],
  [.120,.171,-.112,.121],[.133,.174,-.109,.116],[.165,.177,-.098,.103],
  [.203,.137,-.081,.084],[.219,.078,-.066,.066],[.253,.068,-.062,.062],
 ],24,(band,side)=>{
  if(side===0)return 0xd4c29b;
  if(band===0||band===13)return 0x25373a;
  if(band===9)return 0xe99044;
  if(band===10)return 0xf7e7c7;
  if(band>=11)return 0x334746;
  if(Math.abs(side-6)<=(band<5?1:2))return 0x263d3c;
  return 0x507767;
 },(p,row,angle)=>{
  const front=Math.cos(angle),side=Math.abs(Math.sin(angle));
  if(front>0){
   p[2]+=fullness[row]*Math.sin(side*Math.PI)*front;
   if(side<.14)p[0]=Math.sign(p[0])*.005;
  }
  // Sweep the reflective yoke up from the middle of the back to the sleeves.
  if(row>=8&&row<=11)p[1]-=(1-side)*.041*(front<0?1:.45);
 });
 return jacket.geometry();
}

// Let the fabric read as a continuous surface across the overlapping hip
// and leg meshes. Keep the original facets farther down the leg.
function trouserNormals(g:T.BufferGeometry,waist:boolean){
 const {position,normal}=g.attributes;
 const n=new T.Vector3(),out=new T.Vector3();
 for(let i=0;i<position.count;i++){
  const y=position.getY(i);
  const weight=waist?.86:1-T.MathUtils.smoothstep(y,-.43,-.12);
  if(!weight)continue;
  n.fromBufferAttribute(normal,i);
  out.set(position.getX(i)*(waist?.62:1),0,position.getZ(i));
  if(out.lengthSq()<1e-6)continue;
  n.lerp(out.normalize(),weight).normalize();
  normal.setXYZ(i,n.x,n.y,n.z);
 }
 return g;
}

export function ridingJeans(fitted=true){
 const jeans=surface();
 // Extra half steps round the fitted seat without moving the waistband or seams.
 const bands=[0,1,1.5,2,2.5,3,3.5,4,4.5,5,6,7];
 const centreInset=[.013,.027,.032,.033,.032,.028,.022,.014,.006,0,0,0];
 jeans.loft(fitted?[
  [-.124,.067,-.052,.048],[-.105,.129,-.122,.082],[-.094,.152,-.149,.096],
  [-.081,.17,-.165,.106],[-.066,.183,-.174,.112],[-.05,.191,-.177,.114],
  [-.032,.19,-.174,.113],[-.013,.185,-.165,.111],[.002,.178,-.152,.109],
  [.016,.17,-.137,.107],
  [.041,.154,-.114,.102],[.066,.139,-.098,.091],
 ]:[
  [-.121,.079,-.038,.046],[-.088,.137,-.081,.079],[-.058,.171,-.109,.098],
  [-.021,.189,-.122,.113],[.014,.18,-.12,.11],[.034,.156,-.102,.098],
  [.044,.145,-.096,.093],[.064,.134,-.088,.086],
 ],24,(index,side)=>{
  const band=fitted?Math.floor(bands[index]):index;
  if(band===6)return side===0?0xc4b8a3:0x684430;
  if(side===6)return 0x2a3b50;
  if(band===5||(side===9&&band>=2))return 0x49617a;
  return 0x364c62;
 },(p,index,angle)=>{
  const row=fitted?bands[index]:index;
  const side=Math.abs(Math.sin(angle));
  // Tuck the lower rings into the thighs instead of cutting across both legs.
  if(row<4)p[1]-=(.055-row*.014)*side*side*(fitted?Math.min(1,row*.7):1);
  if(!fitted){p[0]*=.97;p[2]*=.94;return}
  if(Math.cos(angle)>=0)return;
  p[2]+=centreInset[index]*Math.exp(-16*side*side);
 });
 return trouserNormals(jeans.geometry(),true);
}

// Normalised to the upper leg mesh. Taper to the existing knee hinge so
// the trouser legs follow the pegs, strides and mounting arc without stretching.
export function jeansLeg(fitted=true,side=1){
 const leg=surface();
 // Offset each wider section outwards by its added radius to keep the inseam fixed.
 leg.loft(fitted?[
  [-.59,.64,-.75,.75],[-.52,1.14,-1.34,1.55],[-.43,1.43,-1.55,2.13,.09*side],
  [-.32,1.48,-1.55,2.1,.13*side],[-.17,1.36,-1.43,1.89,.11*side],[.16,1.04,-1.1,1.26,.02*side],
  [.36,.9,-.92,.92],[.49,.87,-.86,.86],[.53,.64,-.67,.67],
 ]:[
  [-.59,.62,-.73,.73],[-.52,1.16,-1.33,1.33],[-.43,1.4,-1.65,1.65],
  [-.32,1.39,-1.58,1.58],[-.17,1.25,-1.35,1.35],[.16,1.02,-1.06,1.06],[.36,.86,-.84,.84],
  [.49,.83,-.79,.79],[.53,.58,-.57,.57],
 ],16,(band,side)=>band===7?0x304459:side===4?0x405873:0x364c62);
 return trouserNormals(leg.geometry(),false);
}

export function fittedCalf(){
 const calf=surface();
 calf.loft([
  [-.54,.7,-.72,.72],[-.49,1.03,-1.04,1.04],[-.39,1.02,-1.04,1.04],
  [-.26,1.22,-1.23,1.23],[-.16,1.26,-1.27,1.27],[.01,1.14,-1.16,1.16],
  [.24,.84,-.88,.88],[.42,.75,-.76,.76],[.51,.77,-.79,.79],
 ],16,(_,side)=>side===4?0x405873:0x364c62);
 return calf.geometry();
}

// Keep the original open shell and chin strap. The traveller asset has
// separate colour slots for skin, eyes, brow/trim and mouth.
export function openFace(x:number,y:number,z:number,slot:number):Point {
 const side=Math.abs(x);
 if(slot===0){
  if(side<.1&&z>.92)z-=.016;
  x*=1-.21*T.MathUtils.smoothstep(-y,.33,.91);
  if(y<-.9)y+=.056;
 }else if(slot===1){
  y=(y+.055)*1.52-.101+.07*(side-.32);
  z+=.027;
 }else if(slot===2&&y>0&&y<.09){
  y=.026+(y-.04)*.68+.045*(side-.32);
  z+=.018;
 }else if(slot===3){
  x*=1.24;y=(y+.54)*1.45-.55;z+=.042;
 }
 return [x,y,z];
}

const chestnut=[0x502919,0x703823,0x8c4828,0x5e2f1d,0xa35a31,0x74391f,0x482418];
// Sweep the roots from under the rear helmet rim down behind the ears.
// Both hairstyles share the head origin so tying the hair never moves the hairline.
function hairRoots(hair:ReturnType<typeof surface>){
 hair.loft([
  [-.14,.062,-.129,-.045],[-.116,.086,-.128,-.014],
  [-.093,.101,-.122,.055],[-.068,.108,-.128,.116],
  [-.046,.111,-.131,.126],[-.022,.107,-.121,.118]
 ],24,(_,s)=>chestnut[s%chestnut.length],(p,row,a)=>{
  if(p[2]>0){p[0]*=.84;p[2]*=.15}
  p[1]+=.009*Math.sin(a)**2*(1-row/5);
 });
}
export function napeHair(){
 const hair=surface();
 hairRoots(hair);
 hair.loft([
  [-.151,.047,-.152,-.054],[-.124,.085,-.170,-.032],
  [-.095,.104,-.149,.002],[-.055,.098,-.104,-.004],
 ],16,(_,side)=>chestnut[side%chestnut.length]);
 return hair.geometry();
}

export function ponytail(){
 const hair=surface();
 // A swept central lock and two shorter tapered locks share one draw call.
 hair.loft([
  [-.363,.007,-.064,-.055,.033],[-.321,.032,-.085,-.032,.015],
  [-.262,.047,-.107,-.020,-.006],[-.179,.058,-.124,-.022,-.008],
  [-.094,.060,-.119,-.012],[-.046,.048,-.086,.002],[-.022,.030,-.046,.017],
 ],12,(_,side)=>chestnut[side]);
 for(const side of [-1,1]){
  hair.loft([
   [-.303+side*.021,.004,-.050,-.045,side*.046],[-.221,.023,-.094,-.037,side*.048],
   [-.140,.027,-.117,-.031,side*.045],[-.083,.028,-.099,-.019,side*.036],
   [-.025,.014,-.041,.002,side*.017],
  ],8,(_,i)=>chestnut[i+1]);
 }
 hair.loft([[-.041,.043,-.066,.009],[-.014,.039,-.049,.024],[.014,.031,-.026,.029]],
  12,band=>band===0?0xeb8d42:0x41241b);
 return hair.geometry();
}

// Locks share a pivot at the base of the neck. Keep the lengths on the
// shoulders when the rider turns her head, with the roots under the helmet.
export function looseHair(overShoulders:boolean){
 const hair=surface();
 if(overShoulders){
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const offset=(i-1)*.032;
   // Centres run from the tips up the chest, then over the shoulder to the nape.
   const path=[
    [.104,-.319+.041*Math.abs(i-1)+.012*side,.276,.002,0],
    [.095,-.257+.023*Math.abs(i-1),.288,.014,0],
    [.104,-.216,.293,.021,0],[.108,-.17,.278,.024,0],
    [.116,-.088,.239,.029,.42],[.113,-.031,.198,.03,.91],
    [.107,-.008,.124,.031,1.34],[.09,-.01,.058,.029,1.7],
    [.067,-.015,.006,.026,2],[.038,-.027,-.025,.013,2.1]
   ];
   hair.loft(path.map(([x,y,z,r])=>[y,r,z-r*.69,z+r*.69,side*(x+offset)]),10,
    (_,s)=>chestnut[(i*2+(s===1?1:0))%chestnut.length],(p,row)=>{
     const z=p[2]-path[row][2],a=path[row][4];
     p[1]+=z*Math.sin(a);
     p[2]=path[row][2]+z*Math.cos(a)-offset*.44;
    });
  }
 }else{
  for(let i=-4;i<=4;i++){
   const edge=Math.abs(i)/4,x=i*.029;
   const wave=Math.sin(i*2);
   hair.loft([
    [-.416+.11*edge+.023*wave,.003,-.112,-.104,x+.019*wave],
    [-.352+.082*edge,.017,-.123,-.091,x+.01*wave],
    [-.271+.045*edge,.025,-.124,-.069,x-.012*wave],
    [-.19,.027,-.109,-.055,x*1.08],
    [-.114,.029,-.095,-.036,x],
    [-.05,.027,-.075,-.009,x*.83],
    [.008,.019,-.044,.014,x*.59]
   ],10,(_,s)=>chestnut[(i+7+(s===4?1:0))%chestnut.length],
    (p,row)=>{p[2]+=.045*edge*edge+.006*Math.sin(row+i)});
  }
 }
 return hair.geometry();
}

// Gather the hair at the nape, with a narrow elastic around the folded lock.
export function tiedBun(){
 const hair=surface();
 hairRoots(hair);
 hair.loft([
  [-.152,.028,-.123,-.075],[-.137,.064,-.151,-.052],
  [-.109,.087,-.138,-.034],[-.087,.078,-.114,-.043],
 ],16,(_,side)=>chestnut[side%chestnut.length]);
 hair.loft([
  [-.147,.019,-.172,-.129],[-.139,.044,-.187,-.119],
  [-.122,.055,-.200,-.114],[-.117,.056,-.201,-.113],
  [-.107,.056,-.201,-.113],[-.102,.055,-.200,-.114],
  [-.084,.046,-.191,-.117],[-.074,.025,-.174,-.131],
 ],20,(band,side)=>band===3?0x241918:chestnut[side%chestnut.length],
  (p,row,a)=>{p[1]+=p[0]*.16;p[0]+=.006*Math.sin(a*2+row*.5)});
 return hair.geometry();
}
