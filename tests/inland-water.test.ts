import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {dam} from '../src/alem-da-rodovia';
import {height,ground,deepWater,creekX,lakes,waterSurfaceAt,terrain} from '../src/terrain';
import {shoreline as seaShore} from '../src/coast';
import {OnFoot} from '../src/on-foot';
import {river,riverWidth,riverX,waterY,horizons,creekWidth,creekHalfLength} from '../src/map-layout';
import {Ride} from '../src/riding';
import {enableShadows} from '../src/graphics';
import {basins,reservoir,tailwater,shoreline} from '../src/interior-terrain';
import {interiorWaters} from '../src/interior-scenery';
import {inlandWater,channelGeometry} from '../src/inland-water';

test('animated channel edges end inside the banks or the receiving lake',()=>{
 const creek:T.Vector3[]=[];
 const centre=horizons.creek.z;
 for(let z=Math.ceil((centre-creekHalfLength)/8)*8;z<=centre+creekHalfLength+8;z+=8)
  creek.push(new T.Vector3(creekX(z),42,z));
 for(const [points,width] of [[river,riverWidth],[creek,creekWidth]] as const){
  const geometry=channelGeometry(points,width),p=geometry.attributes.position;
  const columns=p.count/points.length;
  function check(x:number,y:number,z:number){
   if(lakes.some(l=>Math.hypot(x-l.x,z-l.z)<l.r&&y===12))return;
   assert.ok(height(x,z)>y+.075,'exposed water edge at '+x+', '+z);
  }
  for(const edge of [0,columns-1]){
   for(let i=edge+columns;i<p.count;i+=columns)for(let t=0;t<=1;t+=.25){
    const a=new T.Vector3().fromBufferAttribute(p,i-columns);
    const b=new T.Vector3().fromBufferAttribute(p,i);
    a.lerp(b,t);check(a.x,a.y,a.z);
   }
  }
  for(const row of [0,p.count-columns])for(let i=row;i<row+columns;i++)check(p.getX(i),p.getY(i),p.getZ(i));
  geometry.dispose();
 }
});

test('riders can enter the deep riverbed from either bank',()=>{
 const z=200,x=riverX(z);
 for(const side of [-1,1]){
  assert.ok(height(x+side*17,z)<waterY(z)-1);
  assert.ok(deepWater(x+side*17,z));
  assert.ok(!deepWater(x+side*26,z));
  const bike=new Ride();
  bike.x=x+side*28;bike.z=z;bike.heading=-side*Math.PI/2;bike.contact();
  for(let i=0;i<30;i++){
   bike.speed=22;bike.step(1/60,0,0,0,[]);
   assert.equal(bike.impact,0);
  }
  assert.ok(deepWater(bike.x,bike.z));
  assert.ok(Math.abs(bike.x-x)<19);
 }
});

test('bikes and walkers move through deep sea, lake and reservoir water on the bed',()=>{
 for(const {x,z} of [{x:seaShore(0)+12,z:0},...lakes,reservoir]){
  assert.ok(deepWater(x,z));
  assert.ok(ground(x,z)<waterSurfaceAt(x,z)!);
  const bike=new Ride();
  bike.x=x;bike.z=z;bike.heading=Math.PI/2;bike.contact();
  bike.speed=6;
  for(let i=0;i<15;i++)bike.step(1/60,0,0,0,[]);
  assert.ok(bike.x>x+1);
  assert.equal(bike.impact,0);
  bike.speed=0;
  const foot=new OnFoot();
  assert.ok(foot.mount(bike,[]));
  for(let i=0;i<90;i++)foot.step(1/60,bike,0,0,[]);
  const start=foot.x;
  for(let i=0;i<60;i++)foot.step(1/60,bike,1,0,[]);
  assert.ok(foot.x>start+2);
 }
});

test('the visible riverbed has a mineral tint instead of meadow green',()=>{
 const z=200,x=Math.round(riverX(z)/8)*8;
 const bed=terrain(x,z,16);
 try{
  const {position,color}=bed.geometry.attributes;
  assert.ok(position.getY(4)<waterY(z));
  assert.ok(color.getX(4)>color.getY(4)&&color.getY(4)>color.getZ(4));
 }finally{bed.geometry.dispose();bed.material.dispose()}
});

test('dam crest stays dry and level between the two shorelines',()=>{
 assert.ok(shoreline(reservoir).every(p=>p.z<=dam.z-12));
 assert.ok(shoreline(tailwater).every(p=>p.z>=dam.z+20));
 for(let dx=-300;dx<=300;dx+=10){
  assert.equal(height(dam.x+dx,dam.z),dam.level+5);
  assert.equal(deepWater(dam.x+dx,dam.z),false);
 }
 assert.equal(deepWater(dam.x+208,dam.z+110),false);
});

test('spillway moves and lands in deep water below the dam',()=>{
 const scene=new T.Scene(),update=interiorWaters(scene,inlandWater().lake);
 const curtain=scene.getObjectByName('Cascatas') as T.Mesh;
 const pos=curtain.geometry.attributes.position;
 const point=(i:number)=>curtain.localToWorld(new T.Vector3().fromBufferAttribute(pos,i));
 update(dam.x,dam.z,1000);
 const lip=point(0),end=point(pos.count-1);
 assert.ok(Math.abs(lip.y-reservoir.level)<1);
 assert.ok(Math.abs(end.y-tailwater.level)<1);
 assert.ok(deepWater(end.x,end.z));
 update(dam.x,dam.z,1500);
 assert.ok(point(0).distanceTo(lip)>0);
 update(dam.x+1200,dam.z,2000);
 assert.equal(curtain.parent!.visible,false);
});

test('river sections share their banks and water animation clock',()=>{
 const a=new T.Vector3(0,2,0),b=new T.Vector3(2,1,10),c=new T.Vector3(3,0,20);
 const left=channelGeometry([a,b],20),right=channelGeometry([b,c],20);
 for(const key of ['position','color']){
  const data=left.attributes[key].array;
  assert.deepEqual(data.slice(data.length/2),right.attributes[key].array.slice(0,data.length/2));
 }
 assert.ok(left.attributes.normal.getY(0)>0);
 const water=inlandWater();
 const shaders=[water.lake,water.river,water.stream,water.ford,water.pool,water.sea].map(mat=>{
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.match(shader.fragmentShader,/normal=normalize\(normal\+ripple\)/);
  return shader;
 });
 water.update(1500);
 for(const shader of shaders){
  assert.equal(shader.uniforms.waterTime.value,1.5);
  assert.equal(shader.uniforms.wakes.value,water.rings);
 }
});

test('farm ponds receive shadows without casting an opaque shadow on the bed',()=>{
 const scene=new T.Scene(),water=inlandWater();
 interiorWaters(scene,water.lake,water.ford);
 enableShadows(scene);
 for(const basin of basins.filter(b=>b!==reservoir&&b!==tailwater)){
  const pond=scene.children.find((o):o is T.Mesh=>o instanceof T.Mesh&&o.material===water.lake&&
   new T.Box3().setFromObject(o).containsPoint(new T.Vector3(basin.x,Math.fround(basin.level),basin.z)));
  assert.ok(pond);
  assert.equal(pond.castShadow,false);
  assert.equal(pond.receiveShadow,true);
  const pos=pond.geometry.attributes.position;
  for(let i=1;i<pos.count;i++)assert.ok(height(pos.getX(i),pos.getZ(i))>basin.level);
 }
});
