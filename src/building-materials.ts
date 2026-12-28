import * as T from 'three';
import {usePackedARM,surfaceTextures} from './surface-textures';
import {wetScenery} from './weather-materials';

const metres={stucco:1.8,concrete:2.4,timber:1.35,enamel:1.2,terracotta:1.6};
export type Finish=keyof typeof metres;
const cache=new Map<string,T.MeshStandardMaterial>();

// All three vertices of a slope must agree on the direction of the courses.
export function pyramidRoof(radius:number,height:number){
 const roof=new T.ConeGeometry(radius,height,4).toNonIndexed();
 roof.computeVertexNormals();
 return roof;
}

export function buildingMaterial(kind:Finish,color=0xffffff,home=false){
 const key=kind+':'+color+':'+home;
 const existing=cache.get(key);
 if(existing)return existing;
 const material=new T.MeshStandardMaterial({...surfaceTextures(kind),color,vertexColors:home,
  emissive:home?0x211c16:0,roughness:1,metalness:kind==='enamel'?.24:0});
 material.name='building-'+kind;
 usePackedARM(material);
 // Furnishings and floors share the indoor lighting but stay dry in the rain.
 const exposed=!home||kind==='terracotta'||kind==='stucco';
 if(exposed)wetScenery(material,false,false);
 const weather=material.onBeforeCompile;
 const roof=kind==='terracotta';
 material.customProgramCacheKey=()=>kind==='stucco'?'building-wall':roof?'building-roof':exposed?'building-wet':'building-dry';
 material.onBeforeCompile=(shader,renderer)=>{
  if(exposed)weather.call(material,shader,renderer);
  // Box UVs span a complete wall before the metre-based texture projection.
  if(kind==='stucco'){
   shader.vertexShader='varying vec2 wallUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nwallUV=uv;');
   shader.fragmentShader='varying vec2 wallUV;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    vec2 edge=min(wallUV,1.-wallUV);
    float corner=1.-smoothstep(0.,.055,edge.x);
    float eave=1.-smoothstep(0.,.14,edge.y);
    reflectedLight.indirectDiffuse*=1.-.2*corner-.34*eave;
   `);
  }
  shader.uniforms.finishScale={value:1/metres[kind]};
  // Project each flat face in metres, including scaled unit boxes in city batches.
  // Use a single projection per face so normal maps retain their tangent frame.
  shader.vertexShader='uniform float finishScale;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   mat3 axes=mat3(modelMatrix);
   #ifdef USE_INSTANCING
    axes=axes*mat3(instanceMatrix);
   #endif
   vec3 pointMetres=position*vec3(length(axes[0]),length(axes[1]),length(axes[2]));
   vec3 face=abs(normal);
   vec2 finishUV=face.y>max(face.x,face.z)?pointMetres.xz:
     (face.x>face.z?pointMetres.zy:pointMetres.xy);
   ${roof?`
    // Courses follow the eaves even on rotated gables and four-sided roofs.
    vec3 up=vec3(0.,1.,0.);
    vec3 slopeNormal=normalize(axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]))));
    vec3 eaves=cross(up,slopeNormal);
    if(dot(eaves,eaves)>.001){
     eaves=normalize(eaves);
     vec3 p=axes*position;
     finishUV=vec2(dot(p,eaves),dot(p,cross(slopeNormal,eaves)));
    }`:''}
   vMapUv=finishUV*finishScale;
   vNormalMapUv=vMapUv;
   vRoughnessMapUv=vMapUv;
   vAoMapUv=vMapUv;
  `);
 };
 cache.set(key,material);
 return material;
}
