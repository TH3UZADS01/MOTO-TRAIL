import * as T from 'three';
import {surface} from './jet-helmet';
import {helmets} from './outfits';

// Normalized head space. Angle zero is the chin, ±pi is the nape.
export function stormHelmet(){
 const body=surface(),glass=surface(),lens=surface(),nose=surface();
 const {shell:white,decal:red}=helmets.storm;
 const black=0x121318,graphite=0x292b32,blue=0x184bae,trim=0x555763;
 const {sin,cos,PI}=Math, mix=T.MathUtils.lerp;
 // Use the same height profile for the shell, shield and recessed parts.
 function shaped(x:number,y:number,z:number){
  const taper=T.MathUtils.smoothstep(.22-y,0,.94);
  return new T.Vector3(x*(1-.19*taper),y,z);
 }
 function point(a:number,h:number,offset=0){
  const front=Math.max(0,cos(a)), chin=Math.max(0,-h);
  const radius=h>0?Math.sqrt(Math.max(0,1-(h/1.075)**2)):1-.19*h*h;
  return shaped(
   (1.072*radius+offset+.16*chin*front**3)*sin(a),
   h+chin*(.34-.31*front**2),
   (1.153*radius+offset)*cos(a)-.035+(.29*chin-.104*T.MathUtils.smoothstep(chin,.56,.85))*front**2
  );
 }
 // A strip follows two polylines over the shell instead of floating above it.
 function stripe(side:number,color:number,lift:number,rows:number[][]){
  for(let i=1;i<rows.length;i++){
   const [y,l,r]=rows[i-1],[y2,l2,r2]=rows[i];
   body.patch(6,4,color,(u,v)=>point(side*mix(mix(l,r,u),mix(l2,r2,u),v),mix(y,y2,v),lift));
  }
 }
 const sill=(a:number)=>-.33+.14*Math.min(1,a*a);
 const rim=(v:number)=>1.12-.19*v;
 const opening=(a:number,v:number,depth:number)=>point(a,mix(.3,sill(a),v),depth);
 // Leave an actual aperture between the brow and the chin bar.
 body.patch(64,9,white,(u,v)=>{
  const a=(2*u-1)*PI;
  return point(a,mix(-.78,sill(a),v));
 });
 for(const side of [-1,1])body.patch(28,8,white,(u,v)=>
  opening(side*mix(rim(v),PI,u),v,0));
 body.patch(64,14,white,(u,v)=>point((2*u-1)*PI,1.075*sin(mix(Math.asin(.3/1.075),PI/2,v))));
 body.patch(64,2,black,(u,v)=>point((2*u-1)*PI,-.78-.06*v,.014-.06*v*v));
 body.patch(64,2,black,(u,v)=>point((2*u-1)*PI,-.84,-.046-.34*v));
 for(const side of [-1,1]){
  stripe(side,black,.012,[[1.064,.32,1.8],[.88,.25,1.34],[.43,.39,1.57],
   [.3,.48,1.64]]);
  stripe(side,black,.014,[[.31,1.105,1.64],[-.19,.92,1.49],[-.34,.57,1.3],[-.74,.17,.78]]);
  stripe(side,black,.016,[[.59,2.84,2.85],[.42,2.2,2.91],[-.08,2.08,2.87],
   [-.48,1.6,2.77],[-.77,.85,2.63]]);
  stripe(side,red,.022,[[.65,1.77,1.78],[.5,1.61,1.82],[.04,1.61,1.76],[-.16,1.52,1.61]]);
  stripe(side,blue,.024,[[.04,1.61,1.76],[-.16,1.52,1.66],[-.42,1.27,1.28]]);
  stripe(side,red,.023,[[.98,.48,.49],[.79,.32,.56],[.44,.28,.43],[.37,.4,.41]]);
  stripe(side,blue,.025,[[1.04,.5,.51],[.98,.48,.68],[.79,.56,.57]]);
  stripe(side,black,.021,[[.88,.05,.22],[.71,.08,.17]]);
  stripe(side,graphite,.027,[[.86,.06,.2],[.8,.08,.16]]);
  stripe(side,red,.019,[[-.42,PI,PI],[-.54,2.83,PI],[-.66,2.61,PI]]);
  stripe(side,blue,.021,[[-.66,2.61,PI],[-.755,2.49,PI]]);
  stripe(side,blue,.022,[[-.59,.7,.72],[-.74,.31,.76]]);
  stripe(side,red,.026,[[-.56,.5,.69],[-.74,.24,.47]]);
  // Recessed exhaust and three angled fins.
  stripe(side,black,.025,[[.37,1.99,2.01],[-.06,1.8,2.03],[-.44,1.45,1.46]]);
  for(let i=0;i<3;i++){
   const h=.16-i*.098;
   stripe(side,trim,.034,[[h,2.11,2.12],[h-.09,1.88,1.93]]);
  }
  // Rear spoiler with a dark underside.
  body.patch(14,4,white,(u,v)=>point(side*(2+u*(PI-2)),.48+.075*v,.13*u*v));
  body.patch(14,2,graphite,(u,v)=>point(side*(2+u*(PI-2)),.55+.005*v,.13*u*v));
 }
 // Slanted LS2 lettering follows the curvature above the shield and at the rear.
 const strokes=[
  [0,0,1,5],[1,0,4,1],
  [5,4,9,5],[5,2,6,4],[5,2,9,3],[8,0,9,2],[5,0,8,1],
  [10,4,14,5],[13,2,14,4],[10,2,14,3],[10,0,11,2],[11,0,14,1]
 ];
 for(const [angle,height,scale] of [[0,.357,.023],[PI,.08,.027]]){
  for(const [x,y,r,t] of strokes){
   body.patch(2,2,black,(u,v)=>{
    const row=mix(y,t,v);
    return point(angle+(mix(x,r,u)-7+.26*(row-2.5))*scale,height+row*scale*.84,.014);
   });
  }
 }
 for(const side of [-1,1])for(const [x,y,r,t] of strokes){
  body.patch(2,2,white,(u,v)=>{
   const row=mix(y,t,v),along=(mix(x,r,u)-7+.26*(row-2.5))*.032;
   return point(side*.878+along,-.468+side*along*.47+row*.022,.027);
  });
 }
 // Chin intake, bevel, divider and slats.
 for(const [width,h,color,lift] of [[.35,-.79,black,.019],[.31,-.75,red,.03],
  [.27,-.69,white,.04],[.21,-.63,black,.055]]){
  body.patch(18,5,color,(u,v)=>point((2*u-1)*width*(1-.57*v),mix(-.335,h,v),lift));
 }
 for(const h of [-.42,-.51])body.patch(12,1,trim,(u,v)=>point((u-.5)*.31,h+.022*v,.063));
 body.patch(2,5,white,(u,v)=>point((u-.5)*.04,-.35-.32*v,.07));
 // Dark liner, rubber gasket and deep returns inside the opening.
 body.patch(36,8,black,(u,v)=>opening((2*u-1)*rim(v),v,-.39));
 for(const edge of [0,1]){
  body.patch(36,2,graphite,(u,v)=>opening((2*u-1)*rim(edge),edge,.026-.43*v));
  body.patch(36,1,black,(u,v)=>opening((2*u-1)*rim(edge),edge+(edge?1:-1)*.065*v,.025));
 }
 for(const side of [-1,1]){
  body.patch(3,10,graphite,(u,v)=>opening(side*rim(v),v,.025-.43*u));
 }
 // The sun lens descends from behind the brow and wraps around the temples.
 lens.patch(40,9,0xffffff,(u,v)=>{
  const x=2*u-1,a=x*(1.16-.16*v);
  const bottom=-.155+.16*x*x+.15*Math.exp(-32*x*x);
  return shaped(.93*sin(a),mix(.345,bottom,v),.965*cos(a)+.035*sin(PI*v));
 });
 // Raised breath guard with a central ridge, seated on the inner chin lip.
 const bridge=(u:number,v:number,back:number)=>{
  const x=2*u-1;
  const ridge=(1-Math.abs(x))**1.4;
  return shaped(.56*x,mix(-.38+.07*x*x,-.253+.219*ridge,v),
   1.145-.18*x*x-.103*v+.035*ridge-back);
 };
 for(const depth of [0,.052])nose.patch(24,4,graphite,(u,v)=>bridge(u,v,depth));
 nose.patch(24,2,trim,(u,v)=>bridge(u,1,.052*v));
 for(const side of [0,1])nose.patch(2,4,black,(u,v)=>bridge(side,v,.052*u));
 // Clear outer shield follows the shell, independently of the sun lens.
 const visor=(u:number,v:number)=>{
  const a=(2*u-1)*(1.31-.26*v);
  return opening(a,v*1.08-.035,.074+.061*sin(PI*v));
 };
 for(const h of [0,.976])body.patch(42,1,trim,(u,v)=>visor(u,h+.024*v));
 glass.patch(42,12,0xffffff,visor);
 for(const side of [-1,1]){
  for(const [radius,color,z] of [[.18,graphite,.12],[.13,black,.13],[.062,trim,.14],[.038,black,.15]]){
   body.patch(16,1,color,(u,v)=>point(side*(1.27+radius*v*cos(2*PI*u)),.13+radius*v*sin(2*PI*u),z));
  }
 }
 const helmet=new T.Mesh(body.geometry(),new T.MeshStandardMaterial({
  vertexColors:true,side:T.DoubleSide,roughness:.29,metalness:.12
 }));
 helmet.name='LS2 Storm III';
 helmet.castShadow=helmet.receiveShadow=true;
 const glasses=new T.Mesh(lens.geometry(),new T.MeshStandardMaterial({
  color:0x625779,roughness:.13,metalness:.27,side:T.DoubleSide
 }));
 glasses.name='Óculos solares Storm III';
 const shield=new T.Mesh(glass.geometry(),new T.MeshStandardMaterial({
  color:0xd2e5ff,transparent:true,opacity:.105,depthWrite:false,roughness:.09,side:T.DoubleSide
 }));
 shield.material.forceSinglePass=true;
 shield.name='Viseira Storm III';
 const guard=new T.Mesh(nose.geometry(),new T.MeshStandardMaterial({
  vertexColors:true,roughness:.79,side:T.DoubleSide
 }));
 guard.name='Narigueira Storm III';
 helmet.add(glasses,guard,shield);
 return helmet;
}
