import type {WebGLRenderer} from 'three';
export class PerformancePanel{
 // Available in production too, so players can report real numbers: ?debug-performance
 readonly enabled=new URLSearchParams(location.search).has('debug-performance');
 worldMs=0;physicsMs=0;npcMs=0;renderMs=0;assetMs=0;
 private frames=0;private elapsedMs=0;private totalCalls=0;private totalTriangles=0;
 private samples=new Float64Array(240);private cursor=0;private count=0;private next=0;private start=0;
 private element?:HTMLPreElement;
 latest:Record<string,number>={};
 constructor(){if(!this.enabled)return;this.element=document.createElement('pre');this.element.id='performance-panel';this.element.style.cssText='position:fixed;top:8px;left:8px;z-index:10000;background:#071c22e8;color:#d8fff4;padding:12px;font:12px monospace;pointer-events:none';document.body.append(this.element)}
 begin(){if(!this.enabled)return;this.start=performance.now();this.physicsMs=this.npcMs=0}
 end(renderer:WebGLRenderer,frameMs:number,world:{generationMs?:number;maxGenerationStepMs?:number;chunkCount:number;activeChunks:number;colliderMs:number;queue:{pending:number;lastMs:number;maxStepMs:number}},npc:{preparationMs:number;activeCount:number;preparingCount:number}){
  if(!this.enabled)return;
  if(frameMs>0){
   this.frames++;this.elapsedMs+=frameMs;this.totalCalls+=renderer.info.render.calls;this.totalTriangles+=renderer.info.render.triangles;
   this.samples[this.cursor++%240]=frameMs;this.count=Math.min(240,this.count+1);
  }
  const now=performance.now();if(now<this.next)return;this.next=now+250;
  let max=0,total=0;for(let i=0;i<this.count;i++){max=Math.max(max,this.samples[i]);total+=this.samples[i]}
  const heap=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize;
  this.latest={fps:total?1000*this.count/total:0,frameMs:total/Math.max(1,this.count),frames:this.frames,elapsedMs:this.elapsedMs,totalCalls:this.totalCalls,totalTriangles:this.totalTriangles,peakMs:max,cpuMs:now-this.start,worldMs:this.worldMs,physicsMs:this.physicsMs,npcMs:this.npcMs,renderMs:this.renderMs,assetMs:this.assetMs,colliderMs:world.colliderMs,pixelRatio:renderer.getPixelRatio(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,chunks:world.chunkCount,active:world.activeChunks,npcs:npc.activeCount,preparing:npc.preparingCount,tasks:world.queue.pending,loadingMs:world.queue.lastMs,maxTaskMs:world.queue.maxStepMs,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,heapMiB:heap?heap/1048576:0};
  this.latest.generationMs=world.generationMs??0;this.latest.generationStepMs=world.maxGenerationStepMs??0;this.latest.npcPrepareMs=npc.preparationMs;
  this.element!.textContent=Object.entries(this.latest).map(([key,value])=>`${key}: ${value.toFixed(2)}`).join('\n');
 }
}
