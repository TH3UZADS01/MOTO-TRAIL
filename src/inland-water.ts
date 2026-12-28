import * as T from 'three';

const ringCount=12;
type Surface='river'|'lake'|'sea'|'stream'|'ford'|'pool';

// One clock and one set of tyre wakes per world, including streamed sections.
export function inlandWater(){
 const clock={value:0};
 const rings=Array.from({length:ringCount},()=>new T.Vector3(0,0,2));
 const wakeOrigin=new T.Vector2();
 const active={value:false};
 function surface(kind:Surface,flow:number){
  const mat=new T.MeshStandardMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
   roughness:.31,metalness:.035,emissive:0x021010,vertexColors:kind==='river'||kind==='pool'});
  mat.forceSinglePass=true;
  mat.customProgramCacheKey=()=>'water-'+kind;
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{waterTime:clock,flowSpeed:{value:flow},wakes:{value:rings},
    wakeOrigin:{value:wakeOrigin},hasWake:active});
   const header=`
    #define WATER_${kind.toUpperCase()}
    uniform float waterTime,flowSpeed;
    varying vec2 waterXZ;
    varying float margin;
    varying vec2 localXZ;
   `;
   shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    waterXZ=(modelMatrix*vec4(position,1.)).xz;
    margin=0.;
    localXZ=position.xz;
    #ifdef WATER_STREAM
     margin=abs(uv.x*2.-1.);
    #elif defined(WATER_FORD)
     margin=max(abs(uv.x*2.-1.),abs(uv.y*2.-1.));
    #elif defined(WATER_SEA)
     margin=uv.x;
     transformed.y+=smoothstep(0.,12.,margin)*.16*(sin(position.x*.22+waterTime*.8)+.4*sin(position.z*.16+waterTime*.56));
    #elif defined(WATER_RIVER)
     margin=abs(uv.x);
     transformed.y+=.055*sin(waterXZ.y*.41-waterTime*1.7)*cos(waterXZ.x*.64+waterTime*.8)*flowSpeed;
    #endif
   `);
   shader.fragmentShader=header+`
    uniform vec3 wakes[${ringCount}];
    uniform vec2 wakeOrigin;
    uniform bool hasWake;
   `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 p=waterXZ;
    float t=waterTime;
    float bank=margin;
    float fade=1.;
    float surf=0.;
    #ifdef WATER_SEA
     p=vec2(waterXZ.y,-waterXZ.x);
     bank=1.-smoothstep(0.,26.,margin);
     float swash=margin-2.6-1.65*sin(t*1.1+p.x*.12)-.65*sin(p.x*.74+t);
     surf=(1.-smoothstep(.12,1.9,abs(swash)))*.64;
    #elif defined(WATER_STREAM)
     p=localXZ;
     fade=1.-smoothstep(28.,31.,abs(p.y));
    #endif
    #if defined(WATER_STREAM) || defined(WATER_FORD)
     fade*=1.-smoothstep(.84,1.,bank);
    #endif
    // Fade subpixel crests before they start flickering near the horizon.
    float closeWater=1.-smoothstep(25.,135.,length(vViewPosition));
    float detail=closeWater*(1.-smoothstep(.05,.27,length(fwidth(p))));
    float drift=p.y-t*flowSpeed;
    float swell=sin(.31*p.x+.56*drift-t*.57);
    float chop=sin(p.x*.94+drift*2.3+swell*1.8-t*.94);
    float a=0.,b=0.,froth=0.;
    if(detail>0.){
     a=sin(8.*drift+2.2*sin(3.*p.x+drift)+sin(p.x*5.+t));
     b=sin(15.*p.y-12.*t*flowSpeed+2.6*sin(p.x*4.2-drift*.8)+a);
     if(hasWake && distance(waterXZ,wakeOrigin)<24.){
      for(int i=0;i<${ringCount};i++){
       vec3 w=wakes[i];
       if(w.z<1.){
        vec2 delta=waterXZ-w.xy-vec2(0.,w.z*.48*flowSpeed);
        float r=length(delta)-w.z*1.48+.045*a+.026*b;
        froth=max(froth,(.48+.24*a+.19*b)*(1.-w.z)*(1.-smoothstep(.01,.135,abs(r))));
       }
      }
     }
    }
    vec3 ripple=viewMatrix[0].xyz*(chop*.05+swell*.035)+viewMatrix[2].xyz*(swell*.06+b*.05*detail);
    normal=normalize(normal+ripple);
    float shimmer=smoothstep(.65,1.,.55*a+.45*b);
    float foam=clamp((froth+.25*shimmer+smoothstep(.68,.97,bank)*(.12+.1*b))*detail+surf*(.68+.28*a*detail),0.,1.);
    vec3 water=mix(vec3(.018,.17,.22),vec3(.15,.36,.29),smoothstep(.18,.96,bank));
    float opacity=.31-.11*bank;
    #ifdef WATER_SEA
     water=mix(vec3(.012,.107,.19),vec3(.025,.35,.39),bank);
     opacity=.34-.14*bank;
    #elif defined(WATER_RIVER)
     water=mix(vec3(.012,.15,.21),vec3(.042,.32,.29),bank);
     opacity=.32-.12*bank;
    #elif defined(WATER_POOL)
     water=mix(water,diffuseColor.rgb,.45);
    #endif
    diffuseColor.rgb=mix(water*(1.+.065*(a+b)*detail+.08*swell+.045*chop),vec3(.79,.97,.94),foam);
    // Keep the bed visible through nearby water and retain colour at grazing angles.
    float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
    opacity+=.24*grazing*grazing;
    diffuseColor.a=mix(mix(.82,opacity,closeWater),1.,foam)*fade;
   `);
  };
  return mat;
 }
 return {river:surface('river',1.35),lake:surface('lake',.16),sea:surface('sea',.62),
  stream:surface('stream',.85),ford:surface('ford',.57),pool:surface('pool',.28),
  rings,wakeOrigin,active,update(time:number){clock.value=time*.001}};
}

// Sample the centre line in world coordinates, including both banks on each row.
export function channelGeometry(points:readonly T.Vector3[],width:number){
 const positions:number[]=[],uv:number[]=[],colors:number[]=[],indices:number[]=[];
 const bands=10,deep=new T.Color(0x116f79),shallow=new T.Color(0x55bca1);
 for(const [row,p] of points.entries())for(let i=0;i<=bands;i++){
  const u=2*i/bands-1;
  uv.push(u,p.z);
  positions.push(p.x+width*u*.5,p.y,p.z);
  colors.push(...deep.clone().lerp(shallow,u*u).toArray());
  const k=row*(bands+1)+i;
  if(i&&row)indices.push(k-bands-2,k-1,k,k-bands-2,k,k-bands-1);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 return geometry;
}
