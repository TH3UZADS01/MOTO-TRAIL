import {distances,finishAsphalt,stripeStyle} from './asphalt';
import {DirtStrip,dirtMaterial} from './dirt-strip';
import * as T from 'three';
import {footbridge} from './alem-da-rodovia';
import {interior} from './map-layout';
import {places,horizons,creekWidth,creekHalfLength,type Track} from './map-layout';
import {bendStation,streamedTracks,clipRoad,junctions,roadQuad,shoulderWidth} from './road-junctions';
import {surfaceMaterial,worldUV,type SurfaceKind} from './graphics';
import {onCreekDeck,height,roadBed,nearRoute,creekX,pavementLift,STEP} from './terrain';
import {crossings,reservoirBridge} from './reservoir-bridge';
import {channelGeometry,inlandWater} from './inland-water';
import type {Obstacle} from './obstacle';
import {guardrailSide,hasGuardrail} from './road-shoulder';

// On steep abutments split every band, including paint, on the very same
// X, Z and diagonal edges as height(). Adjacent strips then share a profile
// even where the slope changes halfway across the road.
type Point={x:number;z:number};
// A fence panel can span three survey intervals. Both posts can be clear
// even when the beam crosses an entire intersecting road.
export function fenceClear(a:Point,b:Point){
 const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2));
 for(let k=0;k<=steps;k++){
  const f=k/steps;
  if(nearRoute(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,10))return false;
 }
 return true;
}
export function fitTerrain(polys:Point[][]){
 for(const axis of [(p:Point)=>p.x,(p:Point)=>p.z,(p:Point)=>p.x+p.z]){
  if(!polys.length)break;
  const values=polys.flatMap(poly=>poly.map(axis)),max=Math.max(...values);
  for(let cut=(Math.floor(Math.min(...values)/STEP)+1)*STEP;cut<max;cut+=STEP){
   const pieces:Point[][]=[];
   for(const poly of polys){
    const lo:Point[]=[],hi:Point[]=[];
    let a=poly.at(-1)!,u=axis(a)-cut;
    for(const b of poly){
     const v=axis(b)-cut;
     if(u*v<0){
      const t=u/(u-v),p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
      lo.push(p);hi.push(p);
     }
     if(v<=0)lo.push(b);
     if(v>=0)hi.push(b);
     a=b;u=v;
    }
    if(lo.length>=3)pieces.push(lo);
    if(hi.length>=3)pieces.push(hi);
   }
   polys=pieces;
  }
 }
 return polys;
}

