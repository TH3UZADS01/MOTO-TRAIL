import * as T from 'three';
import type {Ride} from './riding';

export const REAR_MIRROR_DEFAULTS={width:512,height:256,fps:20,mountHeight:1.55,fov:78,far:900} as const;
export const REAR_MIRROR_WIDTHS=[256,512,768] as const;
export const LOCAL_BIKE_LAYER=1;

export function assignLocalBikeLayer(root:T.Object3D){root.traverse(object=>object.layers.set(LOCAL_BIKE_LAYER))}
export function enableLocalBikeLayer(camera:T.Camera){camera.layers.enable(LOCAL_BIKE_LAYER)}

type MirrorRenderer=Pick<T.WebGLRenderer,'autoClear'|'clear'|'compileAsync'|'getScissor'|'getScissorTest'|'getViewport'|'getRenderTarget'|'render'|'setRenderTarget'|'setScissor'|'setScissorTest'|'setViewport'|'shadowMap'>;
type MirrorOptions={enabled?:boolean;fps?:number;width?:number};

export function updateRearViewCamera(camera:T.PerspectiveCamera,ride:Ride){
 camera.position.set(ride.x,ride.y+REAR_MIRROR_DEFAULTS.mountHeight,ride.z);
 camera.rotation.order='YXZ';
 camera.rotation.set(-ride.pitch,ride.heading,-ride.lean,'YXZ');
 camera.updateMatrixWorld(true);
}

export function rearMirrorCaptureDue(lastCapture:number,now:number,fps:number){return now-lastCapture>=1000/fps}

export function createMirroredQuadGeometry(){
 const geometry=new T.PlaneGeometry(2,2),uv=geometry.getAttribute('uv');
 for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
 uv.needsUpdate=true;
 return geometry;
}

export class RearViewMirror {
 readonly camera=new T.PerspectiveCamera(REAR_MIRROR_DEFAULTS.fov,2,.1,REAR_MIRROR_DEFAULTS.far);
 private target:T.WebGLRenderTarget;
 private readonly displayScene=new T.Scene();
 private readonly displayCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
 private readonly displayMaterial:T.MeshBasicMaterial;
 private readonly viewport=new T.Vector4();
 private readonly scissor=new T.Vector4();
 private enabled:boolean;
 private active=false;
 private physical=false;
 private fps:number;
 private lastCapture=-Infinity;
 private rect?:DOMRect;
 private observer?:ResizeObserver;
 private readonly measure=()=>{
  this.rect=this.showing?this.element.getBoundingClientRect():undefined;
 };
 private readonly scheduleMeasure=()=>{
  if(!this.showing)return;
  // Re-observe for position-only media query changes as well as size changes.
  this.observer?.unobserve(this.element);
  this.observer?.observe(this.element);
 };
 private width:number;

 constructor(private readonly renderer:MirrorRenderer,private readonly element:HTMLElement,options:MirrorOptions={}){
  this.camera.layers.disable(LOCAL_BIKE_LAYER);
  this.enabled=options.enabled??true;
  this.fps=options.fps??REAR_MIRROR_DEFAULTS.fps;
  this.width=options.width??REAR_MIRROR_DEFAULTS.width;
  this.validateFps(this.fps);
  this.validateWidth(this.width);
  this.target=this.createTarget(this.width);
  this.displayMaterial=new T.MeshBasicMaterial({map:this.target.texture,depthTest:false,depthWrite:false,toneMapped:false});
  this.displayScene.add(new T.Mesh(createMirroredQuadGeometry(),this.displayMaterial));
  this.displayCamera.position.z=1;
  if(typeof ResizeObserver!=='undefined'){
   this.observer=new ResizeObserver(this.measure);
   window.addEventListener('resize',this.scheduleMeasure);
  }
  this.syncVisibility();
 }

 setConfiguration(options:Pick<MirrorOptions,'fps'|'width'>){
  if(options.fps!==undefined){this.validateFps(options.fps);this.fps=options.fps}
  if(options.width!==undefined&&options.width!==this.width){
   this.validateWidth(options.width);
   this.target.dispose();
   this.width=options.width;
   this.target=this.createTarget(this.width);
   this.displayMaterial.map=this.target.texture;
   this.displayMaterial.needsUpdate=true;
   this.lastCapture=-Infinity;
  }
 }

 setEnabled(enabled:boolean){this.enabled=enabled;this.lastCapture=-Infinity;this.syncVisibility()}
 setActive(active:boolean){this.active=active;if(active)this.lastCapture=-Infinity;this.syncVisibility()}

 setViewDistance(distance:number){
  const far=Math.min(REAR_MIRROR_DEFAULTS.far,distance);
  if(this.camera.far===far)return;
  this.camera.far=far;
  this.camera.updateProjectionMatrix();
 }

