import * as T from 'three';
import {tailwater} from './interior-terrain';
import {interior} from './map-layout';
import {nearestRoute} from './terrain';
import type {Grove} from './regional-scenery';

// One folded leaf in flight, or a loose cluster for the instanced ground cover.
export function leafGeometry(count:number){
 const vertices:number[]=[];
 for(let i=0;i<count;i++){
  const a=i*4.1,angle=i*2.4,r=.38*Math.sqrt(i),x=r*Math.cos(angle),z=r*Math.sin(angle);
  const point=(u:number,v:number,h=0)=>[x+u*Math.cos(a)-v*Math.sin(a),h,z+u*Math.sin(a)+v*Math.cos(a)];
  const tip=point(.14,0),base=point(-.1,0);
  vertices.push(...tip,...base,...point(-.025,.066,.028),...base,...tip,...point(-.025,-.066,.028));
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.computeVertexNormals();
 return g;
}

export function makeLandscapeLife(scene:T.Scene,grove:Grove){
 const group=new T.Group(),pose=new T.Object3D(),tint=new T.Color();
 scene.add(group);
 function instances(g:T.BufferGeometry,n:number){
  const m=new T.InstancedMesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}),n);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.frustumCulled=false;m.visible=false;m.userData.noShadow=true;
  group.add(m);return m;
 }
 const leaves=instances(leafGeometry(1),192),lights=instances(new T.OctahedronGeometry(.055),48);
 const balloon=new T.Group(),ink=new T.MeshBasicMaterial({color:0x241e2a});
 for(const [shape,h] of [[new T.SphereGeometry(10,16,12),0],[new T.CylinderGeometry(8,2,10,16),-11],[new T.BoxGeometry(3,3,3),-18]] as const){
  const m=new T.Mesh(shape,ink);m.position.y=h;m.userData.noShadow=true;balloon.add(m);
 }
 balloon.visible=false;group.add(balloon);
 const wing=new T.BufferGeometry();
 wing.setAttribute('position',new T.Float32BufferAttribute([0,0,-.26,0,0,.34,1.42,.18,-.35, 1.42,.18,-.35,0,0,.34,.66,.28,.42],3));
 const wings=instances(wing,24),bodies=instances(new T.SphereGeometry(1,6,4),12);
 function place(m:T.InstancedMesh,i:number,x:number,y:number,z:number,w:number,h:number,d:number,roll:number){
  pose.position.set(x,y,z);pose.rotation.set(0,0,roll);pose.scale.set(w,h,d);
  pose.updateMatrix();m.setMatrixAt(i,pose.matrix);
 }
 function upload(m:T.InstancedMesh,n:number){
  m.visible=n>0;m.count=n;
  if(n){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
 }
 return (x:number,y:number,z:number,hour:number,time:number,wx:number,wz:number)=>{
  balloon.visible=hour>5.6&&hour<8.8;
  if(balloon.visible){
   const t=(hour-5.6)/3.2;
   balloon.position.set(x+510*t-255,y+98*Math.sin(Math.PI*t),z-244);
  }
  let n=0;
  const cx=Math.floor(x/48),cz=Math.floor(z/48);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
   const trees=grove.get(i+','+j);
   if(!trees)continue;
   for(const p of trees){
    const distance=(p.x-x)**2+(p.z-z)**2;
    if(distance>40**2)continue;
    for(let k=0;k<24&&n<192;k++){
     const seed=k*2.4+p.x,phase=(time*(.13+.018*Math.sin(seed))+k*.618+Math.abs(p.z))%1;
     // Anchor each spiral in one of the six lobes of floweringTree.
     const branch=k%6*Math.PI/3+.32,r=(2.44+.9*Math.cos(seed))*p.scale;
     const drift=k%3===0?phase*(.64+.36*Math.cos(k)):0;
     const s=Math.min(1,phase*8,(1-phase)*14,(1600-distance)/450);
     pose.position.set(p.x+r*Math.cos(branch)+Math.sin(time+seed)+wx*phase+p.dx*drift,
      p.y+(7.2+.74*Math.sin(k%6*4))*p.scale*(1-phase)+.12,
      p.z+r*Math.sin(branch)+.55*Math.sin(2*time+seed)+wz*phase+p.dz*drift);
     pose.rotation.set(time*2+seed,seed+time,.85*Math.sin(time*3+seed));pose.scale.setScalar(s);
     pose.updateMatrix();leaves.setMatrixAt(n,pose.matrix);leaves.setColorAt(n++,tint.setHex(k%6?p.color:0x92ba43));
    }
   }
  }
  upload(leaves,n);
  let count=0;
  if(hour<5.5||hour>18.7){
   const road=nearestRoute(x,z,65);
   if(road.track===interior.forest&&road.distance<65){
    for(let i=0;i<48;i++){
     const dx=((i*13.47-x)%48+72)%48-24,dz=((i*8.91-z)%48+72)%48-24;
     const s=Math.max(0,Math.sin(time*2+i))*Math.max(0,1-(dx*dx+dz*dz)/576);
     place(lights,i,x+dx+Math.sin(time+i),y+1.6+Math.sin(time*.7+i),z+dz,s,s,s,0);
     lights.setColorAt(i,tint.setHex(0xe4ff78));
    }
    count=48;
   }
  }
  upload(lights,count);
  const dusk=hour>16.8&&hour<18.5&&(x-tailwater.x)**2+(z-tailwater.z)**2<540**2;
  if(dusk)for(let i=0;i<12;i++){
   const row=Math.ceil(i/2),a=tailwater.x+row*(i%2?4:-4),b=tailwater.level+13+.8*row+Math.sin(time+i);
   const c=tailwater.z+((time*7)%390)-195-row*4,flap=.65*Math.sin(time*5+i);
   place(bodies,i,a,b,c,.19,.17,.89,0);
   place(wings,2*i,a,b,c,1,1,1,flap);
   pose.rotation.set(0,Math.PI,flap);pose.updateMatrix();wings.setMatrixAt(2*i+1,pose.matrix);
  }
  upload(wings,dusk?24:0);upload(bodies,dusk?12:0);
 };
}
