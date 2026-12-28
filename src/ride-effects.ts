import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import type {Quality} from './graphics-quality';

export function motionAmount(speed:number,enabled:boolean){
 return enabled?T.MathUtils.smoothstep(Math.abs(speed),9,42):0;
}
// Sample both sides of the same blur radius at every quality.
const blurPairs:Record<Quality,number>={'ultra-baixo':1,baixo:1,medio:2,personalizado:2,alto:3};
// The outermost sample is three strides from the source pixel. Fade in
// over the first visible pixel instead of resolving MSAA for subpixel blur.
export function visibleBlur(amount:number,width:number,height:number){
 if(!amount)return 0;
 const radius=amount*.008*3*Math.hypot(width*.5,height*.57);
 return amount*T.MathUtils.smoothstep(radius,.8,1.5);
}
export function shaftAmount(elevation:number,forest:number,clouds:number,mist:number){
 const dawn=1-T.MathUtils.smoothstep(elevation,.15,.48);
 return T.MathUtils.smoothstep(elevation,0,.12)*Math.max(.32+.68*dawn,.85*forest)
  *(1-T.MathUtils.smoothstep(Math.max(clouds,mist*.75),.1,.75))*(1+.55*mist);
}

// Reuse the opaque depth buffer and the sun's packed orthographic shadow map.
// Depth protects the cockpit. In chase view also mask the projected rider
// with a soft margin, so the entire road doesn't snap into focus at the bike.
export class RideEffects {
 private frame?:T.FramebufferTexture;
 private direction=new T.Vector3();
 private uniforms={
  frame:{value:null as T.Texture|null},depth:{value:0},blur:{value:0},pairs:{value:3},shafts:{value:0},
  sunMap:{value:null as T.Texture|null},toShadow:{value:new T.Matrix4()},
  sunView:{value:new T.Vector3()},inverseProjection:{value:new T.Matrix4()},
  bikeView:{value:new T.Vector3()},upView:{value:new T.Vector3()},
 };
 private quad=new FullScreenQuad(new T.ShaderMaterial({
  uniforms:this.uniforms,depthWrite:false,transparent:true,premultipliedAlpha:true,toneMapped:false,
  vertexShader:`
   uniform float depth;
   uniform mat4 inverseProjection;
   varying vec2 sampleUV;
   varying vec3 ray;
   void main(){
    sampleUV=uv;
    ray=(inverseProjection*vec4(position.xy,1.,1.)).xyz;
    gl_Position=vec4(position.xy,depth,1.);
   }`,
  fragmentShader:`
   #include <packing>
   varying vec2 sampleUV;
   varying vec3 ray;
   uniform sampler2D frame,sunMap;
   uniform float blur,shafts;
   uniform int pairs;
   uniform mat4 toShadow;
   uniform vec3 sunView,bikeView,upView;
   void main(){
    vec3 dir=normalize(ray);
    float clearance=length(cross(dir,bikeView));
    float mask=dot(bikeView,bikeView)<.01?1.:smoothstep(1.65,2.45,clearance);
    vec2 delta=sampleUV-vec2(.5,.57);
    float strength=blur*mask*smoothstep(.16,.52,length(delta));
    vec3 light=vec3(0.);
    float forward=max(0.,dot(dir,sunView));
    float air=shafts*mask*smoothstep(-.42,.06,dot(dir,upView))*smoothstep(.08,.68,forward);
    if(air>.001){
     // Integrate illuminated air along the view ray. Canopies and buildings
     // break up the beam using the same shadow depths as the road.
     vec3 stepRay=mat3(toShadow)*dir*3.6;
     float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     vec3 pos=toShadow[3].xyz+stepRay*(.35+jitter);
     float lit=0.;
     for(int i=0;i<8;i++){
      if(any(lessThan(pos,vec3(0.)))||any(greaterThan(pos,vec3(1.))))break;
      float z=unpackRGBAToDepth(texture2D(sunMap,pos.xy));
      lit+=smoothstep(-.0006,.0006,z-pos.z)*(1.-float(i)*.055);
      pos+=stepRay;
     }
     vec3 tint=mix(vec3(1.,.71,.36),vec3(1.,.89,.68),smoothstep(.1,.65,dot(sunView,upView)));
     light=tint*air*(.007+.045*pow(forward,5.))*lit;
    }
    if(strength>.001){
     vec2 stride=delta*(.024*strength/float(pairs));
     vec3 color=texture2D(frame,sampleUV).rgb;
     for(int i=1;i<=3;i++){
      if(i>pairs)break;
      color+=texture2D(frame,sampleUV+float(i)*stride).rgb;
      color+=texture2D(frame,sampleUV-float(i)*stride).rgb;
     }
     gl_FragColor=vec4(color/float(2*pairs+1)+light,1.);
    }else gl_FragColor=vec4(light,0.);
   }`
 }));
 release(){
  this.frame?.dispose();
  this.frame=undefined;
  this.uniforms.frame.value=null;
 }
 render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sun:T.DirectionalLight,bike:T.Vector3|null,blur:number,shafts:number,quality:Quality){
  const u=this.uniforms;
  const {width,height}=renderer.domElement;
  blur=visibleBlur(blur,width,height);
  u.shafts.value=quality==='alto'&&sun.shadow.map?shafts:0;
  u.pairs.value=blurPairs[quality];
  u.blur.value=blur;
  if(!blur&&!u.shafts.value)return;
  if(blur){
   if(!this.frame||this.frame.image.width!==width||this.frame.image.height!==height){
    this.release();
    this.frame=new T.FramebufferTexture(width,height);
    this.frame.magFilter=this.frame.minFilter=T.LinearFilter;
   }
   renderer.copyFramebufferToTexture(this.frame);
   u.frame.value=this.frame;
  }
  u.sunMap.value=sun.shadow.map?.texture??null;
  u.toShadow.value.multiplyMatrices(sun.shadow.matrix,camera.matrixWorld);
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.sunView.value.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse);
  u.upView.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
  if(bike)u.bikeView.value.copy(bike).addScaledVector(this.direction.set(0,1,0),.95).applyMatrix4(camera.matrixWorldInverse);
  const close=!!bike&&u.bikeView.value.length()<2.6;
  if(!bike)u.bikeView.value.set(0,0,0);
  else if(close)u.bikeView.value.set(0,100,0);
  u.depth.value=this.direction.set(0,0,close?-3.8:-1.6).applyMatrix4(camera.projectionMatrix).z;
  const clear=renderer.autoClear,reset=renderer.info.autoReset;
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  try{this.quad.render(renderer)}
  finally{renderer.autoClear=clear;renderer.info.autoReset=reset}
 }
}
