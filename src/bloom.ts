import * as T from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import type {Quality} from './graphics-quality';

// The scene target already contains display values. Extract bright pixels
// before averaging so small headlights survive the first reduction.
const fragmentShader=`
 varying vec2 at;
 uniform sampler2D source;
 uniform vec2 stepUV;
 uniform bool extract;
 vec3 sampleLight(vec2 uv){
  vec3 c=texture2D(source,uv).rgb;
  if(!extract)return c;
  float peak=max(c.r,max(c.g,c.b));
  float brightness=dot(c,vec3(.25,.62,.13));
  float mask=smoothstep(.76,.98,brightness);
  return c*c*max(mask,.32*smoothstep(.95,1.,peak)*smoothstep(.45,.95,brightness));
 }
 void main(){
  vec2 d=stepUV;
  vec3 sum=sampleLight(at+d)+sampleLight(at-d)
          +sampleLight(at+vec2(d.x,-d.y))+sampleLight(at+vec2(-d.x,d.y));
  gl_FragColor=vec4(.25*sum,1.);
 }`;

export class Bloom {
 private levels=Array.from({length:3},()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}));
 private uniforms={source:{value:null as T.Texture|null},stepUV:{value:new T.Vector2()},extract:{value:false}};
 private quad=new FullScreenQuad(new T.ShaderMaterial({
  uniforms:this.uniforms,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader
 }));
 render(renderer:T.WebGLRenderer,frame:T.Texture,quality:Quality){
  const {width,height}=renderer.domElement;
  const previous=renderer.getRenderTarget();
  const base=quality==='ultra-baixo'?6:4;
  const u=this.uniforms;
  try{
   for(let i=0;i<this.levels.length;i++){
    const target=this.levels[i],scale=base*(1<<i);
    target.setSize(Math.ceil(width/scale),Math.ceil(height/scale));
    u.extract.value=i===0;
    u.source.value=i===0?frame:this.levels[i-1].texture;
    const offset=i===0?.25:.57;
    u.stepUV.value.set(offset/target.width,offset/target.height);
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
   }
  }finally{renderer.setRenderTarget(previous)}
  return this.levels;
 }
 release(){
  for(const level of this.levels)level.dispose();
  this.uniforms.source.value=null;
 }
}

export const bloomShader=`
 uniform bool useBloom;
 uniform sampler2D bloomInner,bloomOuter;
 uniform vec2 bloomStep;
 vec3 halo(sampler2D image,vec2 uv,vec2 d){
  return .25*(texture2D(image,uv+d).rgb+texture2D(image,uv-d).rgb
    +texture2D(image,uv+vec2(d.x,-d.y)).rgb+texture2D(image,uv+vec2(-d.x,d.y)).rgb);
 }
 vec3 addBloom(vec3 color,vec2 uv){
  vec3 glow=.38*halo(bloomInner,uv,bloomStep*.34)+.62*halo(bloomOuter,uv,bloomStep*.72);
  return color+.78*glow*(1.-clamp(color,0.,1.));
 }`;
