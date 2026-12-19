import * as T from 'three';

// Shared clock keeps the flow continuous across streamed river sections.
export function inlandWater(){
 const clock={value:0};
 function surface(flow:number,color:number){
  const mat=new T.MeshStandardMaterial({color,roughness:.29,metalness:.08,side:T.DoubleSide,
   emissive:0x031718,flatShading:false,vertexColors:flow>0});
  mat.customProgramCacheKey=()=>flow?'river-current':'lake-ripples';
  mat.onBeforeCompile=shader=>{
   shader.uniforms.waterTime=clock;
   shader.uniforms.flowSpeed={value:flow};
   const header='uniform float waterTime,flowSpeed;\nvarying vec2 waterXZ;\n';
   shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    waterXZ=(modelMatrix*vec4(position,1.)).xz;
    transformed.y+=.055*sin(waterXZ.y*.41-waterTime*1.7)*cos(waterXZ.x*.64+waterTime*.8)*flowSpeed;`);
   shader.fragmentShader=header+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 channel=waterXZ-vec2(0.,waterTime*flowSpeed);
    float swell=sin(dot(channel,vec2(.31,.56))-waterTime*.67);
    float chop=sin(channel.x*.94+channel.y*2.3+swell*1.8-waterTime*1.13);
    float detail=cos(channel.y*5.6-channel.x*1.62+chop+waterTime*1.5);
    float closeWater=1.-smoothstep(32.,165.,length(vViewPosition));
    vec3 ripple=viewMatrix[0].xyz*(chop*.07+swell*.055)+viewMatrix[2].xyz*(swell*.09+detail*.058*closeWater);
    normal=normalize(normal+ripple);
    float sparkle=smoothstep(1.61,1.98,detail+chop)*closeWater;
    diffuseColor.rgb*=.97+.09*swell+.055*chop;
    diffuseColor.rgb+=vec3(.39,.54,.49)*sparkle;`);
  };
  return mat;
 }
 return {river:surface(1.35,0xffffff),lake:surface(0,0x189d9a),
  update(time:number){clock.value=time*.001}};
}

// Sample the centre line in world coordinates, including both banks on each row.
export function channelGeometry(points:readonly T.Vector3[],width:number){
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 const bands=10,deep=new T.Color(0x116f79),shallow=new T.Color(0x55bca1);
 for(const [row,p] of points.entries())for(let i=0;i<=bands;i++){
  const u=2*i/bands-1;
  positions.push(p.x+width*u*.5,p.y,p.z);
  colors.push(...deep.clone().lerp(shallow,u*u).toArray());
  const k=row*(bands+1)+i;
  if(i&&row)indices.push(k-bands-2,k-1,k,k-bands-2,k,k-bands-1);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 return geometry;
}
