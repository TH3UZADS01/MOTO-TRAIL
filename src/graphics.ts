import * as T from 'three';
import {usePackedARM,surfaceTextures,textureQuality,type SurfaceKind} from './surface-textures';
export {textureQuality,type SurfaceKind};
import {wetRoad} from './weather-materials';
import {skyGradient} from './day-cycle';

// Three's custom tone mapping slot runs before sRGB conversion. Keep the ACES
// highlight roll-off and increase chroma mainly in muted, well-lit colours.
export function configureWorldColors(renderer:T.WebGLRenderer){
 const slot='vec3 CustomToneMapping( vec3 color ) { return color; }';
 const grade=`vec3 CustomToneMapping( vec3 color ) {
   vec3 mapped = ACESFilmicToneMapping(color);
   float luma = dot(mapped, vec3(.2126, .7152, .0722));
   float low = min(mapped.r, min(mapped.g, mapped.b));
   float high = max(mapped.r, max(mapped.g, mapped.b));
   float saturation = (high - low) / max(.001, high);
   float mid = smoothstep(.008, .075, luma) * (1. - smoothstep(.66, .97, high));
   float vibrance = .66 * mid * (1. - saturation * saturation);
   // Leave room in the darkest and brightest channels to retain colour detail.
   float headroom = min(low / max(.001, luma - low), (1. - high) / max(.001, high - luma));
   return mapped + (mapped - vec3(luma)) * min(vibrance, .9 * headroom);
 }`;
 const chunks=T.ShaderChunk;
 // Most pooled lamps do not reach any given fragment. Avoid evaluating
 // the PBR BRDF for a zero contribution without changing shader variants.
 const direct='RE_Direct( directLight,';
 const start=chunks.lights_fragment_begin;
 if(!start.includes('if ( directLight.visible ) '+direct)){
  let lights=start.replaceAll(direct,'if ( directLight.visible ) '+direct);
  // Standard diffuse and specular terms are both multiplied by max(N.L, 0).
  // Reject back-facing fragments before the 16 PCF depth comparisons.
  const directional='getDirectionalLightInfo( directionalLight, directLight );';
  lights=lights.replace(directional,`${directional}
   #if defined(STANDARD) && !defined(USE_CLEARCOAT)
    directLight.visible = dot(geometryNormal,directLight.direction)>0.;
   #endif`);
  for(const kind of ['Point','Spot']){
   const light=kind.toLowerCase()+'Light';
   const call=`get${kind}LightInfo( ${light}, geometryPosition, directLight );`;
   lights=lights.replace(call,`if ( any( notEqual( ${light}.color, vec3( 0.0 ) ) ) &&
     ( ${light}.distance == 0. || dot(${light}.position-geometryPosition,${light}.position-geometryPosition)
        < ${light}.distance*${light}.distance ) ) {
    ${call}
   } else {
    directLight.visible = false;
    directLight.color = vec3( 0.0 );
   }`);
  }
  chunks.lights_fragment_begin=lights;
 }
 // The terrain, buildings and foliage share one packed texture and UVs.
 // Avoid a second anisotropic fetch without affecting imported bike maps.
 if(!chunks.aomap_fragment.includes('VALE_PACKED_ARM')){
  const ao=chunks.aomap_fragment;
  chunks.aomap_fragment=`
   #if defined(VALE_PACKED_ARM) && defined(USE_ROUGHNESSMAP)
    ${ao.replace('texture2D( aoMap, vAoMapUv ).r','texelRoughness.r')}
   #else
    ${ao}
   #endif
  `;
 }
 // Fog is already in display space here. Grade only the world, fading
 // out at the horizon so the gradient still meets the sky exactly.
 if(!chunks.fog_fragment.includes('valeLuma')){
  chunks.fog_fragment=chunks.fog_fragment.replace('gl_FragColor.rgb = mix(',`
   #ifdef TONE_MAPPING
    float valeLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
    float warmth=clamp(.45+2.8*(fogColor.r-fogColor.b)+.32*fogColor.g,0.,1.);
    float shade=1.-smoothstep(.06,.47,valeLuma);
    vec3 cool=vec3(.009,.026,.055)*shade*(.55+.45*fogColor.b);
    // The orange horizon replaces the blue shadow tint during golden hour.
    float golden=.3*smoothstep(.42,.75,fogColor.r-fogColor.b);
    cool=mix(cool,vec3(.078,.029,.006)*shade,golden);
    vec3 amber=vec3(.072,.024,-.052)*warmth;
    gl_FragColor.rgb+=cool+amber*(1.-shade)*(1.-smoothstep(.62,.98,valeLuma));
   #endif
   gl_FragColor.rgb = mix(`);
 }
 chunks.tonemapping_pars_fragment=chunks.tonemapping_pars_fragment.replace(slot,grade);
 renderer.toneMapping=chunks.tonemapping_pars_fragment.includes(grade)?T.CustomToneMapping:T.ACESFilmicToneMapping;
}
export function surfaceMaterial(kind:SurfaceKind,color:number,vertexColors=false){
 const material=new T.MeshStandardMaterial({
  color,vertexColors,...surfaceTextures(kind),roughness:1,metalness:0,side:T.DoubleSide,
 });
 usePackedARM(material);
 wetRoad(material,kind==='dirt'||kind==='mud'||kind==='sand',kind==='grass'||kind==='stone');
 return material;
}
export function worldUV(geometry:T.BufferGeometry,meters=5){
 const p=geometry.attributes.position,uv=new Float32Array(2*p.count);
 for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/meters;uv[i*2+1]=p.getZ(i)/meters}
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
}
export function enableShadows(root:T.Object3D,minRadius=.4){root.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.noShadow){o.receiveShadow=true;if(!(o instanceof T.InstancedMesh)&&o.geometry.type!=='PlaneGeometry'&&o.geometry.type!=='BufferGeometry'){o.geometry.computeBoundingSphere();const r=(o.geometry.boundingSphere?.radius??0)*Math.max(o.scale.x,o.scale.y,o.scale.z);o.castShadow=r>minRadius}}})}
export function makeSky(scene:T.Scene){
 const g=new T.SphereGeometry(440,32,16),colors=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
 g.setAttribute('color',colors);
 skyGradient(g);
 const sky=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,fog:false,toneMapped:false}));
 sky.userData.noShadow=true;sky.renderOrder=100;scene.add(sky);return sky;
}
export const shadowPresets={'ultra-baixo':{size:512,range:24},baixo:{size:1024,range:32},medio:{size:1536,range:45},alto:{size:2048,range:55}};
export function configureShadows(renderer:T.WebGLRenderer,sun:T.DirectionalLight,quality:keyof typeof shadowPresets){const preset=shadowPresets[quality],size=Math.min(renderer.capabilities.maxTextureSize,preset.size);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(size,size)}const c=sun.shadow.camera;c.left=c.bottom=-preset.range;c.right=c.top=preset.range;c.near=1;c.far=330;c.updateProjectionMatrix();sun.shadow.bias=-.00008;sun.shadow.normalBias=Math.min(.025,preset.range/size*.55);sun.shadow.needsUpdate=true;textureQuality(Math.min(renderer.capabilities.getMaxAnisotropy(),quality==='baixo'?2:quality==='medio'?4:8));}
