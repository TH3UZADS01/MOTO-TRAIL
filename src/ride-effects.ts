import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import type {Quality} from './graphics-quality';

export function motionAmount(speed:number,enabled:boolean){
 return enabled?T.MathUtils.smoothstep(Math.abs(speed),9,42):0;
}
const blurPairs:Record<Quality,number>={'ultra-baixo':2,baixo:3,medio:4,personalizado:4,alto:6};

// Current view space -> previous clip space. Compose in double precision
// before uploading to avoid cancellation far from the world origin.
export class MotionHistory {
 private previous=new T.Matrix4();
 private position=new T.Vector3();
 private rotation=new T.Quaternion();
 private time=NaN;
 private aspect=0;
 readonly reprojection=new T.Matrix4();
 reset(){this.time=NaN}
 advance(camera:T.PerspectiveCamera,now:number){
  const ms=now-this.time;
  const continuous=ms>0&&ms<120&&this.aspect===camera.aspect&&
   camera.position.distanceToSquared(this.position)<(1+ms*.14)**2&&
   Math.abs(camera.quaternion.dot(this.rotation))>.985;
  this.reprojection.multiplyMatrices(this.previous,camera.matrixWorld);
  this.previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  this.position.copy(camera.position);
  this.rotation.copy(camera.quaternion);
  this.time=now;
  this.aspect=camera.aspect;
  // Half a 1/60 s exposure in either direction, independent of display FPS.
  return continuous?Math.min(3,1000/(120*ms)):0;
 }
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
 private target?:T.WebGLRenderTarget;
 private history=new MotionHistory();
 private direction=new T.Vector3();
 private uniforms={
  frame:{value:null as T.Texture|null},sceneDepth:{value:null as T.Texture|null},
  previousClip:{value:this.history.reprojection},resolution:{value:new T.Vector2()},depth:{value:0},blur:{value:0},pairs:{value:3},shafts:{value:0},
  composite:{value:false},cockpit:{value:false},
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
   uniform sampler2D frame,sunMap,sceneDepth;
   uniform mat4 inverseProjection,previousClip;
   uniform vec2 resolution;
   uniform float blur,shafts;
   uniform bool composite, cockpit;
   uniform int pairs;
   uniform mat4 toShadow;
   uniform vec3 sunView,bikeView,upView;
   // Compare reciprocal depths. A background streak must not pick up
   // foreground paint from a mirror, handlebar or the rider's silhouette.
   vec4 tap(vec2 at,float inverseZ){
    float z=texture2D(sceneDepth,at).r*2.-1.;
    float sampleZ=inverseProjection[2].w*z+inverseProjection[3].w;
    float weight=1.-smoothstep(inverseZ*1.12,inverseZ*1.28,sampleZ);
    return vec4(texture2D(frame,at).rgb*weight,weight);
   }
   void main(){
    vec3 dir=normalize(ray);
    float clearance=length(cross(dir,bikeView));
    float mask=dot(bikeView,bikeView)<.01?1.:smoothstep(1.65,2.45,clearance);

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
    if(!composite){gl_FragColor=vec4(light,0.);return;}
    float depthAtPixel=texture2D(sceneDepth,sampleUV).r;
    vec4 view=inverseProjection*vec4(sampleUV*2.-1.,depthAtPixel*2.-1.,1.);
    vec3 pos=view.xyz/view.w;
    // Unlike the shaft mask, protection ends behind the bike. Road pixels
    // in the middle of the image still move, including in a banked turn.
    float protect=smoothstep(1.45,1.85,length(pos-bikeView));
    if(cockpit)protect=smoothstep(1.55,2.1,-pos.z);
    if(cockpit)light*=protect;
    vec3 color=texture2D(frame,sampleUV).rgb;
    vec4 old=previousClip*view;
    if(old.w>0. && protect>0.){
     vec2 travel=(sampleUV-.5-.5*old.xy/old.w)*resolution*blur*protect;
     float radius=length(travel);
     if(radius>.45){
      float span=min(radius,resolution.y*.038);
      vec2 stride=travel*(span/(radius*float(pairs)))/resolution;
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
      vec4 sum=vec4(color,1.);
      for(int i=1;i<=6;i++){
       if(i>pairs)break;
       float t=float(i)+jitter*.72;
       sum+=tap(sampleUV+stride*t,view.w);
       sum+=tap(sampleUV-stride*t,view.w);
      }
      color=sum.rgb/sum.a;
     }
    }
    gl_FragColor=vec4(color+light,1.);
   }`
 }));
 release(){
  this.history.reset();
  this.target?.dispose();
  this.target=undefined;
  this.uniforms.frame.value=this.uniforms.sceneDepth.value=null;
 }
 renderScene(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,amount:number,now:number){
  if(amount<=0){
   this.history.reset();
   renderer.render(scene,camera);
   return null;
  }
  camera.updateMatrixWorld();
  const exposure=this.history.advance(camera,now);
  const {width,height}=renderer.domElement;
  if(!this.target){
   // Three r180 uses the presentation path for XR targets. Keep the canvas
   // tone map and sRGB shader output in RGBA8 without a second conversion.
   this.target=Object.assign(new T.WebGLRenderTarget(width,height,{
    depthTexture:new T.DepthTexture(width,height),colorSpace:T.SRGBColorSpace,
    internalFormat:'RGBA8',samples:renderer.getContext().getContextAttributes()?.antialias?4:0,
   }),{isXRRenderTarget:true});
  }
  const target=this.target;
  target.setSize(width,height);
  const previous=renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try{renderer.render(scene,camera)}
  finally{renderer.setRenderTarget(previous)}
  this.uniforms.frame.value=target.texture;
  this.uniforms.sceneDepth.value=target.depthTexture;
  this.uniforms.resolution.value.set(width,height);
  // A cut needs a sharp composite even though the scene is already offscreen.
  return amount*exposure;
 }
 render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sun:T.DirectionalLight,bike:T.Vector3|null,blur:number|null,shafts:number,quality:Quality){
  const composite=blur!==null;
  const u=this.uniforms;
  u.shafts.value=quality==='alto'&&sun.shadow.map?shafts:0;
  u.pairs.value=blurPairs[quality];
  u.blur.value=blur??0;
  if(!composite&&!u.shafts.value)return;
  u.sunMap.value=sun.shadow.map?.texture??null;
  u.toShadow.value.multiplyMatrices(sun.shadow.matrix,camera.matrixWorld);
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.sunView.value.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse);
  u.upView.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
  if(bike)u.bikeView.value.copy(bike).addScaledVector(this.direction.set(0,1,0),.95).applyMatrix4(camera.matrixWorldInverse);
  const close=!!bike&&u.bikeView.value.length()<2.6;
  if(!bike)u.bikeView.value.set(0,0,0);
  else if(close)u.bikeView.value.set(0,100,0);
  u.composite.value=composite;
  u.cockpit.value=close;
  u.depth.value=composite?-1:this.direction.set(0,0,close?-3.8:-1.6).applyMatrix4(camera.projectionMatrix).z;
  const clear=renderer.autoClear,reset=renderer.info.autoReset;
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  try{this.quad.render(renderer)}
  finally{renderer.autoClear=clear;renderer.info.autoReset=reset}
 }
}
