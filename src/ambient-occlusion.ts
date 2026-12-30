import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import type {Quality} from './graphics-quality';

// Resolution and sampling cost change together. Radius and contrast stay in
// world units across presets, camera FOV changes and adaptive resolution.
const presets:Record<Quality,[number,number]>={
 'ultra-baixo':[3,8],baixo:[2,10],medio:[2,16],personalizado:[2,16],alto:[2,24]
};

const estimate=`
 varying vec2 at;
 uniform sampler2D sceneDepth;
 uniform mat4 inverseProjection;
 uniform vec2 pixels;
 uniform int samplesAO;

 vec3 pointAt(vec2 pixel){
  vec2 uv=(clamp(pixel,vec2(0.),pixels-1.)+.5)/pixels;
  float depth=texture2D(sceneDepth,uv).r;
  vec4 p=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
  return p.xyz/p.w;
 }
 // Choose the neighbour on the same side of a silhouette.
 vec3 tangentAt(vec2 pixel,vec3 center,vec2 stepUV){
  vec3 a=center-pointAt(pixel-stepUV),b=pointAt(pixel+stepUV)-center;
  return abs(a.z)<abs(b.z)?a:b;
 }
 void main(){
  vec2 pixel=floor(at*pixels);
  vec3 p=pointAt(pixel);
  float z=-p.z;
  if(z>=64.){gl_FragColor=vec4(0.,1.,1.,1.);return;}
  vec3 dx=tangentAt(pixel,p,vec2(1.,0.));
  vec3 dy=tangentAt(pixel,p,vec2(0.,1.));
  vec3 n=cross(dx,dy);
  n*=inversesqrt(max(dot(n,n),1.e-22));
  float radius=mix(.32,1.15,smoothstep(1.,12.,z));
  float screenRadius=min(.14,radius/(2.*z*inverseProjection[1][1]))*pixels.y;
  // Scramble radius and angle independently to avoid stripes along long edges.
  vec3 seed=fract(gl_FragCoord.xyx*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec2 noise=fract((seed.xx+seed.yz)*seed.zy);
  float angle=6.2831853*noise.x;
  vec2 direction=vec2(cos(angle),sin(angle));
  float sum=0.;
  for(int i=0;i<24;i++){
   if(i>=samplesAO)break;
   float t=(float(i)+noise.y)/float(samplesAO);
   vec2 offset=round(direction*(1.5+screenRadius*t*t));
   direction=mat2(-.737369,.67549,-.67549,-.737369)*direction;
   vec3 delta=pointAt(pixel+offset)-p;
   float d2=dot(delta,delta);
   float cosine=(dot(n,delta)-.0025)*inversesqrt(max(d2,1.e-7));
   float falloff=max(0.,1.-d2/(radius*radius));
   sum+=max(0.,cosine-.07)*falloff*falloff;
  }
  float ao=min(.58,2.5*sum/float(samplesAO))*(1.-smoothstep(30.,64.,z));
  // Store view depth alongside occlusion in two 8-bit channels. No float
  // framebuffer extension or separate normal pass is required.
  float depthCode=z*(255./64.);
  gl_FragColor=vec4(ao,floor(depthCode)/255.,fract(depthCode),1.);
 }`;

export const applyOcclusion=`
 uniform sampler2D occlusion;
 uniform vec2 aoSize;
 float ambientVisibility(vec2 uv,float z){
  if(z>=64.)return 1.;
  vec2 grid=uv*aoSize-.5;
  vec2 center=floor(grid+.5);
  float sum=0.,weights=0.;
  // Depth-aware reconstruction keeps foreground shading off the road and sky.
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec2 tapPixel=center+vec2(float(x),float(y));
   vec3 data=texture2D(occlusion,(tapPixel+.5)/aoSize).rgb;
   float distanceZ=abs((data.g+data.b/255.)*64.-z);
   vec2 offset=tapPixel-grid;
   float w=max(0.,1.-.32*dot(offset,offset))*(1.-smoothstep(.012+.008*z,.04+.045*z,distanceZ));
   sum+=data.r*w;
   weights+=w;
  }
  return 1.-sum/max(weights,.1);
 }`;

export class AmbientOcclusion {
 readonly size=new T.Vector2();
 private target=new T.WebGLRenderTarget(1,1,{
  depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter
 });
 private uniforms={
  sceneDepth:{value:null as T.Texture|null},inverseProjection:{value:new T.Matrix4()},
  pixels:{value:new T.Vector2()},samplesAO:{value:0}
 };
 private quad=new FullScreenQuad(new T.ShaderMaterial({
  uniforms:this.uniforms,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:estimate
 }));
 render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,depth:T.Texture,quality:Quality){
  const {width,height}=renderer.domElement,[scale,count]=presets[quality];
  this.size.set(Math.ceil(width/scale),Math.ceil(height/scale));
  this.target.setSize(this.size.x,this.size.y);
  const u=this.uniforms;
  u.sceneDepth.value=depth;
  u.pixels.value.set(width,height);
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.samplesAO.value=count;
  const previous=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(this.target);
   this.quad.render(renderer);
  }finally{renderer.setRenderTarget(previous)}
  return this.target.texture;
 }
 release(){
  this.target.dispose();
  this.uniforms.sceneDepth.value=null;
 }
}
