import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import {SunShafts} from './sun-shafts';
import {AmbientOcclusion,applyOcclusion} from './ambient-occlusion';
import {Bloom,bloomShader} from './bloom';
import type {Quality} from './graphics-quality';

export function motionAmount(speed:number,enabled:boolean){
 return enabled?T.MathUtils.smoothstep(Math.abs(speed),9,42):0;
}
// Half of a 1/100 s shutter, bounded so long streaks never wrap around the rim.
export function wheelArc(speed:number,radius:number){
 const v=Math.abs(speed);
 return radius>0?Math.min(.52,v/(200*radius))*T.MathUtils.smoothstep(v,1,6):0;
}
type WheelRig={wheels:T.Group[];radii:number[]};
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
 return T.MathUtils.smoothstep(elevation,0,.12)*Math.max(.44+.56*dawn,forest)
  *(1-T.MathUtils.smoothstep(Math.max(clouds,mist*.75),.1,.75))*(1+.55*mist);
}

// Share the opaque depth buffer with motion blur, including at a standstill.
export class RideEffects {
 ambientOcclusion=true;
 bloom=true;
 private glow=new Bloom();
 private target?:T.WebGLRenderTarget;
 private history=new MotionHistory();
 private sunlight=new SunShafts();
 private ao=new AmbientOcclusion();
 // Skip both scattering passes when even the
 // closest corner of the camera frustum faces away from the light.
 visibleShafts(camera:T.PerspectiveCamera,sun:T.DirectionalLight,amount:number){
  if(!amount)return 0;
  camera.updateMatrixWorld();
  const dir=this.uniforms.sunView.value.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse);
  const p=camera.projectionMatrix.elements;
  const closest=-dir.z+Math.abs(dir.x/p[0])+Math.abs(dir.y/p[5]);
  return closest>.18?amount:0;
 }
 private bikeAngles=new T.Euler(0,0,0,'YXZ');
 private bikeRotation=new T.Matrix4();
 private uniforms={
  useBloom:{value:true},bloomStep:{value:new T.Vector2()},
  bloomInner:{value:null as T.Texture|null},bloomOuter:{value:null as T.Texture|null},
  useAO:{value:true},
  occlusion:{value:null as T.Texture|null},aoSize:{value:this.ao.size},
  frame:{value:null as T.Texture|null},sceneDepth:{value:null as T.Texture|null},
  previousClip:{value:this.history.reprojection},resolution:{value:new T.Vector2()},blur:{value:0},pairs:{value:3},shafts:{value:0},
  hubs:{value:[new T.Vector4(),new T.Vector4()]},
  spins:{value:[new T.Vector4(),new T.Vector4()]},
  viewToBike:{value:new T.Matrix3()},cockpit:{value:false},
  beams:{value:null as T.Texture|null},
  sunView:{value:new T.Vector3()},inverseProjection:{value:new T.Matrix4()},
  bikeView:{value:new T.Vector3()},upView:{value:new T.Vector3()},
 };
 private quad=new FullScreenQuad(new T.ShaderMaterial({
  uniforms:this.uniforms,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:`
   uniform mat4 inverseProjection;
   varying vec2 sampleUV;
   varying vec3 ray;
   void main(){
    sampleUV=uv;
    ray=(inverseProjection*vec4(position.xy,1.,1.)).xyz;
    gl_Position=vec4(position.xy,0.,1.);
   }`,
  fragmentShader:`
   varying vec2 sampleUV;
   varying vec3 ray;
   uniform sampler2D frame,beams,sceneDepth;
   uniform vec4 hubs[2],spins[2];
   uniform mat3 viewToBike;
   uniform mat4 inverseProjection,previousClip;
   uniform vec2 resolution;
   uniform float blur,shafts;
   uniform bool cockpit,useAO;
   uniform int pairs;
   uniform vec3 sunView,bikeView,upView;
   ${applyOcclusion}
   ${bloomShader}
   // Compare reciprocal depths. A background streak must not pick up
   // foreground paint from a mirror, handlebar or the rider's silhouette.
   vec4 tap(vec2 at,float inverseZ){
    float z=texture2D(sceneDepth,at).r*2.-1.;
    float sampleZ=inverseProjection[2].w*z+inverseProjection[3].w;
    float weight=1.-smoothstep(inverseZ*1.12,inverseZ*1.28,sampleZ);
    return vec4(texture2D(frame,at).rgb*weight,weight);
   }
   vec4 wheelTap(vec3 p,vec2 focal){
    vec2 uv=.5-focal*p.xy/p.z;
    float z=texture2D(sceneDepth,uv).r*2.-1.;
    float sampleZ=inverseProjection[2].w*z+inverseProjection[3].w;
    float weight=1.-smoothstep(.04,.075,-p.z-1./sampleZ);
    return vec4(texture2D(frame,uv).rgb*weight,weight);
   }
   // Rotate samples in the actual wheel plane, then project back to screen.
   // View-space depth keeps the fork and the rider in front of the streaks.
   bool wheelPixel(vec3 pos,vec4 hub,vec4 spin,inout vec3 color){
    if(spin.w<=0.)return false;
    vec3 delta=pos-hub.xyz;
    float side=dot(delta,spin.xyz);
    vec3 radial=delta-side*spin.xyz;
    float r2=dot(radial,radial)/(hub.w*hub.w);
    float halfWidth=mix(.049,.085,smoothstep(.50,.78,r2));
    if(abs(side)>halfWidth || r2>1.){
     // Between spokes depth belongs to the background. Intersect the rim
     // plane only when viewed from the side, and never over the outer tyre.
     float denom=dot(pos,spin.xyz);
     if(abs(denom)<.24*length(pos))return false;
     float t=dot(hub.xyz,spin.xyz)/denom;
     if(t<=0.||t>=1.)return false;
     radial=pos*t-hub.xyz;
     if(dot(radial,radial)>.65*hub.w*hub.w)return false;
     side=0.;
    }
    vec3 tangent=cross(spin.xyz,radial);
    vec3 center=hub.xyz+side*spin.xyz;
    vec2 focal=.5/vec2(inverseProjection[0][0],inverseProjection[1][1]);
    vec4 sum=vec4(color,1.);
    for(int i=1;i<=6;i++){
     if(i>pairs)break;
     float a=spin.w*float(i)/float(pairs);
     vec3 mid=center+cos(a)*radial,offset=sin(a)*tangent;
     vec3 p=mid+offset,q=mid-offset;
     sum+=wheelTap(p,focal);
     sum+=wheelTap(q,focal);
    }
    color=sum.rgb/sum.a;
    return true;
   }
   void main(){
    float depthAtPixel=texture2D(sceneDepth,sampleUV).r;
    vec4 view=inverseProjection*vec4(sampleUV*2.-1.,depthAtPixel*2.-1.,1.);
    vec3 pos=view.xyz/view.w;
    // Keep the road moving under the tyres and leave room for rider lean.
    float protect=1.;
    if(cockpit)protect=smoothstep(1.55,2.1,-pos.z);
    else if(blur>0.){
     vec3 p=viewToBike*(pos-bikeView);
     float width=mix(.16,.82,smoothstep(.08,1.25,p.y));
     float body=1.-smoothstep(width,width+.38,abs(p.x));
     body*=1.-smoothstep(1.20,1.65,abs(p.z));
     body*=smoothstep(.10,.24,p.y)*(1.-smoothstep(2.15,2.6,p.y));
     protect=1.-body;
    }
    vec3 color=texture2D(frame,sampleUV).rgb;
    vec4 old=previousClip*view;
    bool wheel=false;
    if(!cockpit){
     wheel=wheelPixel(pos,hubs[0],spins[0],color);
     if(!wheel)wheel=wheelPixel(pos,hubs[1],spins[1],color);
    }
    if(!wheel && blur>0. && old.w>0. && protect>0.){
     vec2 travel=(sampleUV-.5-.5*old.xy/old.w)*resolution*blur;
     float radius=length(travel);
     if(radius>.45){
      float span=min(radius,resolution.y*.038)*protect;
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
    if(useAO)color*=ambientVisibility(sampleUV,-pos.z);
    if(shafts>.001){
     vec3 dir=normalize(ray);
     float forward=max(0.,dot(dir,sunView));
     float facing=smoothstep(.18,.82,forward);
     float low=1.-smoothstep(.2,.85,dot(sunView,upView));
     vec3 tint=mix(vec3(1.,.88,.67),vec3(1.,.67,.34),low);
     vec2 beam=texture2D(beams,sampleUV).rg;
     float haze=beam.r*(.12+.54*pow(forward,5.));
     float streak=beam.g*(.24+.64*pow(forward,8.))*smoothstep(2.,16.,length(pos));
     float density=shafts*facing*(haze+streak)*smoothstep(1.5,5.,length(pos));
     // Only sky pixels can carry the bright centre, never a foreground ridge.
     float sky=step(.9999999,depthAtPixel);
     float core=sky*pow(forward,340.);
     density*=mix(1.,.52,sky);
     color=mix(color,mix(tint,vec3(1.,.97,.86),core),1.-exp(-density))+tint*.16*density;
    }
    if(useBloom)color=addBloom(color,sampleUV);
    gl_FragColor=vec4(color,1.);
   }`
 }));
 release(){
  this.history.reset();
  this.sunlight.release();
  this.ao.release();
  this.glow.release();
  this.uniforms.bloomInner.value=this.uniforms.bloomOuter.value=null;
  this.uniforms.occlusion.value=null;
  this.uniforms.beams.value=null;
  this.target?.dispose();
  this.target=undefined;
  this.uniforms.frame.value=this.uniforms.sceneDepth.value=null;
 }
 renderScene(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,amount:number,now:number,shafts=0,rig?:WheelRig,rear=0,front=0){
  const {hubs,spins}=this.uniforms;
  for(let i=0;i<2;i++)spins.value[i].w=rig?wheelArc(i===0?rear:front,rig.radii[i]):0;
  const spinning=spins.value[0].w>0||spins.value[1].w>0;
  if(!spinning&&!this.bloom&&!this.ambientOcclusion&&amount<=0&&shafts<=0){
   this.history.reset();
   renderer.render(scene,camera);
   return null;
  }
  camera.updateMatrixWorld();
  if(amount<=0)this.history.reset();
  const exposure=amount>0?this.history.advance(camera,now):0;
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
  // The scene draw updated both wheel transforms, including suspension and steering.
  if(rig&&spinning)for(let i=0;i<2;i++){
   const spin=spins.value[i];
   if(!spin.w)continue;
   const m=this.bikeRotation.multiplyMatrices(camera.matrixWorldInverse,rig.wheels[i].matrixWorld).elements;
   hubs.value[i].set(m[12],m[13],m[14],rig.radii[i]);
   const scale=Math.hypot(m[0],m[1],m[2]);
   spin.set(m[0]/scale,m[1]/scale,m[2]/scale,spin.w);
  }
  this.uniforms.frame.value=target.texture;
  this.uniforms.sceneDepth.value=target.depthTexture;
  this.uniforms.resolution.value.set(width,height);
  // A cut needs a sharp composite even though the scene is already offscreen.
  return amount*exposure;
 }
 render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sun:T.DirectionalLight,bike:T.Vector3|null,blur:number|null,shafts:number,quality:Quality,heading=0,pitch=0){
  const u=this.uniforms;
  u.shafts.value=sun.shadow.map?shafts:0;
  u.pairs.value=blurPairs[quality];
  u.blur.value=blur??0;
  if(blur===null)return;
  u.inverseProjection.value.copy(camera.projectionMatrixInverse);
  u.sunView.value.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse);
  u.upView.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
  if(bike)u.bikeView.value.copy(bike).setY(bike.y+.95).applyMatrix4(camera.matrixWorldInverse);
  const close=!!bike&&u.bikeView.value.length()<2.6;
  if(bike&&!close&&blur>0){
   u.bikeView.value.copy(bike).applyMatrix4(camera.matrixWorldInverse);
   this.bikeRotation.makeRotationFromEuler(this.bikeAngles.set(-pitch,heading,0));
   u.viewToBike.value.setFromMatrix4(this.bikeRotation.premultiply(camera.matrixWorldInverse)).transpose();
  }else u.bikeView.value.set(0,100,0);
  u.cockpit.value=close;
  const clear=renderer.autoClear,reset=renderer.info.autoReset;
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  try{
   u.useBloom.value=this.bloom;
   if(this.bloom&&u.frame.value){
    const [inner,,outer]=this.glow.render(renderer,u.frame.value,quality);
    u.bloomInner.value=inner.texture;
    u.bloomOuter.value=outer.texture;
    u.bloomStep.value.set(1/outer.width,1/outer.height);
   }
   u.useAO.value=this.ambientOcclusion;
   if(this.ambientOcclusion&&u.sceneDepth.value)
    u.occlusion.value=this.ao.render(renderer,camera,u.sceneDepth.value,quality);
   if(u.shafts.value&&u.sceneDepth.value)
    u.beams.value=this.sunlight.render(renderer,camera,sun,u.sunView.value,u.sceneDepth.value,quality==='alto');
   this.quad.render(renderer);
  }
  finally{renderer.autoClear=clear;renderer.info.autoReset=reset}
 }
}