// Store small descriptors permanently. Vertex buffers and roadside instances
// belong to the active cells and can be rebuilt from their survey indices.
export function horizonRoads(water=inlandWater().river){
 type Section={track:Track;start:number;end:number};
 const cells=new Map<string,Section[]>();
 for(const track of streamedTracks){
  for(let start=0;start<track.points.length-1;){
   const p=track.points[start],gx=Math.round(p.x/256),gz=Math.round(p.z/256);
   let end=start+1;
   while(end<track.points.length-1&&Math.round(track.points[end].x/256)===gx&&Math.round(track.points[end].z/256)===gz)end++;
   const key=gx+','+gz,sections=cells.get(key)??[];
   sections.push({track,start,end});cells.set(key,sections);start=end;
  }
 }
 const soil=dirtMaterial();
 const cube=new T.BoxGeometry(),materials=new Map<SurfaceKind,T.MeshStandardMaterial>();
 function roadMaterial(kind:SurfaceKind){
  let mat=materials.get(kind);
  if(!mat){mat=surfaceMaterial(kind,0xffffff,true);if(kind==='asphalt')finishAsphalt(mat);materials.set(kind,mat)}
  return mat;
 }
 const timber=new T.MeshStandardMaterial({roughness:1});
 const up=new T.Vector3(0,1,0);
 const ringColor=new T.Color(0x555d59),capela=new T.Color(0x69665c),poente=new T.Color(0x515655);
 return function* build(gx:number,gz:number,group:T.Group,hits:Obstacle[]){
  const sections=cells.get(gx+','+gz)??[];
  const ruts=new DirtStrip(sections.reduce((n,s)=>s.track.surface==='terra'?n+s.end-s.start:n,0));
  const batches=new Map<SurfaceKind,number[]>();
  function batch(kind:SurfaceKind){
   let indices=batches.get(kind);
   if(!indices){indices=[];batches.set(kind,indices)}
   return indices;
  }
  const paving:number[]=[];
  const xyz:number[]=[],rgb:number[]=[],matrix:T.Matrix4[]=[],colors:T.Color[]=[];
  function beam(a:T.Vector3,b:T.Vector3,w:number,d:number,color:number,solid=false){
   const delta=b.clone().sub(a),length=delta.length(),mid=a.clone().lerp(b,.5);
   matrix.push(new T.Matrix4().compose(mid,new T.Quaternion().setFromUnitVectors(up,delta.normalize()),new T.Vector3(w,length,d)));
   colors.push(new T.Color(color));
   if(solid){const horizontal=Math.hypot(a.x-b.x,a.z-b.z);hits.push({x:mid.x,z:mid.z,r:Math.hypot(w,horizontal)/2,angle:Math.atan2(b.x-a.x,b.z-a.z),halfX:w/2,halfZ:Math.max(w,horizontal)/2})}
  }
  for(const {track,start,end} of sections){
   const {points,width}=track,dirt=track.surface==='terra',mountain=hasGuardrail(track);
   const joins=junctions.get(track)!;
   function side(i:number,offset:number,lift:number){
    const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);
    const x=p.x+dz/l*offset,z=p.z-dx/l*offset;return new T.Vector3(x,roadBed(x,z)+lift,z);
   }
   let uneven=false,approach=false;
   function strip(i:number,left:number,right:number,color:number,lift:number,kind:SurfaceKind=dirt?'dirt':'asphalt',masks?:{x:number;z:number}[][]){
    const base=xyz.length/3,tint=new T.Color(color),dest=batch(kind);
    if(approach||masks){
     const parts=clipRoad(roadQuad(track,i,left,right),masks??[]);
     for(const poly of fitTerrain(parts)){
      const start=xyz.length/3;
      for(const p of poly){
       xyz.push(p.x,roadBed(p.x,p.z)+lift,p.z);
       rgb.push(tint.r,tint.g,tint.b);
      }
      for(let j=1;j<poly.length-1;j++)dest.push(start,start+j,start+j+1);
     }
     return;
    }
    // Across a jump or a bank, a quad from verge to verge can cut through the
    // eight-metre ground triangles. Resample the ribbon on the contact surface.
    if(uneven&&(track.roadClass==='trilha'||Math.abs(right-left)>4)){
     const forest=track===interior.forest;
     const columns=Math.ceil(Math.abs(right-left)/(forest?.32:2)),rows=forest?8:track.roadClass==='trilha'?3:2;
     for(let k=0;k<=columns;k++){
      const offset=left+(right-left)*k/columns,a=side(i,offset,lift),b=side(i+1,offset,lift);
      for(let j=0;j<=rows;j++){
       const t=j/rows,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
       xyz.push(x,j===0?a.y:j===rows?b.y:roadBed(x,z)+lift,z);
       const wear=forest?1-.31*Math.exp(-(((Math.abs(offset)-.59)/.25)**2))+.07*Math.sin(x*2+z):1;
       rgb.push(tint.r*wear,tint.g*wear,tint.b*wear);
       if(k<columns&&j<rows){const n=base+k*(rows+1)+j;dest.push(n,n+1,n+rows+1,n+rows+1,n+1,n+rows+2)}
      }
     }
     return;
    }
    for(const j of [i,i+1])for(const offset of [left,right]){
     const v=side(j,offset,lift);xyz.push(v.x,v.y,v.z);rgb.push(tint.r,tint.g,tint.b);
    }
    dest.push(base,base+2,base+1,base+1,base+2,base+3);
   }
   for(let i=start;i<end;i++){
    if((i-start)%(dirt?2:4)===0)yield;
    const half=width/2,forest=track===interior.forest;
    // The planks replace the dirt ribbon across the ravine.
    if(forest&&Math.abs((points[i].x+points[i+1].x)/2-footbridge.x)<8)continue;
    if(track.roadClass){
     const p=points[i],q=points[i+1];
     uneven=track.roadClass==='trilha'||Math.abs(side(i,half,0).y+side(i,-half,0).y-2*roadBed(p.x,p.z))>.06
      ||Math.abs(side(i+1,half,0).y+side(i+1,-half,0).y-2*roadBed(q.x,q.z))>.06;
    }
    const span=track===reservoirBridge.track?crossings.find(s=>i>=s.first-32&&i<s.last+32):undefined;
    const bridge=span&&i>=span.first&&i<span.last;
    approach=!!span&&!bridge;
    const join=joins.get(i),verge=bridge?0x8b8b82:dirt?0xb87d52:0xab9076;
    const shoulder=forest?.23:shoulderWidth;
    const center=points[i];
    const nearIpe=center.distanceToSquared(horizons.origin)<160**2;
    if(dirt&&!join&&!bridge&&!track.cobbles&&!onCreekDeck(center.x,center.z))ruts.append(track,i,pavementLift,shoulder);
    else{
     strip(i,-half-shoulder,-half,forest?0x716341:verge,pavementLift,bridge?'stone':'dirt',join?.shoulder);
     strip(i,half,half+shoulder,forest?0x716341:verge,pavementLift,bridge?'stone':'dirt',join?.shoulder);
     const kind=track.cobbles?'cobble':dirt?'dirt':'asphalt';
     const first=xyz.length/3;
     strip(i,-half,half,onCreekDeck(center.x,center.z)?0xabaa9e:dirt?0xb67e51:track.cobbles?0xa89d8e:nearIpe?0x555d59:track.id==='estrada-capela'?0x69665c:0x515655,pavementLift,kind,join?.pavement);
     if(kind==='asphalt'){
      const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.max(.001,Math.hypot(dx,dz));
      const head=bendStation(track,i),tail=bendStation(track,i+1);
      const style=head&&tail?2:join?5:bridge||onCreekDeck(a.x,a.z)?4:stripeStyle(track,i),s=distances(track);
      for(let j=first;j<xyz.length/3;j++){
       if((track===horizons.roads[3]||track===horizons.roads[0])&&center.distanceToSquared(horizons.origin)<230**2){
        const blend=T.MathUtils.smoothstep(Math.hypot(xyz[j*3]-horizons.origin.x,xyz[j*3+2]-horizons.origin.z),160,215);
        const dest=track===horizons.roads[3]?capela:poente;
        rgb[j*3]=T.MathUtils.lerp(ringColor.r,dest.r,blend);
        rgb[j*3+1]=T.MathUtils.lerp(ringColor.g,dest.g,blend);
        rgb[j*3+2]=T.MathUtils.lerp(ringColor.b,dest.b,blend);
       }
       const x=xyz[j*3]-a.x,z=xyz[j*3+2]-a.z;
       if(head&&tail){
        const px=xyz[j*3],pz=xyz[j*3+2];
        const h=(px-head.x)*Math.sin(head.angle)+(pz-head.z)*Math.cos(head.angle);
        const k=(tail.x-px)*Math.sin(tail.angle)+(tail.z-pz)*Math.cos(tail.angle);
        const f=T.MathUtils.clamp(h/(h+k),0,1),angle=head.angle+Math.atan2(Math.sin(tail.angle-head.angle),Math.cos(tail.angle-head.angle))*f;
        const lateral=(px-head.x-f*(tail.x-head.x))*Math.cos(angle)-(pz-head.z-f*(tail.z-head.z))*Math.sin(angle);
        paving[j*4]=lateral;paving[j*4+1]=s[i]+f*(s[i+1]-s[i]);
        paving[j*4+2]=head.half+f*(tail.half-head.half);paving[j*4+3]=style;
        continue;
       }
       let v=T.MathUtils.clamp((x*dx+z*dz)/(len*len),0,1);
       // Unclipped rows meet at the same station on both sides of a bend.
       if(!join&&!approach)v=v<.18?0:v>.82?1:v;
       paving[j*4]=Math.sign(x*dz-z*dx)*Math.hypot(x-dx*v,z-dz*v);
       paving[j*4+1]=s[i]+v*(s[i+1]-s[i]);
       paving[j*4+2]=half;paving[j*4+3]=style;
      }
     }
    }
    if(bridge)continue;
    if(join?.crosswalk){
     for(let offset=1-half;offset<half-.5;offset++)strip(i,offset-.28,offset+.28,0xf3ecd7,.119);
    }
    if(forest||join)continue;
    if(track.roadClass&&!mountain)continue;
    const rail=mountain,spacing=rail?2:3;
    if(i%spacing!==0||i+spacing>=points.length||(!rail&&Math.floor(i/85)%3===0))continue;
    const sign=rail?guardrailSide(track,i):(Math.floor(i/160)%2?1:-1);
    const offset=(half+(rail?.95:9))*sign;
    const a=side(i,offset,rail?.74:1.05),b=side(i+spacing,offset,rail?.74:1.05);
    if(places.some(p=>Math.hypot(p.x-a.x,p.z-a.z)<80))continue;
    if(nearRoute(a.x,a.z,half+.35)||nearRoute(b.x,b.z,half+.35))continue;
    if(rail||fenceClear(a,b)){
     beam(a,b,rail?.18:.085,rail?.25:.12,rail?0x828783:0x70503b,true);
     const bottom=a.clone();bottom.y=height(a.x,a.z)-.07;beam(bottom,a,.16,.18,rail?0x656b68:0x77543d);
    }
   }
  }
  const creek=horizons.creek;
  if(Math.abs(gx*256-creek.x)<400&&Math.abs(gz*256-creek.z)<670){
   let stream:T.Vector3[]=[];
   function flush(){
    if(!stream.length)return;
    const mesh=new T.Mesh(channelGeometry(stream,creekWidth),water);
    mesh.receiveShadow=true;mesh.userData.sharedMaterial=true;group.add(mesh);stream=[];
   }
   for(let z=gz*256-128;z<gz*256+128;z+=8){
    if(Math.abs(z-creek.z)>creekHalfLength||Math.round(creekX(z)/256)!==gx)continue;
    if(stream.at(-1)?.z!==z){flush();stream.push(new T.Vector3(creekX(z),42,z))}
    stream.push(new T.Vector3(creekX(z+8),42,z+8));
   }
   flush();
   if(Math.round(creek.x/256)===gx&&Math.round(creek.z/256)===gz){
    for(const sign of [-1,1]){
     const z=creek.z+sign*4.05;
     const vec=(x:number,y:number)=>new T.Vector3(creek.x+x,y,z);
     beam(vec(-30,43.8),vec(30,43.8),.58,.6,0x9d967e);
     beam(vec(-30,44.65),vec(30,44.65),.2,.24,0xc8b78a,true);
     for(let x=-30;x<=30;x+=6)beam(vec(x,43.8),vec(x,44.8),.32,.32,0xc2a05b);
    }
    beam(new T.Vector3(creek.x-30,43.68,creek.z),new T.Vector3(creek.x+30,43.68,creek.z),.6,8.45,0xa59b84);
   }
  }
  ruts.addTo(group,soil);yield;
  if(xyz.length){
   const g=new T.BufferGeometry(),indices:number[]=[],used:T.MeshStandardMaterial[]=[];
   if(paving.length){
    const data=new Float32Array(xyz.length/3*4);
    for(let i=0;i<paving.length;i++)data[i]=paving[i]??0;
    g.setAttribute('paving',new T.BufferAttribute(data,4));
   }
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
   for(const [kind,faces] of batches){
    if(!faces.length)continue;
    g.addGroup(indices.length,faces.length,used.length);
    for(const index of faces)indices.push(index);
    used.push(roadMaterial(kind));
   }
   g.setIndex(indices);g.computeVertexNormals();worldUV(g,2.5);g.computeBoundingSphere();
   const mesh=new T.Mesh(g,used.length===1?used[0]:used);
   mesh.userData.sharedMaterial=true;mesh.receiveShadow=true;group.add(mesh);
  }
  if(matrix.length){const m=new T.InstancedMesh(cube,timber,matrix.length);matrix.forEach((v,i)=>{m.setMatrixAt(i,v);m.setColorAt(i,colors[i])});m.computeBoundingSphere();m.castShadow=m.receiveShadow=true;group.add(m)}
 };
}
