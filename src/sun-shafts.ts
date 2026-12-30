import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import {cloudUniforms,cloudShader} from './weather-materials';

const vertexShader=`
 varying vec2 at;
 void main(){
  at=uv;
  gl_Position=vec4(position.xy,0.,1.);
 }`;

// R stores sunlit air up to the first visible surface. G stores the visible
// sky through moving clouds, for distant occluders beyond the shadow camera.
const scatter=`
 #include <packing>
 varying vec2 at;
 uniform mat4 inverseProjection,toShadow;
 uniform mat3 toWorld;
 uniform sampler2D sceneDepth,sunMap;
 uniform int steps;
 ${cloudShader}
 void main(){
  float depth=texture2D(sceneDepth,at).r;
  vec4 view=inverseProjection*vec4(at*2.-1.,depth*2.-1.,1.);
  vec3 dir=normalize(view.xyz);
  float distanceToSurface=length(view.xyz)/view.w;
  float sky=step(.9999999,depth);
  if(sky>0.){
   vec2 clouds=cloudField(toWorld*dir);
   sky*=(1.-.95*clouds.x*fairSky)*(1.-clouds.y*cloudCover);
  }
  float lengthInAir=min(66.,distanceToSurface);
  float stride=lengthInAir/float(steps);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 delta=mat3(toShadow)*dir*stride;
  vec3 p=toShadow[3].xyz+delta*jitter;
  float light=0.,weight=0.;
  for(int i=0;i<28;i++){
   if(i>=steps||any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))break;
   float z=unpackRGBAToDepth(texture2D(sunMap,p.xy));
   float d=(float(i)+jitter)*stride;
   float sampleWeight=exp(-.055*d);
   light+=smoothstep(-.00045,.00045,z-p.z)*sampleWeight;
   weight+=sampleWeight;
   p+=delta;
  }
  // Estimate the lit fraction within the available shadow map. Integrate
  // the same air column even when a smaller map ends before the surface.
  float air=(.057/.055)*(1.-exp(-.055*lengthInAir));
  gl_FragColor=vec4(air*light/max(weight,.00001),sky,0.,1.);
 }`;

// Trace towards the projected light in the sky mask. Weight openings near
// the disc and along the beam and taper the contribution outside the viewport.
const shafts=`
 varying vec2 at;
 uniform sampler2D field;
 uniform vec2 texel,sunUV;
 uniform float inView;
 void main(){
  vec2 delta=sunUV-at;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float visibility=0.;
  if(inView>0.){
   for(int i=0;i<40;i++){
    float t=(float(i)+jitter)/40.;
    vec2 uv=sunUV-delta*(.015+.97*t);
    vec2 edge=min(uv,1.-uv);
    visibility+=texture2D(field,uv).g*smoothstep(0.,.035,min(edge.x,edge.y))*(1.-.7*t);
   }
  }
  vec2 d=texel*.62;
  float air=texture2D(field,at+d).r+texture2D(field,at-d).r
           +texture2D(field,at+vec2(d.x,-d.y)).r+texture2D(field,at+vec2(-d.x,d.y)).r;
  gl_FragColor=vec4(.25*air,inView*visibility/26.,0.,1.);
 }`;

function buffer(){
 return new T.WebGLRenderTarget(1,1,{depthBuffer:false});
}
export class SunShafts{
 private field=buffer();
 private beams=buffer();
 private uniforms={
  ...cloudUniforms,sceneDepth:{value:null as T.Texture|null},sunMap:{value:null as T.Texture|null},
  inverseProjection:{value:new T.Matrix4()},toShadow:{value:new T.Matrix4()},toWorld:{value:new T.Matrix3()},
  steps:{value:28},field:{value:this.field.texture},texel:{value:new T.Vector2()},
  sunUV:{value:new T.Vector2()},inView:{value:0}
 };
 private pass(fragmentShader:string){
  return new FullScreenQuad(new T.ShaderMaterial({uniforms:this.uniforms,vertexShader,fragmentShader,
   depthWrite:false,depthTest:false,toneMapped:false}));
 }
 private scatter=this.pass(scatter);
 private shafts=this.pass(shafts);
 release(){
  this.field.dispose();this.beams.dispose();
  this.uniforms.sceneDepth.value=this.uniforms.sunMap.value=null;
 }
 render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sun:T.DirectionalLight,dir:T.Vector3,depth:T.Texture,high:boolean){
  const {width,height}=renderer.domElement,scale=high?3:5;
  const w=Math.ceil(width/scale),h=Math.ceil(height/scale);
  this.field.setSize(w,h);this.beams.setSize(w,h);
  const u=this.uniforms;
  u.sceneDepth.value=depth;
  u.sunMap.value=sun.shadow.map!.texture;
  u.toShadow.value.multiplyMatrices(sun.shadow.matrix,camera.matrixWorld);
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.toWorld.value.setFromMatrix4(camera.matrixWorld);
  u.steps.value=high?28:14;
  u.texel.value.set(1/w,1/h);
  const p=camera.projectionMatrix.elements;
  u.sunUV.value.set(.5+.5*p[0]*dir.x/Math.max(.01,-dir.z),.5+.5*p[5]*dir.y/Math.max(.01,-dir.z));
  const {x,y}=u.sunUV.value;
  u.inView.value=T.MathUtils.smoothstep(Math.min(x,y,1-x,1-y),-.16,.05)*T.MathUtils.smoothstep(-dir.z,0,.3);
  const previous=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(this.field);this.scatter.render(renderer);
   renderer.setRenderTarget(this.beams);this.shafts.render(renderer);
  }finally{renderer.setRenderTarget(previous)}
  return this.beams.texture;
 }
}
