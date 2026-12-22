import * as T from 'three';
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
 chunks.tonemapping_pars_fragment=chunks.tonemapping_pars_fragment.replace(slot,grade);
 renderer.toneMapping=chunks.tonemapping_pars_fragment.includes(grade)?T.CustomToneMapping:T.ACESFilmicToneMapping;
}
export type SurfaceKind='grass'|'dirt'|'asphalt'|'stone'|'water'|'cobble';
let currentAnisotropy=1;
const textures=new Map<SurfaceKind,T.DataTexture>();
function grain(kind:SurfaceKind){let texture=textures.get(kind);if(texture)return texture;const size=128,data=new Uint8Array(size*size*4);let seed=kind.length*8191;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};for(let y=0;y<size;y++)for(let x=0;x<size;x++){const n=rand(),wave=Math.sin(x/size*Math.PI*8+Math.sin(y/size*Math.PI*4)),value=kind==='cobble'?((y%12<2||(x+(Math.floor(y/12)%2)*9)%18<2)?130:207+n*40):kind==='water'?218+20*wave:kind==='asphalt'?218+n*37:kind==='grass'?220+n*35:207+n*40+6*wave,i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=Math.max(0,Math.min(255,value));data[i+3]=255}texture=new T.DataTexture(data,size,size);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=currentAnisotropy;texture.needsUpdate=true;textures.set(kind,texture);return texture}
export function surfaceMaterial(kind:SurfaceKind,color:number,vertexColors=false){
 const texture=grain(kind);
 const material=new T.MeshStandardMaterial({color,vertexColors,map:texture,bumpMap:texture,bumpScale:kind==='grass'?.045:kind==='water'?.09:kind==='asphalt'?.012:.035,roughness:kind==='water'?.3:.94,metalness:kind==='water'?.15:0,side:T.DoubleSide});
 if(kind==='asphalt'||kind==='dirt'||kind==='cobble')wetRoad(material,kind==='dirt'&&!vertexColors);
 return material;
}
export function worldUV(geometry:T.BufferGeometry,meters=5){const p=geometry.attributes.position,uv=[];for(let i=0;i<p.count;i++)uv.push(p.getX(i)/meters,p.getZ(i)/meters);geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}
export function textureQuality(anisotropy:number){currentAnisotropy=anisotropy;for(const t of textures.values())t.anisotropy=anisotropy}
export function enableShadows(root:T.Object3D){root.traverse(o=>{if(o instanceof T.Mesh&&!o.userData.noShadow){o.receiveShadow=true;if(!(o instanceof T.InstancedMesh)&&o.geometry.type!=='PlaneGeometry'&&o.geometry.type!=='BufferGeometry'){o.geometry.computeBoundingSphere();const r=(o.geometry.boundingSphere?.radius??0)*Math.max(o.scale.x,o.scale.y,o.scale.z);o.castShadow=r>.4}}})}
export function makeSky(scene:T.Scene){
 const g=new T.SphereGeometry(440,32,16),colors=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
 g.setAttribute('color',colors);
 skyGradient(g);
 const sky=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,fog:false,toneMapped:false}));
 sky.userData.noShadow=true;sky.renderOrder=-100;scene.add(sky);return sky;
}
export const shadowPresets={'ultra-baixo':{size:512,range:24},baixo:{size:1024,range:32},medio:{size:1536,range:45},alto:{size:2048,range:55}};
export function configureShadows(renderer:T.WebGLRenderer,sun:T.DirectionalLight,quality:keyof typeof shadowPresets){const preset=shadowPresets[quality],size=Math.min(renderer.capabilities.maxTextureSize,preset.size);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(size,size)}const c=sun.shadow.camera;c.left=c.bottom=-preset.range;c.right=c.top=preset.range;c.near=1;c.far=330;c.updateProjectionMatrix();sun.shadow.bias=-.00008;sun.shadow.normalBias=.025;sun.shadow.needsUpdate=true;textureQuality(Math.min(renderer.capabilities.getMaxAnisotropy(),quality==='baixo'?2:quality==='medio'?4:8));}