 async prepare(scene:T.Scene){
  if(!this.enabled)return;
  const previousTarget=this.renderer.getRenderTarget();
  this.renderer.setRenderTarget(this.target);
  let compiled:Promise<T.Object3D>;
  try{
   compiled=this.renderer.compileAsync(scene,this.camera);
  }finally{
   this.renderer.setRenderTarget(previousTarget);
  }
  await compiled;
 }

 warmDraw(scene:T.Scene){
  if(!this.enabled)return;
  const previous=this.renderer.getRenderTarget();
  try{
   this.renderer.setRenderTarget(this.target);
   this.renderer.setScissor(0,0,2,2);
   this.renderer.setScissorTest(true);
   this.renderer.render(scene,this.camera);
   this.renderer.setRenderTarget(previous);
   this.renderer.render(this.displayScene,this.displayCamera);
  }finally{this.renderer.setRenderTarget(previous)}
 }

 get showing(){return this.enabled&&this.active}
 get texture(){return this.target.texture}
 get capturing(){return this.physical||this.showing}
 setPhysical(visible:boolean){
  if(visible&&!this.capturing)this.lastCapture=-Infinity;
  this.physical=visible;
 }
 capture(scene:T.Scene,ride:Ride,now:number,shadowLight?:T.DirectionalLight,beforeRender?:(camera:T.Camera)=>void){
  if(!this.capturing||!rearMirrorCaptureDue(this.lastCapture,now,this.fps))return;
  updateRearViewCamera(this.camera,ride);
  const viewport=this.renderer.getViewport(this.viewport);
  const scissor=this.renderer.getScissor(this.scissor);
  const scissorTest=this.renderer.getScissorTest();
  const shadowAutoUpdate=this.renderer.shadowMap.autoUpdate;
  const updateMatrices=scene.matrixWorldAutoUpdate;
  const previousTarget=this.renderer.getRenderTarget();
  try{
   this.renderer.setRenderTarget(this.target);
   this.renderer.setScissorTest(false);
   // Reuse the shadow map generated by the main view this frame.
   this.renderer.shadowMap.autoUpdate=false;
   if(!this.renderer.autoClear)this.renderer.clear();
   beforeRender?.(this.camera);
   // The main camera just refreshed this scene. Culling only toggles visibility.
   if(beforeRender)scene.matrixWorldAutoUpdate=false;
   this.renderer.render(scene,this.camera);
  }finally{
   scene.matrixWorldAutoUpdate=updateMatrices;
   this.renderer.setRenderTarget(previousTarget);
   this.renderer.setViewport(viewport);
   this.renderer.setScissor(scissor);
   this.renderer.setScissorTest(scissorTest);
   this.renderer.shadowMap.autoUpdate=shadowAutoUpdate;
  }
  this.lastCapture=now;
 }

 renderOverlay(){
  if(!this.enabled||!this.active)return;
  // ResizeObserver reads the fixed HUD slot after CSS layout. Never force
  // the browser to lay out the entire HUD in the middle of the first draw.
  const rect=this.observer?this.rect:this.element.getBoundingClientRect();
  if(!rect||rect.width<=0||rect.height<=0)return;
  const viewport=this.renderer.getViewport(this.viewport);
  const scissor=this.renderer.getScissor(this.scissor);
  const scissorTest=this.renderer.getScissorTest();
  const autoClear=this.renderer.autoClear;
  const x=rect.left,y=window.innerHeight-rect.bottom;
  try{
   this.renderer.autoClear=false;
   this.renderer.setViewport(x,y,rect.width,rect.height);
   this.renderer.setScissor(x,y,rect.width,rect.height);
   this.renderer.setScissorTest(true);
   this.renderer.render(this.displayScene,this.displayCamera);
  }finally{
   this.renderer.setViewport(viewport);
   this.renderer.setScissor(scissor);
   this.renderer.setScissorTest(scissorTest);
   this.renderer.autoClear=autoClear;
  }
 }

 dispose(){
  if(this.observer){
   this.observer.disconnect();
   window.removeEventListener('resize',this.scheduleMeasure);
  }
  this.target.dispose();this.displayMaterial.dispose();this.displayScene.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose()})
 }

 private createTarget(width:number){
  const target=new T.WebGLRenderTarget(width,width/2,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
  target.texture.colorSpace=T.SRGBColorSpace;
  return target;
 }

 private validateFps(fps:number){if(!Number.isFinite(fps)||fps<1||fps>60)throw new RangeError('Rear mirror FPS must be between 1 and 60.')}
 private validateWidth(width:number){if(!REAR_MIRROR_WIDTHS.some(value=>value===width))throw new RangeError(`Rear mirror width must be one of ${REAR_MIRROR_WIDTHS.join(', ')}.`)}
 private syncVisibility(){
  this.element.classList.toggle('hidden',!this.showing);
  if(this.showing)this.scheduleMeasure();
  else{this.rect=undefined;this.observer?.unobserve(this.element)}
 }
}
