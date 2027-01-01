import {keepTree} from './biomes';
import {addShrubs,shrubPose} from './shrubs';
import {addRocks} from './rocks';
import {BroadleafBatch} from './broadleaf';
import {addGroves,type TreePose} from './tree-lod';
import {natureMaterial} from './nature-materials';
import * as T from 'three';
import type {Obstacle} from './obstacle';
import {floors} from './floors';

type Point={x:number;z:number};
const tau=2*Math.PI;
const yaw=-Math.atan2(27,18);
const radius=(a:number)=>1+.045*Math.sin(5*a)+.035*Math.cos(3*a);

// Local +Z faces the trail. The edge of the pool and the lookout share one datum.
export function waterfall(site:Point,level:number,hits:Obstacle[],fixtures:T.Vector3[],poolMaterial?:T.Material){
 const group=new T.Group();
 group.name='Cachoeira · mirante';
 group.position.set(site.x+27,level,site.z-18);
 group.rotation.y=yaw;
 const world=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyQuaternion(group.quaternion).add(group.position);
 const wall=(x:number,z:number,w:number,d:number,angle=0)=>{
  const p=world(x,0,z);
  hits.push({x:p.x,z:p.z,r:Math.hypot(w,d)/2,halfX:w/2,halfZ:d/2,angle:yaw+angle});
 };
 let seed=751;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const primitives={
  stone:new T.IcosahedronGeometry(.5,0),
  crag:new T.CylinderGeometry(.45,.56,1,7,1,false,.25),
  beam:new T.BoxGeometry(),leaf:new T.ConeGeometry(.5,1,5)
 };
 const shapes={...primitives,trunk:primitives.crag,crown:primitives.stone,fixture:primitives.crag,flower:primitives.stone};
 type Shape=keyof typeof shapes;
 const batches=new Map<Shape,{matrix:T.Matrix4;color:T.Color}[]>();
 function part(shape:Shape,color:number,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0,rx=0){
  const matrix=new T.Matrix4().compose(new T.Vector3(x,y,z),
   new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(w,h,d));
  const batch=batches.get(shape)??[];
  batch.push({matrix,color:new T.Color(color).multiplyScalar(.83+rand()*.3)});
  batches.set(shape,batch);
 }
 const foliage=[0x275d3d,0x43773e,0x6b923c,0x93ac48];
 const stone=[0x605954,0x766857,0x504e46,0x8c7963];
 const trees:TreePose[]=[],shrubs:TreePose[]=[];
 function shrub(x:number,y:number,z:number,w:number,h:number,angle=0){
  shrubs.push(shrubPose(x,y-h*.5,z,w,h,angle));
  rand(); // Retain the original tint draw so later rocks and trees stay put.
 }
 function tree(x:number,y:number,z:number,h:number,bloom=0){
  if(!bloom){
   const p=world(x,y,z);
   if(keepTree(p.x,p.z))trees.push({x,y,z,scale:h/8,angle:x*.73+z*.41,color:0xffffff});
   // Keep subsequent cliff and pool placement deterministic. The old trunk
   // and centre used two random draws, then four for each of five branches.
   for(let i=0;i<22;i++)rand();
   return;
  }
  part('trunk',0x5a3927,x,y+h*.35,z,h*.09,h*.8,h*.1);
  for(let i=0;i<6;i++){
   const a=i*2.4,r=i===0?0:h*(.13+rand()*.13);
   const xx=x+r*Math.sin(a),zz=z+r*Math.cos(a);
   if(i)part('trunk',0x59392c,(x+xx)/2,y+h*.56,(z+zz)/2,.25,h*.39,.25,a,0,.67);
   part('crown',bloom||foliage[i%3],xx,y+h*(i===0?.9:.7+rand()*.12),zz,h*.54,h*.46,h*.52,a);
  }
 }
 // Overlapping strata form the cliff, with a projecting shelf for the lower drop.
 for(let i=-5;i<=5;i++){
  const x=i*4.7,top=19-2.45*Math.abs(i)+rand()*2;
  const z=-13+Math.abs(i)*1.4;
  for(let j=0;j<4;j++){
   const h=top/4;
   part('crag',stone[(j+Math.abs(i))%4],x+rand()-.5,(j+.37)*h,z-j*.28,8+rand(),h*1.42,10+rand()*2,rand()*.4,.06-rand()*.12);
  }
  shrub(x,top,z-1,9,2.8);
  tree(x,top,z-2,4+rand()*5);
  wall(x,z,5.4,9.8);
 }
 for(let i=-3;i<=3;i++){
  const x=i*4.1,h=Math.abs(i)<2?7:8+rand()*3;
  part('crag',0x494b44,x,h*.46,-5.9,7,h*1.14,7,rand()*.6);
  part('crag',0x726855,x,h-.5,-5.9,7.4,1.05,7.5,rand()*.45);
  if(Math.abs(i)>1)tree(x,h,-6,4.5);
 }
 wall(0,-6,30,8);
 for(const side of [-1,1]){
  for(let i=0;i<22;i++){
   const x=side*(15+rand()*12),z=-8+rand()*22,h=2+rand()*5;
   part('stone',stone[i%4],x,h*.24,z,h*1.45,h,h*1.25,rand()*tau);
   shrub(x,h*.58,z,h*1.25,h*.38,rand()*tau);
   wall(x,z,h*.85,h*.8);
   if(i%3===0)tree(x,h*.55,z,h+4,i===3?(side<0?0xffba20:0xe87391):0);
  }
 }
 // An irregular turquoise pool with shallow margins and concentric ripples.
 const basin=new T.BufferGeometry(),positions:number[]=[],colors:number[]=[],indices:number[]=[];
 for(let j=0;j<=28;j++)for(let i=0;i<=96;i++){
  const a=tau*i/96,r=j/28,s=r*radius(a);
  positions.push(15*s*Math.cos(a),.095,10*s*Math.sin(a));
  const tint=new T.Color(0x09666b).lerp(new T.Color(0x4dd6b4),r**2);
  if(j===28)tint.lerp(new T.Color(0xc7f1cb),.48);
  colors.push(...tint.multiplyScalar(.92+rand()*.15).toArray());
  const k=j*97+i;
  if(i&&j)indices.push(k-98,k-97,k,k-98,k,k-1);
 }
 basin.setIndex(indices);basin.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 basin.setAttribute('color',new T.Float32BufferAttribute(colors,3));basin.computeVertexNormals();
 const pool=new T.Mesh(basin,poolMaterial??new T.MeshStandardMaterial({vertexColors:true,roughness:.22,emissive:0x032023}));
 pool.name='Poço';group.add(pool);
 for(let i=0;i<88;i++){
  const a=tau*i/88,r=radius(a),x=15*r*Math.cos(a),z=10*r*Math.sin(a),s=.48+rand()*1.2;
  part('stone',stone[i%4],x,.1,z,s*1.7,s*.75,s*1.4,rand()*tau);
  if(i%2===0)wall(x,z,2.3,2.3);
  if(i%3===0&&Math.abs(x)>5){
   for(let j=0;j<9;j++)part('leaf',foliage[j%4],x*1.08,.44,z*1.1,.38,1+rand(),.22,j*2.4,0,rand()*1.25);
   for(let j=0;j<3;j++)part('flower',j?0xfb9b25:0xf66037,x*1.08+rand()-.5,.95,z*1.1+rand()-.5,.32,.39,.28);
  }
 }
 // Boardwalk, timber rails, benches and lanterns overlooking the water.
 const wood=0x925b38,rail=0x613b26;
 // Bridge the narrow gaps between planks with one support per section.
 for(const [start,count,width,top] of [[11.65,32,12,.0975],[19.33,18,7.2,.091]]){
  const p=world(0,top,start+(count-1)*.12);
  floors.slab(p.x,p.y,p.z,width,count*.24,yaw);
 }
 for(let i=0;i<32;i++)part('beam',wood,0,.043,11.65+i*.24,12,.109,.231);
 for(const side of [-1,1]){
  for(let i=0;i<18;i++)part('beam',wood,side*1.8,.036,19.33+i*.24,3.6,.11,.231);
  for(const z of [11.6,15.3,19]){
   part('beam',rail,side*5.9,.62,z,.19,1.22,.19);
  }
  for(const h of [.53,1.05]){
   part('beam',wood,side*5.9,h,15.3,.13,.13,7.5);
   part('beam',wood,side*2.95,h,11.6,5.9,.13,.13);
  }
  wall(side*5.9,15.3,.2,7.5);
  for(const dx of [-.9,.9])part('beam',rail,side*4+dx,.31,17.7,.15,.52,.56);
  for(let j=0;j<3;j++)part('beam',wood,side*4,.58,17.44+j*.22,2.45,.1,.2);
  for(const dx of [-.9,.9])part('beam',rail,side*4+dx,.82,18,.12,.7,.12);
  part('beam',wood,side*4,1.04,18,2.45,.28,.13);
  wall(side*4,17.7,2.45,.78);
  for(const z of [11.6,19]){
   const x=side*5.9;
   part('beam',rail,x,1.42,z,.16,2.85,.16);
   part('fixture',0x293533,x,3.17,z,.64,.2,.64);
   const bulb=new T.Mesh(new T.CylinderGeometry(.2,.17,.38,6),new T.MeshBasicMaterial({color:0xffde91}));
   bulb.position.set(x,2.91,z);group.add(bulb);fixtures.push(world(x,2.91,z));
  }
  for(let j=0;j<7;j++){
   const x=side*(9+rand()*10),z=16+rand()*8;
   tree(x,0,z,5+rand()*5,j===0?0xffc737:0);
   wall(x,z,.67,.67);
  }
 }
 wall(0,11.6,12,.19);part('beam',rail,0,.61,11.6,.2,1.22,.2);
 for(const x of [-3,3])part('beam',rail,x,.61,11.6,.17,1.22,.17);
 part('crag',0x514f43,0,15.45,-12.9,11,9.2,10);
 // Broken outcrops and hanging plants soften the exposed faces of the ledges.
 for(const side of [-1,1]){
  for(let i=0;i<36;i++){
   const upper=i>=22,x=side*((upper?4.8:6.2)+rand()*(upper?4:8));
   const y=upper?9+rand()*7:rand()*8,z=(upper?-7:-2)+rand()*1.4;
   const w=2+rand()*3,h=1+rand()*2;
   part('stone',stone[i%4],x,y,z,w,h,w,rand()*tau,.12);
   shrub(x,y+.36*h,z+.23*w,w*.85,h*.46,rand());
   for(let j=0;j<3;j++)part('leaf',foliage[j],x+rand()-.5,y,z+w*.38,.48,1+rand()*2,.5,0,Math.PI+rand()*.26);
  }
  for(let i=0;i<9;i++){
   const x=side*(5.6+rand()*6),z=1+rand()*2;
   part('stone',stone[i%4],x,.3,z,2+rand()*2,1+rand()*2,2.6,rand()*tau);
   shrub(x,.96,z,1.7,.97);
  }
 }
 const natural=new T.MeshStandardMaterial({roughness:.9,flatShading:true});
 for(const [shape,list] of batches){
  if(shape==='stone'){
   addRocks(group,list,true,'falls');
   continue;
  }
  const material=shape==='crag'?natureMaterial('moss'):
   shape==='trunk'?natureMaterial('bark'):shape==='leaf'||shape==='crown'?natureMaterial('leaves'):natural;
  const mesh=new T.InstancedMesh(shapes[shape],material,list.length);
  list.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
  mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
 }
 addShrubs(group,shrubs);
 addGroves(group,trees,BroadleafBatch);
 const flow=cascades(group);
 const sign=world(-5,0,22);
 return {group,sign,yaw,update(x:number,z:number,time:number){
  const d=Math.hypot(x-group.position.x,z-group.position.z);
  group.visible=d<650;
  if(d>175)return;
  const t=time*.001;
  flow(t);
  const pos=basin.attributes.position;
  for(let j=1;j<28;j++){
   const y=.095+.014*Math.sin(j*1.8-t*3);
   for(let i=0;i<=96;i++)pos.setY(j*97+i,y);
  }
  pos.needsUpdate=true;
 }};
}

