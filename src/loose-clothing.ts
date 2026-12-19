import {Color} from 'three';
import {surface} from './female-rider';

const shade=(hex:number,factor:number)=>new Color(hex).multiplyScalar(factor).getHex();

export function baggyWaist(color:number){
 const g=surface();
 g.loft([[-.135,.062,-.07,.077],[-.107,.126,-.103,.111],
  [-.064,.173,-.128,.124],[.009,.185,-.14,.135],[.056,.17,-.12,.116],
  [.084,.157,-.106,.104]],24,(b,s)=>b===4||s===0?shade(color,.78):color);
 return g.geometry();
}

// Overlap rounded knee sections so the fabric stays closed when seated.
export function baggyLeg(piece:'thigh'|'shin',color:number,boots:boolean){
 const g=surface(),thigh=piece==='thigh';
 const seam=shade(color,.54),wash=shade(color,1.26),crease=shade(color,.74);
 const rows:[number,number,number,number][]=thigh?[
  [-.58,.78,-.88,.88],[-.49,1.3,-1.47,1.47],[-.33,1.46,-1.68,1.68],
  [-.16,1.5,-1.64,1.64],[.23,1.45,-1.53,1.53],[.39,1.39,-1.44,1.44],
  [.49,1.35,-1.39,1.39],[.57,1.12,-1.15,1.15],[.63,.64,-.66,.66]
 ]:[
  [-.64,.72,-.74,.74],[-.57,1.46,-1.49,1.49],[-.49,1.64,-1.67,1.67],
  [-.41,1.69,-1.72,1.72],[-.34,1.67,-1.69,1.69],[-.23,1.71,-1.74,1.74]
 ];
 if(!thigh){
  // Tuck into tall boots. With sneakers the denim stacks above the ankle.
  if(boots)rows.push([-.206,1.59,-1.61,1.61],[-.17,1.23,-1.22,1.22],[-.08,.98,-1,1]);
  else rows.push([.18,1.54,-1.58,1.58],[.26,1.66,-1.63,1.63],
   [.3,1.49,-1.52,1.52],[.36,1.77,-1.71,1.71],[.398,1.57,-1.53,1.53],
   [.415,1.45,-1.48,1.48],[.452,1.47,-1.49,1.49],[.458,1.4,-1.42,1.42],
   [.438,.98,-1,1]);
 }
 g.loft(rows,24,(band,s)=>{
  if(s===6||(!thigh&&band>=12))return seam;
  if(!thigh&&(band===7||band===9||band===10))return crease;
  if(s===5||s===7||(!thigh&&band===11))return color;
  return s<=2||s>=10?wash:color;
 },(p,row,a)=>{
  const fold=1+.033*Math.cos(a*6+.35*row)+.018*Math.sin(a*3-row);
  p[0]*=fold;p[2]*=fold;
  if(!thigh&&!boots&&row>=6&&row<=10)p[1]+=.029*Math.sin(2*a+row*.89);
  if(thigh&&row===2)p[1]+=.066*Math.cos(2*a);
 });
 const result=g.geometry();
 result.name='Baggy '+piece;
 return result;
}

// The leg joint runs from -.5 at the hip to .5 at the knee. The fabric
// has its own outer wall and folded edge on top of the bare thigh.
export function shortsLeg(short:boolean,female:boolean,color:number,skin:number){
 const g=surface(),end=short?-.18:.46;
 const seam=shade(color,.62),edge=shade(color,1.17);
 const width=female?1.45:1.27;
 g.loft([[-.51,.9,-.95,.95],[-.34,width-.12,-1.32,1.32],
  [-.1,1.12,-1.15,1.15],[.2,.94,-.99,.99],[.47,.86,-.86,.86],[.53,.72,-.72,.72]],16,()=>skin);
 const hem=short?1.48:1.27;
 g.loft([[-.54,.94,-1,1],[-.46,width,-1.55,1.55],[-.34,width+.12,-1.73,1.73],
  [end-.065,hem,-hem*1.04,hem*1.04],[end-.038,hem-.035,-hem,hem],
  [end-.03,hem+.04,-hem*1.08,hem*1.08],[end,hem+.04,-hem*1.08,hem*1.08],
  [end+.004,hem-.05,-hem,hem],[end-.02,.82,-.86,.86]],20,
  (band,side)=>band===4||band>=7?seam:band===6?edge:side===5?seam:color,
  (p,row,a)=>{
   const fold=1+.032*Math.sin(6*a+.45*row);
   p[0]*=fold;p[2]*=fold;
   if(row>=3)p[1]+=.009*Math.sin(3*a);
  });
 const result=g.geometry();
 result.name=short?'Shorts curtos':'Shorts longos';
 return result;
}

export function oversized(piece:'torso'|'upperArm',color:number,trim:number,skin:number){
 const g=surface(),seam=shade(color,.68),edge=shade(color,1.12);
 if(piece==='torso'){
  g.loft([[-.316,.211,-.157,.158],[-.311,.216,-.16,.162],
   [-.293,.215,-.161,.16],[-.288,.211,-.155,.156],[-.253,.213,-.157,.16],
   [-.115,.197,-.146,.145],[.04,.198,-.14,.16],[.143,.218,-.133,.148],
   [.18,.205,-.111,.127],[.211,.151,-.097,.101],[.223,.092,-.08,.084],
   [.242,.083,-.077,.077]],28,
   band=>band===10?trim:band===0||band===2?seam:band===1?edge:color,
   (p,row,a)=>{
    const fold=(1-row/11)*(.036*Math.sin(7*a+.21*row)+.021*Math.sin(4*a));
    p[0]*=1+fold;p[2]*=1+fold;
    p[1]+=.008*Math.sin(a*3)*(1-row/11);
   });
 }else{
  g.loft([[-.49,.95,-1,1],[.12,1,-1,1],[.51,.87,-.88,.88]],14,()=>skin);
  g.loft([[-.65,.74,-.74,.74],[-.55,1.26,-1.26,1.26],
   [-.39,1.52,-1.5,1.5],[.11,1.42,-1.4,1.4],[.21,1.49,-1.46,1.46],
   [.225,1.45,-1.43,1.43],[.27,1.5,-1.48,1.48],[.278,1.38,-1.37,1.37],
   [.24,.9,-.91,.91]],18,band=>band===4||band===7?seam:band===6?edge:color);
 }
 const result=g.geometry();
 result.name=piece==='torso'?'Camisa oversized':'Manga oversized';
 return result;
}
