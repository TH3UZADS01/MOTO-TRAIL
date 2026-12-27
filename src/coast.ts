import * as T from 'three';
import {inlandWater} from './inland-water';
export const COAST_TUNING={shoreX:6300,transition:1100,seaLevel:0,waveHeight:.16,waveSpeed:.8};
export const shoreline=(z:number)=>COAST_TUNING.shoreX+45*Math.sin(z/430)+20*Math.sin(z/170);
export const coastalBlend=(x:number,z:number)=>T.MathUtils.smoothstep(x,shoreline(z)-COAST_TUNING.transition,shoreline(z)-200);
export function coastalHeight(x:number,z:number,inland:number){const d=shoreline(z)-x,beach=d>=0?d*.018:Math.max(-12,d*.04);return T.MathUtils.lerp(inland,beach,coastalBlend(x,z))}
// GPU waves keep CPU work constant. Physics uses a calm sea level, not visual ripples.
export function makeSea(scene:T.Scene,waters=inlandWater()){
 const positions:number[]=[],indices:number[]=[],uv:number[]=[];
 // Resolve the first metres of surf more finely than the open sea.
 const rows=660,columns=48;
 for(let j=0;j<=rows;j++){
  const z=-8500+j/rows*17000;
  for(let i=0;i<=columns;i++){
   const d=i<9?i*3-12:12+2388*((i-8)/(columns-8))**2;
   positions.push(shoreline(z)+d,COAST_TUNING.seaLevel,z);
   uv.push(d,z);
   const n=j*(columns+1)+i;
   if(i&&j)indices.push(n-columns-2,n-1,n-columns-1,n-columns-1,n-1,n);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const sea=new T.Mesh(geometry,waters.sea);
 sea.userData.noShadow=true;scene.add(sea);
 return {update:waters.update};
}