type Stream={x:number;y:number;z:number;w:number;drop:number;reach:number};
function cascades(group:T.Group){
 // Each ribbon follows a ballistic arc from its ledge. Time along the arc
 // drives both the streaks of whitewater and the widening at impact.
 return flowingDrops(group,[
  {x:-1.5,y:20,z:-10.2,w:4.4,drop:13,reach:6.7},
  {x:1.75,y:19.96,z:-10.1,w:1.65,drop:13,reach:6.2},
  {x:-3.6,y:7.05,z:-4,w:2.15,drop:7.1,reach:5.9},
  {x:.05,y:7.1,z:-4.1,w:4.2,drop:7.2,reach:6.6},
  {x:3.8,y:7.03,z:-4,w:1.9,drop:7.1,reach:5.3}
 ]);
}
export function flowingDrops(group:T.Group,streams:Stream[],size=1){
 const rows=36,cols=14,vertices=(rows+1)*(cols+1)*streams.length;
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(vertices*3),3);
 const rgb=new T.BufferAttribute(new Float32Array(vertices*3),3),faces:number[]=[];
 for(let k=0;k<vertices;k++){
  if(k%(cols+1)===0||Math.floor(k/(cols+1))%(rows+1)===0)continue;
  faces.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
 }
 geo.setIndex(faces);geo.setAttribute('position',pos);geo.setAttribute('color',rgb);
 const water=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
 water.name='Cascatas';group.add(water);
 const count=320,drops=new T.BufferAttribute(new Float32Array(count*3),3);
 const mist=new T.Points(new T.BufferGeometry().setAttribute('position',drops),
  new T.PointsMaterial({size:.16*size,color:0xe7ffff,transparent:true,opacity:.63,depthWrite:false}));
 mist.name='Respingos';group.add(mist);
 const foam=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
  new T.MeshBasicMaterial({color:0xc6f3ec}),80);
 group.add(foam);
 const matrix=new T.Matrix4();
 function animate(time:number){
  let k=0;
  for(const [s,f] of streams.entries()){
   for(let j=0;j<=rows;j++){
    const v=j/rows,y=f.y-f.drop*v*v,phase=19*v-time*4.8/Math.sqrt(f.drop/10);
    for(let i=0;i<=cols;i++,k++){
     const u=i/cols-.5,wave=Math.sin(phase+i*1.7+s)+.55*Math.sin(phase*2.4+i*.9);
     const x=f.x+u*f.w*(1+.17*v*v)+.075*wave*size;
     pos.setXYZ(k,x,y,f.z+v*f.reach+size*(.09*wave+.23*Math.sin(i*.74+s)*v));
     const white=Math.min(1,.33+.18*wave+.16*Math.cos(i*1.87)+.46*v**5+Math.abs(u)**3);
     rgb.setXYZ(k,.11+.84*white,.56+.43*white,.62+.38*white);
    }
   }
  }
  for(let i=0;i<count;i++){
   const f=streams[i%streams.length],v=(time*(.9+.2*Math.sin(i))+i*.618)%1;
   const x=f.x+f.w*.58*Math.sin(i*35.57),y=Math.max(.12,f.y-f.drop),z=f.z+f.reach;
   drops.setXYZ(i,x+Math.cos(i)*v*size,y+v*(1-v)*(2.3+Math.sin(i*3)*1.9)*size,z+v*(1+Math.sin(i*1.2))*size);
   if(i<foam.count){
    const r=(.22+.12*Math.sin(time*4+i*13))*size;
    foam.setMatrixAt(i,matrix.makeScale(r*2.7,r,r*2.3).setPosition(x,y,z+size*(.46*Math.sin(i*2)+.24*v)));
   }
  }
  pos.needsUpdate=rgb.needsUpdate=drops.needsUpdate=foam.instanceMatrix.needsUpdate=true;
 }
 animate(0);
 return animate;
}
