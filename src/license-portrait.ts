import * as T from 'three';
import type {createRider} from './rider';

// Render only the rider's current outfit and helmet, without changing the gameplay camera.
export function portrait(renderer:T.WebGLRenderer,rider:ReturnType<typeof createRider>){
 const canvas=document.createElement('canvas');canvas.width=144;canvas.height=176;
 canvas.setAttribute('aria-label','Foto do piloto');
 const scene=new T.Scene(),body=rider.anatomy.chest.clone();
 body.position.set(0,0,0);body.rotation.set(0,0,0);
 body.traverse(o=>{
  if(o.name==='Head'){o.visible=true;o.rotation.set(0,0,0)}
 });
 const key=new T.DirectionalLight(0xfff2de,2.5);key.position.set(-2,4,4);
 scene.add(body,key,new T.HemisphereLight(0xffffff,0xb2c5cb,2));
 scene.background=new T.Color(0xc1dcd4);
 const camera=new T.OrthographicCamera(-.27,.27,.33,-.33,.01,4);
 camera.layers.enableAll();camera.position.set(.38,.29,1.5);camera.lookAt(0,.22,0);
 const target=new T.WebGLRenderTarget(canvas.width,canvas.height,{colorSpace:T.SRGBColorSpace});
 const prev=renderer.getRenderTarget(),pixels=new Uint8Array(canvas.width*canvas.height*4);
 try{
  renderer.setRenderTarget(target);renderer.render(scene,camera);
  renderer.readRenderTargetPixels(target,0,0,canvas.width,canvas.height,pixels);
 }finally{renderer.setRenderTarget(prev);target.dispose()}
 const ctx=canvas.getContext('2d')!,frame=ctx.createImageData(canvas.width,canvas.height),stride=canvas.width*4;
 for(let y=0;y<canvas.height;y++)frame.data.set(pixels.subarray(y*stride,(y+1)*stride),(canvas.height-1-y)*stride);
 ctx.putImageData(frame,0,0);
 return canvas;
}
