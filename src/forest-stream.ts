import * as T from 'three';
import {forestFord,inForestFord,streamSection} from './alem-da-rodovia';
import {height,pavementLift} from './terrain';
import type {Ride} from './riding';

const level=(x:number,z:number)=>height(x,z)+pavementLift+.095;
const ringCount=12;

export function forestStream(scene:T.Scene){
 const geometry=new T.PlaneGeometry(2,62,20,186).rotateX(-Math.PI/2);
 const v=geometry.attributes.position;
 for(let i=0;i<v.count;i++){
  const d=v.getZ(i),u=v.getX(i),{center,radius}=streamSection(d);
  const x=center+u*radius;
  const bank=T.MathUtils.smoothstep(Math.abs(u),.76,1);
  v.setXYZ(i,x,level(forestFord.x+x,forestFord.z+d)-bank*.089,d);
 }
 geometry.computeVertexNormals();
 const clock={value:0},rings=Array.from({length:ringCount},()=>new T.Vector3(0,0,2));
 const material=new T.MeshPhongMaterial({transparent:true,depthWrite:false,shininess:65,specular:0x9dcfc7});
 // Shade in local metres to retain precision far from the world origin.
 material.onBeforeCompile=shader=>{
  shader.uniforms.flowTime=clock;
  shader.uniforms.wakes={value:rings};
  shader.vertexShader='varying vec3 channel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   channel=vec3(position.xz,uv.x*2.0-1.0);
  `);
  shader.fragmentShader=`varying vec3 channel; uniform float flowTime; uniform vec3 wakes[${ringCount}];\n`+
   shader.fragmentShader.replace('#include <color_fragment>',`
    vec2 p=channel.xy;
    float bank=abs(channel.z);
    float t=flowTime;
    float drift=p.y-t*.85;
    float a=sin(8.0*drift+2.2*sin(3.0*p.x+drift)+sin(p.x*5.0+t));
    float b=sin(15.0*p.y-10.0*t+2.6*sin(p.x*4.2-drift*.8)+a);
    float shimmer=smoothstep(.65,1.0,.55*a+.45*b);
    float froth=0.0;
    for(int i=0;i<${ringCount};i++){
     vec3 w=wakes[i];
     if(w.z<1.0){
      vec2 delta=p-w.xy-vec2(0.0,w.z*.48);
      float r=length(delta)-w.z*1.48+.045*a+.026*b;
      float crest=.48+.24*a+.19*b;
      froth=max(froth,crest*(1.0-w.z)*(1.0-smoothstep(.01,.135,abs(r))));
     }
    }
    float foam=clamp(froth+.25*shimmer+smoothstep(.68,.97,bank)*(.19+.16*b),0.0,1.0);
    vec3 water=mix(vec3(.018,.17,.22),vec3(.15,.36,.29),smoothstep(.18,.96,bank));
    diffuseColor.rgb=mix(water*(1.0+.085*(a+b)),vec3(.79,.97,.94),foam);
    diffuseColor.a=(.78+.22*foam-.29*bank)*(1.0-smoothstep(.84,1.0,bank))*(1.0-smoothstep(28.0,31.0,abs(p.y)));
   `);
 };
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Riacho da Mata Fechada';
 mesh.position.set(forestFord.x,0,forestFord.z);
 scene.add(mesh);

 const pool=Array.from({length:96},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}));
 const drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
  new T.MeshBasicMaterial({color:0xc3efef,transparent:true,opacity:.82,depthWrite:false}),pool.length);
 drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
 drops.frustumCulled=false;
 drops.count=0;
 drops.renderOrder=2;
 scene.add(drops);
 const dummy=new T.Object3D(),travel=[0,0];
 let nextRing=0,nextDrop=0;
 function update(ride:Ride,dt:number,riding:boolean){
  dt=Math.min(.1,dt);
  clock.value+=dt;
  const near=Math.abs(ride.x-forestFord.x)<15&&Math.abs(ride.z-forestFord.z)<38;
  if(!near&&!drops.count&&!rings.some(w=>w.z<1))return false;
  for(const w of rings)w.z+=dt;
  const speed=Math.abs(ride.speed),sx=Math.sin(ride.heading),sz=Math.cos(ride.heading);
  let rearWet=false;
  for(let i=0;i<2;i++){
   const offset=(i-.5)*ride.spec.wheelbase*Math.cos(ride.pitch);
   const x=ride.x+offset*sx,z=ride.z+offset*sz;
   const wet=riding&&!ride.airborne&&(i?ride.frontWheelGrounded:ride.rearWheelGrounded)&&inForestFord(x,z);
   if(!i)rearWet=wet;
   if(!wet||speed<.35){travel[i]=0;continue}
   travel[i]+=Math.min(speed,16)*dt;
   if(travel[i]<.36)continue;
   travel[i]%=.36;
   rings[nextRing++%ringCount].set(x-forestFord.x,z-forestFord.z,0);
   const y=level(x,z),force=Math.min(1,speed/12);
   for(let k=0;k<6;k++){
    const drop=pool[nextDrop++%pool.length];
    const lateral=(k%2?1:-1)*(.5+Math.random()*2.6)*(.4+force);
    const back=-Math.sign(ride.speed)*force*(1+Math.random()*3);
    drop.p.set(x,y+.02,z);
    drop.v.set(sz*lateral+sx*back,.6+Math.random()*3.4*force,-sx*lateral+sz*back);
    drop.life=2*drop.v.y/9.81;
   }
  }
  drops.count=0;
  for(const drop of pool){
   if((drop.life-=dt)<=0)continue;
   drop.v.y-=9.81*dt;
   drop.p.addScaledVector(drop.v,dt);
   dummy.position.copy(drop.p);
   const size=.035*Math.min(1,drop.life*8);
   dummy.scale.set(size,size*1.65,size);
   dummy.updateMatrix();
   drops.setMatrixAt(drops.count++,dummy.matrix);
  }
  if(drops.count)drops.instanceMatrix.needsUpdate=true;
  return rearWet;
 }
 return {mesh,drops,rings,update};
}
