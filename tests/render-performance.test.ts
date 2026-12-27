import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {StaticCell,RenderView} from '../src/render-cells';
import {TrafficView} from '../src/traffic-view';
import {PerformancePanel} from '../src/performance-panel';

test('static bounds include scaled instances away from the origin, not unused slots',()=>{
 const cell=new StaticCell(),batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);
 batch.count=1;
 batch.setMatrixAt(0,new T.Matrix4().makeScale(6,2,4).setPosition(500,1,-20));
 cell.add(batch);cell.freeze();
 assert.ok(cell.bounds.containsPoint(new T.Vector3(503,2,-18)));
 assert.ok(!cell.bounds.containsPoint(new T.Vector3()));
 const camera=new T.PerspectiveCamera(60,1,.1,50);
 camera.position.x=500;
 const view=new RenderView().set(camera);
 assert.ok(view.frustum.intersectsBox(cell.bounds));
 assert.ok(view.frustum.intersectsObject(batch));
 assert.equal(view.contains(500,0,-60,1),false);
 camera.rotation.y=Math.PI;
 view.set(camera);
 assert.equal(view.frustum.intersectsBox(cell.bounds),false);
 assert.equal(view.frustum.intersectsObject(batch),false);
});

test('culling a car leaves the authoritative pose and obstacle intact',()=>{
 const scene=new T.Scene(),view=new TrafficView(scene),eye=new T.Vector3();
 view.receive({at:1,cars:[[1,0,0,12,150,0,0,7]]});
 view.render(121,eye);
 const before=view.crashObstacles();
 assert.equal(before.length,1);
 view.inView=()=>false;
 view.render(121,eye);
 assert.equal(scene.children[0].visible,false);
 assert.deepEqual(view.crashObstacles(),before);
 view.inView=()=>true;
 view.render(121,eye);
 assert.equal(scene.children[0].visible,true);
 view.clear();
 assert.deepEqual(view.crashObstacles(),[]);
});

test('panel counts presented intervals, including long frames, and all render passes',t=>{
 t.mock.method(performance,'now',()=>clock);
 let clock=0;
 Object.assign(globalThis,{location:{search:'?debug-performance'},document:{createElement:()=>({style:{}}),body:{append(){}}}});
 t.after(()=>{Reflect.deleteProperty(globalThis,'location');Reflect.deleteProperty(globalThis,'document')});
 const panel=new PerformancePanel();
 const info={render:{calls:2,triangles:4},memory:{geometries:1,textures:1}};
 const renderer={info,getPixelRatio:()=>1} as T.WebGLRenderer;
 const world={chunkCount:0,activeChunks:0,colliderMs:0,queue:{pending:0,lastMs:0,maxStepMs:0}};
 const npc={preparationMs:0,activeCount:0,preparingCount:0};
 for(const dt of [0,60,240]){
  clock+=dt;
  panel.end(renderer,dt,world,npc);
 }
 assert.equal(panel.latest.frames,2);
 assert.equal(panel.latest.frameMs,150);
 assert.equal(panel.latest.fps,1000/150);
 assert.equal(panel.latest.totalCalls,4);
 assert.equal(panel.latest.totalTriangles,8);
});
