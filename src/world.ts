import {ipeApron} from './road-junctions';
import {junctionPaint} from './junction-paint';
import {permanentSection} from './permanent-roads';
import {dirtMaterial} from './dirt-strip';
import {makeLandscapeLife} from './landscape-life';
import {buildingMaterial,pyramidRoof,type Finish} from './building-materials';
import {StaticCell,RenderView} from './render-cells';
import {coastalCity,inCoastalCity} from './coastal-city';
import {floors} from './floors';
import {jobLocations,type Workplace} from './professions';
import {buildHome,homeLots,homeLighting,type Home} from './homes';
import {gantry,kilometre,roadTitle} from './road-gantry';
import {Batch,interiorScenery,interiorWaters} from './interior-scenery';
import {horizonRoads} from './horizon-roads';
import {speedHumpMeshes} from './speed-hump-meshes';
import {WorkQueue,STREAMING_TUNING,type ChunkState} from './streaming';
import {terrainSteps,terrainSurface,creekX} from './terrain';
import {regionalGround} from './regional-ground';
import {interior,horizons,creekHalfLength,tracks} from './map-layout';
import {scars} from './pavement';
import {makePlaceLights} from './place-lights';
import {serviceBuildings} from './service-buildings';
import {buildBrisaViaduct} from './brisa-viaduct';
import {makeSea} from './coast';
import {waterfall} from './waterfall';
import {channelGeometry,inlandWater} from './inland-water';
import {vegetationFactory} from './vegetation';
import {natureMaterial} from './nature-materials';
import {basinNear,shoreDistance} from './interior-terrain';
import {biomeAt,BIOME_TUNING,keepWildDetail,plantAt,detailVerge,wildDetailArea,cropRoads} from './biomes';
import {enableShadows,surfaceMaterial,worldUV} from './graphics';
import {prepareSurfaceTextures} from './surface-textures';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import {height,terrain,ribbon,terrainPatch,road,nearest,pois,stations,villages,viewpoints,lakes,routes,nearestRoute,nearRoute,bridges,specials,deepWater,lakeRadius} from './terrain';
import {coastTown,river,riverWidth,waterY,riverX,riverStart,riverEnd,point,BRISA_VIADUCT,brisaBeachEntrance,brisaPortoEntrance} from './map-layout';
import type {Obstacle} from './obstacle';
export type {Obstacle} from './obstacle';
export const obstacles:Obstacle[]=[];
const fixed:Obstacle[]=[];
function mossyRock(x:number,z:number){
 if(z>=riverStart&&z<=riverEnd&&Math.abs(x-riverX(z))<riverWidth/2+38)return true;
 if(Math.abs(z-horizons.creek.z)<creekHalfLength&&Math.abs(x-creekX(z))<54)return true;
 if(lakes.some(l=>(x-l.x)**2+(z-l.z)**2<(l.r+55)**2))return true;
 const basin=basinNear(x,z,45);
 return !!(basin&&shoreDistance(basin,x,z)<45)||biomeAt(x,z).forest>.45;
}

export function* makeWorldSteps(scene:T.Scene){
 yield* prepareSurfaceTextures();
 floors.clear();
 function addPavement(mesh:ReturnType<typeof ribbon>){
  floors.mesh(mesh.geometry);scene.add(mesh);
 }
 obstacles.length=0;fixed.length=0;const waters=inlandWater();makeSea(scene,waters);const existing=new Set(scene.children);
 const materials=new Map<number,T.MeshStandardMaterial>();
 const boxes=new Map<string,T.BoxGeometry>();
 const material=(color:number)=>{if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.9}));return materials.get(color)!};
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,finish?:Finish)=>{const key=w+','+h+','+d;let g=boxes.get(key);if(!g){g=new T.BoxGeometry(w,h,d);boxes.set(key,g)}const m=new T.Mesh(g,finish?buildingMaterial(finish,color):material(color));m.userData.finish=finish;m.userData.sharedGeometry=true;m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m};
 const block=(x:number,z:number,r:number)=>fixed.push({x,z,r});
 const wall=(x:number,z:number,w:number,d:number,angle=0)=>fixed.push({x,z,r:Math.hypot(w,d)/2,halfX:w/2,halfZ:d/2,angle});
 const rock=new T.DodecahedronGeometry(1,0);
 // A standalone stone and a batch with instance colours both use different
 // shader programs from the uncoloured rock batches streamed on the trail.
 function stageRocks(stage:T.Group){
  const batches=([false,true] as const).map(moss=>{
   const batch=rockBatch(moss,1);
   stage.add(batch);
   return batch;
  });
  return ()=>{for(const batch of batches)batch.dispose()};
 }
 function rockBatch(moss:boolean,count:number){
  return new T.InstancedMesh(rock,natureMaterial(moss?'moss':'rock',0x929788),count);
 }
 rock.computeBoundingBox();
 const rockBounds=rock.boundingBox!.max;
 function rockObstacle(model:T.Object3D):Obstacle{
  const halfX=rockBounds.x*model.scale.x,halfZ=rockBounds.z*model.scale.z;
  return {x:model.position.x,z:model.position.z,halfX,halfZ,angle:model.rotation.y,r:Math.hypot(halfX,halfZ)};
 }
 function sign(text:string,x:number,z:number,angle:number,fasciaY?:number){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='#304d40';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#e5d8b4';ctx.lineWidth=5;ctx.strokeRect(5,5,502,118);ctx.fillStyle='#fff1cc';ctx.font='bold 27px sans-serif';ctx.textAlign='center';ctx.fillText(text,256,75,490);const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;const mat=new T.MeshBasicMaterial({map:texture});const y=height(x,z);for(const side of [-1,1]){const m=new T.Mesh(new T.PlaneGeometry(5,1.25),mat);m.rotation.y=angle+(side<0?Math.PI:0);m.position.set(x+Math.sin(angle)*.07*side,fasciaY??y+2.5,z+Math.cos(angle)*.07*side);m.userData.label=text;scene.add(m)}if(fasciaY!==undefined)return;box(x,y+.94,z,.18,1.88,.18,0x655744);block(x,z,.25)}
 // Paved and dirt routes share the exact geometry used by physics.
 yield;const buildRoads=horizonRoads(waters.river);yield;const interiorProps=interiorScenery();yield;

 const spillway=interiorWaters(scene,waters.lake,waters.ford);
 const buildSpeedHumps=speedHumpMeshes();
 const soil=dirtMaterial();
 const streamedIds=new Set([...horizons.roads,horizons.bypass,...interior.roads].map(t=>t.id));
 yield* permanentSection(scene,ipeApron,0,soil);
 yield* junctionPaint(scene);
 for(const route of tracks.filter(t=>!streamedIds.has(t.id))){
  for(let i=0;i<route.points.length-1;i+=100){
   yield;
   yield* permanentSection(scene,route,i,soil);
  }
 }
 const brisaRoad=routes.find(t=>t.id==='coast')!,brisaViaduct=routes.find(t=>t.id===BRISA_VIADUCT)!;
 scene.add(buildBrisaViaduct(brisaViaduct,brisaRoad,fixed));
 const structures=new T.Group(),boards=new Batch(structures,fixed);
 scene.add(structures);
 // Black and yellow hazard marker on the grass nose, clear of the turn.
 const nose=horizons.origin.x-17,base=height(nose,-.8);
 boards.part('pole',nose,base+.8,-.8,.09,1.6,.09,0x848884,0,true);
 boards.part('box',nose,base+1.45,-.8,.76,1.24,.09,0x171a1c,Math.PI/2);
 for(const side of [-1,1])for(const y of [.99,1.37,1.75])
  boards.part('box',nose+.053,base+y,-.8+side*.17,.42,.135,.023,0xffc31b,Math.PI/2,false,0,side*.63);
 for(const [points,index,dir,label] of [
  [brisaRoad.points,brisaBeachEntrance-15,1,'PORTO DO SOL · VIADUTO'],
  [road,brisaPortoEntrance-15,1,'PRAIA DA BRISA · VIADUTO'],
 ] as const){
  const p=points[index],q=points[index+dir],angle=Math.atan2(q.x-p.x,q.z-p.z);
  const coast=points===brisaRoad.points;
  gantry(boards,{x:p.x-Math.cos(angle)*8,z:p.z+Math.sin(angle)*8},angle+Math.PI,8,
   coast?['Estrada da Brisa','Est. do Horizonte']:['Vila do Ipê','Santa Aurora'],label.split(' · ')[0],!coast);
 }
 // River geometry follows its water level, never the road/bridge collision surface.
 for(let start=0;start<river.length-1;start+=80){
  yield;
  scene.add(new T.Mesh(channelGeometry(river.slice(start,start+81),riverWidth),waters.river));
 }
 const beam=(a:T.Vector3,b:T.Vector3,w:number,h:number,color:number)=>{const m=box(0,0,0,w,h,a.distanceTo(b),color);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),b.clone().sub(a).normalize());return m};
 for(const b of bridges){const pos=(along:number,side:number,dy:number)=>{const x=b.x+b.dx*along+b.dz*side,z=b.z+b.dz*along-b.dx*side;return new T.Vector3(x,waterY(z)+7+dy,z)};
  beam(pos(-b.halfLength,0,-.3),pos(b.halfLength,0,-.3),b.width,.6,0x999787);
  for(const side of [-1,1]){const offset=side*(b.width/2-.15);beam(pos(-b.halfLength,offset,1.05),pos(b.halfLength,offset,1.05),.14,.16,0xe1d2af);for(let d=-b.halfLength;d<=b.halfLength;d+=4){const p=pos(d,offset,.55);box(p.x,p.y,p.z,.2,1.1,.2,0xcfc1a3)}for(let d=-b.halfLength;d<=b.halfLength;d+=.8){const p=pos(d,offset,0);block(p.x,p.z,.14)}}
  for(const along of [-b.halfLength*.6,b.halfLength*.6]){const p=pos(along,0,-3);box(p.x,p.y,p.z,1.5,6,1.5,0x8d9187)}
 }
 function access(p:{x:number;z:number},radius:number){scene.add(terrainPatch(p.x,p.z,radius,0xb8a17b));const n=nearestRoute(p.x,p.z);if(n.distance<.5)return;scene.add(ribbon(Array.from({length:20},(_,i)=>new T.Vector3(T.MathUtils.lerp(n.x,p.x,i/19),0,T.MathUtils.lerp(n.z,p.z,i/19))),6,0xb8a17b,.07))}
 for(const patched of [true,false]){
  const g=new T.CircleGeometry(1,12);g.rotateX(-Math.PI/2);const marks=scars.filter(s=>(s.depth>0)===patched);
  const batch=new T.InstancedMesh(g,material(patched?0x454a48:0x363b37),marks.length),tmp=new T.Object3D();
  marks.forEach((s,i)=>{tmp.position.set(s.x,height(s.x,s.z)+.098,s.z);tmp.scale.set(s.rx,1,s.rz);
   tmp.rotation.z=Math.atan(height(s.x+.5,s.z)-height(s.x-.5,s.z));tmp.rotation.x=-Math.atan(height(s.x,s.z+.5)-height(s.x,s.z-.5));tmp.updateMatrix();batch.setMatrixAt(i,tmp.matrix)});scene.add(batch);
 }
 const cobble=surfaceMaterial('cobble',0x9a9790);
 const vegetation=vegetationFactory();
 const homes:Home[]=[];
 const workplaces:Workplace[]=[];
 const dealers:{x:number;z:number;name:string}[]=[];
 for(const [vIndex,v] of villages.entries()){yield;const villageStart=scene.children.length;access(v,60);
  for(const cross of [false,true]){
   const path=Array.from({length:25},(_,i)=>new T.Vector3(v.x+(cross?(i-12)*3.25:10),0,v.z+(cross?0:(i-12)*4)));
   const street=ribbon(path,cross?6.4:8,0x99938a,cross?.10:.09);street.material.dispose();street.material=cobble;addPavement(street);
  }
  const palette=[[0xe8c7a0,0xbecfc3,0xd7b88f],[0xb5d2dc,0xf1cd90,0xc1aa93],[0xf1dbb1,0xc6bbaa,0xd2c4a8],[0xd8a187,0x97c3bc,0xe4cea0]][vIndex%4];
  const rows=[4,3,5,4][vIndex%4],roofTile=buildingMaterial('terracotta',0xac6550);
  for(let i=0;i<rows*2;i++){yield;
   const side=i%2?1:-1,x=v.x+side*(24+(i%3)*2),z=v.z+(Math.floor(i/2)-(rows-1)/2)*22;
   if(nearRoute(x,z,15)||Math.abs(z-v.z)<5)continue;
   if(i===homeLots[vIndex]){
    const home=buildHome(x,height(x,z)+.07,z,v.name,vIndex,fixed);
    // Moving doors cannot be frozen into the static landmark batches.
    homes.push(home);scene.add(home.group);existing.add(home.group);
    continue;
   }
   const shop=i===1||i===4,modern=(i+vIndex)%4===0,w=shop?12:8+i%3,d=8+(i%2)*2,h=modern?5:3.4;
   const y=height(x,z),front=z+d/2;
   box(x,y+h/2-.15,z,w,h+.3,d,palette[i%3],'stucco');wall(x,z,w,d);
   if(modern)box(x,y+h+.08,z,w+.6,.32,d+.6,0xcac2ae,'concrete');
   else{const g=pyramidRoof(1,1);
    const roof=new T.Mesh(g,roofTile);roof.rotation.y=Math.PI/4;roof.scale.set((w+1)*.72,2,(d+1)*.72);roof.position.set(x,y+h+1,z);scene.add(roof)}
   box(x,y+1.1,front+.06,shop?4:1.3,2.2,.13,shop?0x416864:0x675342,shop?'enamel':'timber');
   for(const dx of [-1,1])box(x+dx*w*.32,y+1.9,front+.08,1.35,1.1,.15,0xb9cdca);
   if(shop||i%3===0){
    box(x,y+2.7,front+1.05,w,.2,2.2,shop?0x448881:0xb27656,'enamel');
    for(const dx of [-1,1]){box(x+dx*(w/2-.2),y+1.3,front+1.9,.16,2.6,.16,0x725941,'timber');block(x+dx*(w/2-.2),front+1.9,.13)}
    if(shop)sign(i===1?'MERCADO':'ARMAZÉM',x+w*.36,front+2.6,0);
   }else{box(x-w*.34,y+.55,front+2.4,w*.32,1.1,.22,0xc8b59e);wall(x-w*.34,front+2.4,w*.32,.22)}
   if(!shop&&modern){
    box(x+w*.23,y+1.1,front+.12,w*.42,2.2,.12,0x879189,'enamel');
    for(let slat=0;slat<5;slat++)box(x+w*.23,y+.22+slat*.4,front+.2,w*.42,.045,.04,0x5c6a63);
   }
   if(!modern&&!shop){
    const gx=x+w*.36,gz=front+1.4;box(gx,y+.13,gz,2.1,.26,.85,0x84654b);
    for(let j=0;j<4;j++)box(gx-.75+j*.5,y+.42,gz,.38,.36,.45,j%2?0x839956:0xad986a);
    box(x-w*.17,y+.54,front+2.4,w*.18,1.08,.12,0x725e49,'timber');wall(x-w*.17,front+2.4,w*.18,.12);
   }
   box(x,y+.045,front+1,w+.6,.09,2.1,0xb9b2a2,'concrete');
   floors.slab(x,y+.09,front+1,w+.6,2.1);
  }
  for(const side of [-1,1]){
   const px=v.x+side*17;for(const dz of [-36,0,36]){
    const z=v.z+dz,y=height(px,z);box(px,y+3,z,.24,6,.24,0x776f5e);block(px,z,.17);
    if(dz<36)beam(new T.Vector3(px,y+5.9,z),new T.Vector3(px,height(px,z+36)+5.9,z+36),.035,.035,0x43443c);
   }
   const bx=v.x+side*17,bz=v.z+8;box(bx,height(bx,bz)+.45,bz,2,.24,.65,0x8a684d,'timber');wall(bx,bz,2,.65);
  }
  // Keep the storefront inside the square and off the through road.
  const lots=[-1,1].map(side=>({x:v.x,z:v.z+side*28,side}));
  const lot=lots.sort((a,b)=>nearestRoute(b.x,b.z).distance-nearestRoute(a.x,a.z).distance)[0];
  const h=height(lot.x,lot.z),front=lot.z-lot.side*3.1;
  box(lot.x,h+1.6,lot.z,10,3.2,6,0xe6d9bb,'stucco');
  box(lot.x,h+3.35,lot.z,10.8,.4,7,0x255b58,'enamel');
  box(lot.x,h+1.5,front,8,2.5,.15,0x467574);
  wall(lot.x,lot.z,10,6);
  sign('CONCESSIONÁRIA',lot.x+5.8,front,0);
  dealers.push({x:lot.x,z:front-lot.side*5,name:v.name});
  // Village square, flower beds and a small roadside cafe.
  for(const side of [-1,1]){const x=v.x+side*(side>0?18:9),z=v.z-8,y=height(x,z);if(nearRoute(x,z,12))continue;box(x,y+.5,z,3,1,1,0x826345);block(x,z,1.7);for(let i=0;i<5;i++)box(x-1+i*.5,y+1.1,z,.25,.3,.25,0xe8bd64)}
  // Service counters face the main cobbled street. Keep the entrance on its shoulder.
  for(const [profession,dz,color] of [
   ['food',-11,0xb3432e],['taxi',11,0xe0a51c],['mail',-41,0x25649b],['guide',41,0x227459]
  ] as const){
   const x=v.x+1,z=v.z+dz,y=height(x,z),title=jobLocations[profession];
   workplaces.push({x:x+4.5,z,name:title+' · '+v.name,profession});
   const stand=profession==='taxi';
   box(x,y+.04,z,4.6,.16,6.4,0xc7c2ae,'concrete');
   floors.slab(x,y+.12,z,4.6,6.4);
   box(x,y+3.17,z,5,.24,6.6,color,'enamel');
   if(stand){
    box(x-1.6,y+1.5,z,.22,3,6,0x36505b);wall(x-1.6,z,.22,6);
    box(x-.95,y+.55,z,1,.28,4,0xb57b50,'timber');wall(x-.95,z,1,4);
    for(const side of [-1,1]){
     box(x+1.7,y+1.5,z+side*2.75,.18,3,.18,color);block(x+1.7,z+side*2.75,.16);
    }
   }else{
    box(x-.35,y+1.52,z,3.5,3.2,6,0xf3dfbb,'stucco');wall(x-.35,z,3.5,6);
    box(x+1.42,y+1.72,z,.08,1.3,4.95,0x254548);
    box(x+1.6,y+1.01,z,.5,.16,5.25,color);
    for(let i=-4;i<=4;i++)box(x+1.83,y+2.53,z+i*.65,1.25,.24,.65,i%2?color:0xffedca);
    if(profession==='mail'){
     box(x+1.82,y+.7,z-2.45,.6,1.35,.64,0xfbb92d);
     box(x+2.13,y+1.08,z-2.45,.04,.12,.47,0x153458);block(x+1.82,z-2.45,.43);
    }
   }
   sign(title.toLocaleUpperCase('pt-BR'),x+2.55,z,Math.PI/2,y+3.43);
  }
  const saplings=[-1,1].flatMap(side=>[-41,-18,19,41].map((dz,i)=>{
   const x=v.x+side*17,z=v.z+dz;return {x,z,y:height(x,z),s:.59+.07*((i+vIndex)%4),r:.96,rotation:i+vIndex,tint:.3+.1*i};
  })).filter(p=>!nearRoute(p.x,p.z,12)&&!fixed.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<o.r+1.6));
  const garden=vegetation(saplings);scene.add(garden.group);fixed.push(...garden.hits);
  // Batch static architecture by material within each village for coarse frustum culling.
  const batches=new Map<T.Material,T.Mesh[]>();
  for(const object of scene.children.slice(villageStart)){
   if(!(object instanceof T.Mesh)||Array.isArray(object.material)||!object.geometry.index||!object.geometry.attributes.uv||!object.castShadow)continue;
   const list=batches.get(object.material)??[];list.push(object);batches.set(object.material,list);
  }
  for(const [mat,list] of batches){if(list.length<2)continue;yield;
   const geometries=list.map(m=>{m.updateMatrix();return m.geometry.clone().applyMatrix4(m.matrix)});
   const merged=mergeGeometries(geometries);if(!merged)continue;
   const batch=new T.Mesh(merged,mat);batch.castShadow=batch.receiveShadow=true;scene.add(batch);
   geometries.forEach(g=>g.dispose());
   for(const mesh of list){scene.remove(mesh);if(!mesh.userData.sharedGeometry)mesh.geometry.dispose()}
  }
 }
 const cityLot=interiorProps.cityHome;
 const cityHouse=buildHome(cityLot.x,height(cityLot.x,cityLot.z)+.07,cityLot.z,cityLot.name,5,fixed);
 homes.push(cityHouse);scene.add(cityHouse.group);existing.add(cityHouse.group);
 yield;
 const beachLamps=coastalCity(scene,fixed,workplaces,sign);yield;
 const beachHouse=buildHome(6208,height(6208,-20)+.07,-20,coastTown.name,6,fixed);
 homes.push(beachHouse);scene.add(beachHouse.group);existing.add(beachHouse.group);
 dealers.push(...interiorProps.dealers);
 const shops:{x:number;z:number;name:string}[]=[],depots:typeof shops=[];
 const convenienceStores:typeof shops=[];
 const pumps:{x:number;z:number;station:typeof stations[number]}[]=[];
 const washBays:{x:number;z:number;angle:number;name:string}[]=[];
 const services=serviceBuildings(),serviceFixtures:T.Vector3[]=[...interiorProps.lamps,...beachLamps];
 for(const s of stations){yield;access(s,22);const y=height(s.x,s.z),n=nearestRoute(s.x,s.z),angle=Math.atan2(s.x-n.x,s.z-n.z),at=(x:number,z:number)=>({x:s.x+Math.cos(angle)*x+Math.sin(angle)*z,z:s.z-Math.sin(angle)*x+Math.cos(angle)*z});
  const part=(x:number,h:number,z:number,w:number,t:number,d:number,color:number,finish?:Finish)=>{
   const p=at(x,z),m=box(p.x,h,p.z,w,t,d,color,finish);
   m.rotation.y=angle;return m;
  };
  part(0,y+4.6,0,20,.45,14,0xe9d8b3,'enamel');part(0,y+4.85,0,20,.2,14,0x426d62,'enamel');
  for(const dx of [-8,8])for(const dz of [-5,5]){const p=at(dx,dz),h=height(p.x,p.z);part(dx,(h+y+4.4)/2,dz,.3,y+4.4-h,.3,0xc6bd9d,'concrete');block(p.x,p.z,.35)}
  for(const dx of [-4,4]){const p=at(dx,0),h=height(p.x,p.z);pumps.push({...p,station:s});part(dx,h+.8,0,.85,1.6,.7,0xe2dcc5,'enamel');part(dx,h+1.1,.36,.6,.4,.025,0x1e3936);block(p.x,p.z,.65)}const signPos=at(10,-10);sign(s.name+' · gasolina',signPos.x,signPos.z,angle);
  const shop=at(16,2),depot=at(0,16);
  shops.push({...shop,name:'Oficina · '+s.name});depots.push({...depot,name:'Fretes · '+s.name});
  yield;for(const [asset,center,yaw] of [
   [services.workshop,at(20.5,2),angle-Math.PI/2],
   [services.depot,at(0,20.7),angle+Math.PI],
   [services.convenience,at(-11,14.6),angle+Math.PI],
  ] as const){
   const model=asset.model.clone();
   model.position.set(center.x,height(center.x,center.z)+.08,center.z);
   model.rotation.y=yaw;
   scene.add(model);
   serviceFixtures.push(model.localToWorld(asset.fixture.clone()));
   for(const slab of asset.slabs){
    const p=model.localToWorld(new T.Vector3(slab.x,slab.y,slab.z));
    floors.slab(p.x,p.y,p.z,slab.width,slab.depth,yaw);
   }
   if(asset===services.convenience){
    const {x,z}=model.localToWorld(new T.Vector3(0,0,4.3));
    convenienceStores.push({x,z,name:'Conveniência · '+s.name});
   }
   for(const footprint of asset.footprints){
    const p=model.localToWorld(new T.Vector3(footprint.x,0,footprint.z));
    wall(p.x,p.z,footprint.width,footprint.depth,yaw);
   }
  }
  const bay=at(-16,0);washBays.push({...bay,angle,name:'Lava-jato · '+s.name});
  const along=[-4,-2,0,2,4].map(z=>{const p=at(-16,z);return new T.Vector3(p.x,0,p.z)});
  addPavement(ribbon(along,6,0x829d99,.115));
  const pump=at(-19.6,0),py=height(pump.x,pump.z);
  part(-19.6,py+.85,0,.7,1.7,.65,0x327e86);block(pump.x,pump.z,.5);
  const hose=new T.Mesh(new T.TorusGeometry(.34,.035,6,24),material(0x243839));
  hose.position.set(pump.x,py+.85,pump.z);hose.rotation.y=angle+Math.PI/2;hose.translateZ(.39);scene.add(hose);
  const washSign=at(-16,4.7);sign('LAVA-JATO',washSign.x,washSign.z,angle);

 }
 depots.push(...interior.freight,...interiorProps.markets);
 for(const p of viewpoints){yield;access(p,18);const y=height(p.x,p.z+10);box(p.x,y+.65,p.z+10,4,.2,.8,0x886442);for(const dx of [-1.5,1.5])box(p.x+dx,y+.3,p.z+10,.2,.6,.6,0x655744);block(p.x,p.z+10,2);for(let i=-3;i<=3;i++){const x=p.x+i*4,z=p.z+16;box(x,height(x,z)+.65,z,.2,1.3,.2,0x887255);block(x,z,.2)}}
 // Stations already carry their own name at the pumps. The interior's signs
 // are laid out with the buildings by interiorScenery.
 for(const p of pois){yield;
  if(p===coastTown||p.name==='Praia da Brisa'||p.kind==='station'||interior.sites.some(s=>s===p))continue;
  const n=nearestRoute(p.x,p.z),a=n.track.points[n.index],b=n.track.points[n.index+1];
  const angle=Math.atan2(b.x-a.x,b.z-a.z);
  const x=n.x+Math.cos(angle)*9-Math.sin(angle)*20,z=n.z-Math.sin(angle)*9-Math.cos(angle)*20;
  if(!nearRoute(x,z,6)&&interiorProps.clear(x,z))sign(p.name,x,z,angle);
 }
 const towns=villages.map(v=>({name:v.name,...nearest(v.x,v.z)})).filter(v=>v.distance<100);
 for(let i=0;i<20;i++){
  const p=road[i*250],q=road[i*250+1];
  if(stations.some(s=>Math.hypot(s.x-p.x,s.z-p.z)<60))continue;
  const a=Math.atan2(q.x-p.x,q.z-p.z),offset=i===0?-8:8;
  const x=p.x+Math.cos(a)*offset,z=p.z-Math.sin(a)*offset;
  if(i%4===2){
   const ahead=(j:number)=>(i*250-j+5000)%5000;
   towns.sort((u,v)=>ahead(u.index)-ahead(v.index));
   gantry(boards,{x,z},a,8,towns.map(t=>t.name),'',!nearRoute(2*p.x-x,2*p.z-z,6),i);
  }else kilometre(boards,{x,z},a,i);
 }
 const shore=lakes[1],overlook=viewpoints[1];
 const trail=Array.from({length:38},(_,i)=>{const t=i/37;return new T.Vector3(overlook.x+10*Math.sin(t*Math.PI*2),0,T.MathUtils.lerp(overlook.z+19,shore.z-lakeRadius(shore.r,-Math.PI/2)-10,t))});
 addPavement(ribbon(trail,3,0xb8aa7d,.075));
 const lakeWater=waters.lake;
 for(const p of lakes){yield;const g=new T.CircleGeometry(p.r+6,96);g.rotateX(-Math.PI/2);g.translate(p.x,12,p.z);worldUV(g,7);const water=new T.Mesh(g,lakeWater);scene.add(water);
  for(let i=0;i<28;i++){const a=i*2.39996,r=lakeRadius(p.r,a)+5+i%9,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;
   // The footpath from the lookout is built locally, outside the road index.
   const distance=Math.min(nearestRoute(x,z,detailVerge).distance,p===shore?nearest(x,z,trail).distance:Infinity);
   if(distance<15||!wildDetailArea(x,z,distance)||deepWater(x,z))continue;
   if(i%3===0){const stone=new T.Mesh(rock,natureMaterial('moss',0x938c76));stone.position.set(x,height(x,z)+.18,z);stone.scale.set(1.1,.65,.8);scene.add(stone);fixed.push(rockObstacle(stone))}
   else for(let j=0;j<3;j++)box(x+j*.18,height(x,z)+.5,z+.12*j,.08,1+j*.13,.08,0x818b58);
  }}
 // Small interior destinations make the branches worth exploring.
 const falls=specials.find(p=>p.kind==='waterfall')!;
 const lookout=waterfall(falls,height(falls.x,falls.z),fixed,serviceFixtures,waters.pool);
 scene.add(lookout.group);
 sign('MIRANTE  ·  CACHOEIRA',lookout.sign.x,lookout.sign.z,lookout.yaw);
 for(const p of specials){access(p,p.kind==='farm'?35:p.kind==='waterfall'?14:24);const safe=(x:number,z:number,r=4)=>!nearRoute(x,z,r+5);
  if(p.kind==='farm'){const x=p.x-30,z=p.z-25,y=height(x,z);if(safe(x,z,10)){box(x,y+3,z,16,6,12,0xb97851,'stucco');const roof=new T.Mesh(pyramidRoof(12,4),buildingMaterial('terracotta',0x8b5a45));roof.position.set(x,y+8,z);roof.rotation.y=Math.PI/4;scene.add(roof);wall(x,z,16,12)}
   for(let i=0;i<7;i++){const x=p.x-75+i*5,z=p.z+30;if(safe(x,z,3)){scene.add(terrainPatch(x,z,3,0x9b8c43));for(let j=0;j<6;j++){const zz=z+j*5;if(!safe(x,zz,2))continue;box(x,height(x,zz)+.65,zz,.5,1.3,.5,0x9eac54)}}}
  }else if(p.kind==='camp'){for(let i=0;i<4;i++){const x=p.x+(i%2?16:-16),z=p.z+Math.floor(i/2)*15,y=height(x,z);if(!safe(x,z,3))continue;const tent=new T.Mesh(new T.ConeGeometry(3,3.5,4),material(i%2?0xc6a667:0x87947d));tent.position.set(x,y+1.75,z);tent.rotation.y=Math.PI/4;scene.add(tent);block(x,z,2.6)}
  }
 }
 for(const route of routes){yield;
  if(route.roadClass||route.id==='main'||route.id===BRISA_VIADUCT)continue;
  for(const i of [8,route.points.length-9]){
   const p=route.points[i],q=route.points[i+1],angle=Math.atan2(q.x-p.x,q.z-p.z);
   const dir=route.surface==='asfalto'&&i===8?-1:1;
   const x=p.x+dir*Math.cos(angle)*9,z=p.z-dir*Math.sin(angle)*9;
   if(nearRoute(x,z,6)||!interiorProps.clear(x,z)||fixed.some(o=>Math.hypot(o.x-x,o.z-z)<o.r+3))continue;
   if(route.surface==='terra')sign(route.name+' · terra',x,z,angle);
   else gantry(boards,{x,z},angle+(dir<0?Math.PI:0),9,roadTitle(route.name));
  }
 }
 yield* boards.finish();
 // Two separated, tapered access lanes let riders pull off the Poente in either direction.
 const posto=stations.find(p=>p.name==='Posto Trevo do Poente')!,axis=nearestRoute(posto.x,posto.z),pt=axis.track.points;
 for(const dir of [-1,1]){
  const a=pt[axis.index+dir*19],b=pt[axis.index+dir*19+1],w=b.distanceTo(a);
  const start=a.clone().add(new T.Vector3((b.z-a.z)/w*6.9,0,-(b.x-a.x)/w*6.9)),end=new T.Vector3(posto.x,0,posto.z);
  const path=new T.CatmullRomCurve3([start,pt[axis.index+dir*12].clone().lerp(end,.24),pt[axis.index+dir*6].clone().lerp(end,.60),end]);
  addPavement(ribbon(path.getPoints(40),5.5,0x555d59,.145));
 }
 // Farmsteads have a porch, tiled gable, shelter and either crops or a water tower.
 const grainGeo=new T.ConeGeometry(.42,1.55,4);
 const parcel=horizons.roads[2];
 for(let i=36;i<parcel.points.length-2;i+=101+(i%49)){yield;
  const p=parcel.points[i],q=parcel.points[i+1],heading=Math.atan2(q.x-p.x,q.z-p.z),side=i%2?1:-1;
  const x=p.x+Math.cos(heading)*side*(31+i%17),z=p.z-Math.sin(heading)*side*(31+i%17);
  if(nearRoute(x,z,17)||pois.some(v=>Math.hypot(x-v.x,z-v.z)<90)||Math.abs(x-horizons.creek.x)<80)continue;
  const y=height(x,z),w=7+i%4;
  box(x,y+1.6,z,w,3.4,7,i%3?0xe3d5ad:0xc4d1ba,'stucco');wall(x,z,w,7);
  for(const slope of [-1,1])box(x,y+3.9,z+slope*1.92,w+.9,.24,4.5,0xaf6140,'terracotta').rotation.x=slope*.35;
  box(x,y+1,z+3.54,1.25,2.1,.12,0x48676a);box(x+2,y+1.6,z+3.57,1.2,.9,.1,0x768f89);
  box(x,y+2.8,z+4.7,w,.16,2.6,0xb8784d,'enamel');
  for(const dx of [-1,1])box(x+dx*(w/2-.3),y+1.35,z+5.8,.16,2.7,.16,0x705139,'timber');
  const tx=x+15,tz=z+9,base=height(tx,tz);
  if(!nearRoute(tx,tz,10)){
   if(i%3){for(const dx of [-1,1])for(const dz of [-1,1])box(tx+dx,base+2,tz+dz,.23,4,.23,0x765b43,'timber');
    box(tx,base+4.8,tz,3.4,1.8,3.4,0x9aaab0);wall(tx,tz,2.4,2.4)}
   else{box(tx,base+3,tz,12,.38,7,0xa5674c);for(const dx of [-5,5])for(const dz of [-3,3]){box(tx+dx,base+1.5,tz+dz,.3,3,.3,0x725338);block(tx+dx,tz+dz,.2)}}
  }
  const crop=new T.InstancedMesh(grainGeo,material(0xb7a350),72),plant=new T.Object3D();let count=0;
  for(let row=0;row<6;row++)for(let j=0;j<12;j++){const xx=x-10-row*1.35,zz=z-7+j*1.45;if(nearRoute(xx,zz,9))continue;plant.position.set(xx,height(xx,zz)+.64,zz);plant.rotation.y=row+j;plant.updateMatrix();crop.setMatrixAt(count++,plant.matrix)}
  crop.count=count;crop.computeBoundingSphere();scene.add(crop);
 }
 for(const place of viewpoints.slice(3)){yield;
  const x=place.x,z=place.z+4,y=height(x,z);
  for(const dx of [-2.8,2.8])for(const dz of [-2,2]){box(x+dx,y+1.45,z+dz,.22,2.9,.22,0x725340,'timber');block(x+dx,z+dz,.17)}
  for(const side of [-1,1])box(x,y+3.3,z+side*1.22,7.2,.23,2.9,0xb47854,'terracotta').rotation.x=side*.36;
 }
 const sitio=specials.find(p=>p.name==='Sítio do Milharal')!,sy=height(sitio.x,sitio.z);
 box(sitio.x,sy+1.7,sitio.z,10,3.5,7,0xeadab8,'stucco');wall(sitio.x,sitio.z,10,7);
 for(const side of [-1,1]){
  box(sitio.x,sy+4.2,sitio.z+side*1.9,11,.25,4.4,0xad603b,'terracotta').rotation.x=side*.39;
  box(sitio.x+side*2.9,sy+1.8,sitio.z+3.55,1.2,1.25,.1,0x4d7379);
 }
 box(sitio.x,sy+1.1,sitio.z+3.56,1.2,2.2,.14,0x63503e,'timber');
 const lane=horizons.roads[3],square=Math.floor((lane.points.length-1)*.32);
 for(let i=-3;i<=3;i++){
  const index=square+i*5,p=lane.points[index],q=lane.points[index+1],yaw=Math.atan2(q.x-p.x,q.z-p.z),side=i%2?1:-1;
  const x=p.x+Math.cos(yaw)*side*(18+Math.abs(i)),z=p.z-Math.sin(yaw)*side*(18+Math.abs(i)),y=height(x,z);
  if(fixed.some(o=>Math.hypot(x-o.x,z-o.z)<o.r+6))continue;
  const angle=yaw-side*Math.PI/2;
  const piece=(dx:number,dy:number,dz:number,w:number,h:number,d:number,color:number,finish?:Finish)=>{
   const m=box(x+Math.cos(angle)*dx+Math.sin(angle)*dz,y+dy,z-Math.sin(angle)*dx+Math.cos(angle)*dz,w,h,d,color,finish);m.rotation.y=angle;return m};
  piece(0,1.65,0,8,3.4,6.5,[0xdfc49d,0xb5cfc5,0xe4d8bb][(i+3)%3],'stucco');wall(x,z,8,6.5,angle);
  for(const sign of [-1,1]){const roof=piece(0,3.8,sign*1.8,9,.22,4,0xb26643,'terracotta');roof.rotateX(sign*.33);
   piece(sign*2.4,1.75,3.29,1.2,1,.12,0x567879)}
  piece(0,1.05,3.33,1.1,2.1,.14,0x68513e,'timber');
 }
 const chapel=villages[villages.length-1],cx=chapel.x-13,cz=chapel.z+56,cy=height(cx,cz);
 box(cx,cy+2.7,cz,8,5.4,13,0xe9ddbe,'stucco');wall(cx,cz,8,13);
 for(const side of [-1,1])box(cx+side*2.1,cy+6,cz,4.8,.32,14,0xaf6849,'terracotta').rotation.z=-side*.32;
 box(cx,cy+4,cz-6.5,3.3,8,2.7,0xeadbc1,'stucco');box(cx,cy+7,cz-7.9,1,1.35,.14,0x5e5243);
 box(cx,cy+8.9,cz-6.5,.18,1.9,.18,0x685247);box(cx,cy+9.2,cz-6.5,1.1,.16,.16,0x685247);
 // Cull permanent landmarks by cell, retaining their logical service records.
 const landmarks=new Map<string,StaticCell>();
 for(const object of [...scene.children]){yield;
  if(existing.has(object))continue;
  const bounds=new T.Box3().setFromObject(object),mid=bounds.getCenter(new T.Vector3());
  if(bounds.isEmpty()||bounds.max.x-bounds.min.x>1400||bounds.max.z-bounds.min.z>1400)continue;
  const key=Math.round(mid.x/256)+','+Math.round(mid.z/256);
  let group=landmarks.get(key);if(!group){group=new StaticCell();landmarks.set(key,group);group.userData.center=new T.Vector3(Math.round(mid.x/256)*256,0,Math.round(mid.z/256)*256);scene.add(group)}group.add(object);
 }
 // Reuse the unit box for the remaining static railings, posts and walls.
 // Home doors, signs and service groups retain their individual transforms.
 const unitBox=new T.BoxGeometry(),boxPaint=new T.MeshStandardMaterial({roughness:.9});
 const boxMaterials=new Set(materials.values());
 for(const group of landmarks.values()){
  const boxes=group.children.filter((o):o is T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>=>
   o instanceof T.Mesh&&o.geometry instanceof T.BoxGeometry&&(o.userData.finish||boxMaterials.has(o.material))&&
   o.userData.sharedGeometry&&o.castShadow&&o.visible&&!o.children.length);
  const buckets=new Map<Finish|undefined,typeof boxes>();
  for(const part of boxes){
   const finish=part.userData.finish;
   const list=buckets.get(finish)??[];
   list.push(part);buckets.set(finish,list);
  }
  for(const [finish,parts] of buckets){
   if(parts.length<2)continue;
   const batch=new T.InstancedMesh(unitBox,finish?buildingMaterial(finish):boxPaint,parts.length);
   for(const [i,part] of parts.entries()){
    const {width,height,depth}=part.geometry.parameters;
    part.updateMatrix();
    batch.setMatrixAt(i,part.matrix.clone().scale(new T.Vector3(width,height,depth)));
    batch.setColorAt(i,part.material.color);
    group.remove(part);
    if(i%64===63)yield;
   }
   batch.castShadow=batch.receiveShadow=true;
   group.add(batch);
  }
  group.freeze();yield;
 }
 // A coarse ring samples the physical plateau beyond the detailed terrain tiles.
 // Each concentric square shares an edge with its neighbour. The inner one
 // includes all 8 m vertices on the boundary of the 7 x 7 detailed tiles.
 const radii=[896,1024,1536,2304,3328,4608,6144],rimSteps=224;
 const distant=new T.BufferGeometry(),coords:number[]=[],faces:number[]=[];
 for(const [row,r] of radii.entries()){
  for(let edge=0;edge<4;edge++)for(let i=0;i<rimSteps;i++){
   const u=r*(2*i/rimSteps-1);
   coords.push(edge===0?u:edge===1?r:edge===2?-u:-r,0,edge===0?-r:edge===1?u:edge===2?r:-u);
   if(row){const a=(row-1)*4*rimSteps+edge*rimSteps+i,b=(row-1)*4*rimSteps+(edge*rimSteps+i+1)%(4*rimSteps);
    faces.push(a,b,a+4*rimSteps,b,b+4*rimSteps,a+4*rimSteps)}
  }
 }
 distant.setAttribute('position',new T.Float32BufferAttribute(coords,3));distant.setIndex(faces);
 const ridgeMat=new T.MeshStandardMaterial({color:0x889a77,roughness:1,side:T.DoubleSide,flatShading:true});
 const ridgeMesh=new T.Mesh(distant,ridgeMat);scene.add(ridgeMesh);
 // Local chunks: terrain, groves and rocks have bounded cost even on a 20 km trip.
 type Chunk=ReturnType<typeof chunk> extends Generator<void,infer R,void>?R:never;
 const chunks=new Map<string,Chunk>();const dummy=new T.Object3D();
 const queue=new WorkQueue(),states=new Map<string,ChunkState>();
 let activeChunks=0,lastUpdateTime=0,colliderMs=0,viewDistance=700;
 const landMaterial=regionalGround(surfaceMaterial('grass',0xffffff,true)),sandMaterial=surfaceMaterial('sand',0xffffff,true);
 function release(group:T.Group){group.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();else if(o instanceof T.Mesh){if(!o.userData.sharedGeometry)o.geometry.dispose();if(!o.userData.sharedMaterial)(o.material as T.Material).dispose()}});group.removeFromParent()}

 function* chunk(gx:number,gz:number){const group=new StaticCell(),hits:Obstacle[]=[],cx=gx*256,cz=gz*256;let complete=false;
  try{
  const land=yield* terrainSteps(cx,cz,256,terrainSurface(cx,cz)==='sand'?sandMaterial:landMaterial);
  // Roads and buildings already cover much of this tile. Fill exposed ground last.
  land.renderOrder=2;
  land.userData.sharedMaterial=true;group.add(land);yield;
  yield* buildRoads(gx,gz,group,hits);yield;buildSpeedHumps(gx,gz,group);yield;
  const closeProps=new T.Group();group.add(closeProps);
  yield* interiorProps.build(gx,gz,group,hits,closeProps);yield;
  let seed=((gx*73856093)^(gz*19349663)^73129)>>>0;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};const samples=[];
  const rocks=new Map<boolean,T.Matrix4[]>();
  const nearbySites=pois.filter(p=>Math.abs(p.x-cx)<214&&Math.abs(p.z-cz)<214);
  // The half-diagonal covers scenery at the very corners of the cell.
  const roadReach=128*Math.SQRT2+detailVerge;
  const roadDistance=nearestRoute(cx,cz,roadReach).distance;
  for(let i=0;i<150;i++){
   if(i%8===0)yield;
   const x=cx+(rand()-.5)*256,z=cz+(rand()-.5)*256;
   if(x<-1700&&Math.abs(height(x+4,z)-height(x-4,z))>3.5)continue;
   if(inCoastalCity(x,z)||!interiorProps.clear(x,z))continue;
   const verge=roadDistance<roadReach?nearestRoute(x,z,detailVerge):undefined;
   const distance=verge?.distance??Infinity;
   const planted=verge&&distance<44&&cropRoads.has(verge.track.id);
   if(distance<15||deepWater(x,z)||(z>=riverStart&&z<=riverEnd&&Math.abs(x-riverX(z))<48)
    ||nearbySites.some(p=>Math.hypot(x-p.x,z-p.z)<(p.kind==='village'?85:45))
    ||lakes.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+20))continue;
   const s=.7+rand()*1.1;
   if(i<135){
    // Finish the original random draw first so rocks, shrubs and all
    // subsequent candidates keep their exact positions.
    const r=rand(),rotation=rand()*Math.PI*2,tint=rand(),kind=plantAt(x,z,r);
    if(planted||!keepWildDetail(x,z,distance,kind))continue;
    samples.push({x,y:height(x,z),z,s,r,rotation,tint,kind});
   }else{
    const yaw=rand()*6;
    if(planted||!keepWildDetail(x,z,distance))continue;
    dummy.position.set(x,height(x,z)+.5*s,z);dummy.scale.set(s*1.5,s,s);
    dummy.rotation.set(0,yaw,0);dummy.updateMatrix();
    const moss=mossyRock(x,z),list=rocks.get(moss)??[];
    list.push(dummy.matrix.clone());rocks.set(moss,list);
    hits.push(rockObstacle(dummy));
   }
  }
  yield;const plants=vegetation(samples);plants.details.add(closeProps);group.add(plants.group);hits.push(...plants.hits);
  for(const [moss,matrices] of rocks){
   yield;
   const batch=rockBatch(moss,matrices.length);
   matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
   batch.castShadow=true;batch.computeBoundingSphere();group.add(batch);
  }
  yield;enableShadows(group);
  yield;group.freeze();
  const canSimplify=roadDistance>=195&&!pois.some(p=>Math.hypot(p.x-cx,p.z-cz)<245);
  if(canSimplify){
   const full=land.geometry.index!;
   if(!terrainIndices){
    terrainIndices=new Uint16Array(full.count+coarse.length);
    terrainIndices.set(full.array);terrainIndices.set(coarse,full.count);
   }
   // Share immutable CPU data, with a separate disposable GPU buffer per tile.
   land.geometry.setIndex(new T.BufferAttribute(terrainIndices,1));
   land.geometry.setDrawRange(0,full.count);
  }
  complete=true;return {group,land,simplified:false,canSimplify,details:plants.details,hits,cx,cz,lastUsed:0};
  }finally{if(!complete)release(group)}
 }
 enableShadows(scene);
 // Simplify the interior of distant tiles; retain every perimeter vertex
 // so the adjacent high-resolution lattice has exactly the same seam.
 const coarse:number[]=[],idx=(x:number,z:number)=>z*33+x;
 for(let z=0;z<32;z+=2)for(let x=0;x<32;x+=2){
  const a=idx(x,z),b=idx(x+2,z),c=idx(x+2,z+2),d=idx(x,z+2);
  if(x>0&&x<30&&z>0&&z<30){coarse.push(a,d,b,d,c,b);continue}
  const rim=[a];if(x===0)rim.push(idx(x,z+1));rim.push(d);if(z===30)rim.push(idx(x+1,z+2));rim.push(c);
  if(x===30)rim.push(idx(x+2,z+1));rim.push(b);if(z===0)rim.push(idx(x+1,z));
  for(let i=0;i<rim.length;i++)coarse.push(idx(x+1,z+1),rim[i],rim[(i+1)%rim.length]);
 }
 let terrainIndices:Uint16Array|undefined;
 let physicsCell='',lastPlan='';let ready=false;
 let cell='';const birds=new T.Group();for(let i=0;i<12;i++){const bird=new T.Mesh(new T.ConeGeometry(.5,2,3),material(0x55645c));bird.rotation.z=Math.PI/2;birds.add(bird)}scene.add(birds);
 const updateHomes=homeLighting(scene,homes);
 const updatePlaceLights=makePlaceLights(scene,fixed,serviceFixtures);
 const fixedCells=new Map<string,Obstacle[]>();
 for(const obstacle of fixed){
  const key=Math.round(obstacle.x/256)+','+Math.round(obstacle.z/256);
  if(!fixedCells.has(key))fixedCells.set(key,[]);fixedCells.get(key)!.push(obstacle);
 }
 const eye=new T.Vector3(),view=new RenderView(),hidden:T.Object3D[]=[];
 const clipped:StaticCell['roads']=[];
 function restoreView(){
  for(const group of hidden)group.visible=true;
  for(const road of clipped)road.restore();
  clipped.length=0;
  hidden.length=0;
 }
 // Limit each pass independently. Preserve off-camera casters only when
 // refreshing the sun map. Side cameras (photos, mirror) get their own view.
 function cull(camera:T.Camera,shadow?:T.Frustum){
  restoreView();
  const {frustum}=view.set(camera);
  function test(group:StaticCell){
   if(!group.visible||!group.parent)return;
   if(!frustum.intersectsBox(group.bounds)&&!shadow?.intersectsBox(group.bounds)){
    hidden.push(group);
    group.visible=false;
    return;
   }
   for(const road of group.roads){
    if(!road.mesh.visible)continue;
    if(road.clip(frustum,shadow))clipped.push(road);
    else{hidden.push(road.mesh);road.mesh.visible=false}
   }
   for(const {object,bounds} of group.batches){
    if(object.visible&&!frustum.intersectsBox(bounds)&&!shadow?.intersectsBox(bounds)){
     hidden.push(object);
     object.visible=false;
    }
   }
  }
  for(const group of landmarks.values())test(group);
  for(const c of chunks.values())test(c.group);
 }
 // Moving objects must stay outside the static landmark cells.
 const updateLandscape=makeLandscapeLife(scene,interiorProps.blossoms);
 return {updateLandscape,courierWalls:fixed as readonly Obstacle[],waters,stageRocks,cull,restoreView,setViewDistance(v:number){viewDistance=Math.min(900,Math.max(300,v))},get ready(){return ready},queue,get activeChunks(){return activeChunks},get colliderMs(){return colliderMs},get chunkCount(){return chunks.size},homes,setHomeAccess(allowed:(index:number)=>boolean,visiting?:(index:number)=>boolean){
  for(const home of homes)if(home.setOwned(allowed(home.index),visiting?.(home.index)))physicsCell='';
 },workplaces,dealers,shops,depots,convenienceStores,pumps,washBays,townStops:interiorProps.townStops,updatePlaceLights,update(x:number,z:number,time:number,speed=0,heading=0,loading=false){
  lookout.update(x,z,time);
  spillway(x,z,time);
  updateHomes(x,z,time);waters.update(time);const gx=Math.round((x+Math.sin(heading)*Math.min(95,speed*2))/256),gz=Math.round((z+Math.cos(heading)*Math.min(95,speed*2))/256),key=gx+','+gz;if(key!==cell){cell=key;

  ridgeMesh.visible=x<-1800&&viewDistance>768;
  queue.cancel('ridge');
  if(ridgeMesh.visible){const px=gx*256,pz=gz*256;
   queue.add('ridge',(function*(){
    const v=distant.attributes.position.clone();
    for(let row=0;row<radii.length;row++){
     const stride=row===0?1:row===1?4:14,length=rimSteps*4,base=row*length;
     for(let i=0;i<length;i+=stride){if(i%(stride*16)===0)yield;const j=base+i;v.setY(j,height(px+v.getX(j),pz+v.getZ(j)))}
     yield;
     for(let i=0;i<length;i+=stride)for(let j=1;j<stride;j++)v.setY(base+i+j,T.MathUtils.lerp(v.getY(base+i),v.getY(base+(i+stride)%length),j/stride));
    }
    yield;distant.attributes.position.array.set(v.array);distant.attributes.position.needsUpdate=true;
    distant.computeVertexNormals();distant.computeBoundingSphere();ridgeMesh.position.set(px,0,pz);
   })(),1500);
  }
  }
  const nextX=Math.round((x+Math.sin(heading)*Math.min(512,Math.abs(speed)*8))/256);
  const nextZ=Math.round((z+Math.cos(heading)*Math.min(512,Math.abs(speed)*8))/256);
  const planKey=key+':'+nextX+','+nextZ;
  if(planKey!==lastPlan){lastPlan=planKey;
   const wanted=new Map<string,{a:number;b:number;priority:number}>();
   for(const [px,pz] of [[gx,gz],[nextX,nextZ]])for(let a=px-STREAMING_TUNING.radius;a<=px+STREAMING_TUNING.radius;a++)for(let b=pz-STREAMING_TUNING.radius;b<=pz+STREAMING_TUNING.radius;b++){
    const k=a+','+b,priority=Math.hypot(a*256-x,b*256-z);
    wanted.set(k,{a,b,priority});
   }
   for(const [k,state] of states)if(state==='loading'&&!wanted.has(k)){queue.cancel(k);states.delete(k)}
   for(const [k,{a,b,priority}] of wanted){
    const cached=chunks.get(k);
    if(cached){cached.lastUsed=time;cached.group.visible=true;if(!cached.group.parent)scene.add(cached.group);states.set(k,'active');continue}
    if(queue.has(k)){queue.prioritize(k,priority);continue}
    states.set(k,'loading');
    queue.add(k,(function*(){const c=yield* chunk(a,b);c.lastUsed=time;chunks.set(k,c);states.set(k,'active');scene.add(c.group);physicsCell=''})(),priority);
   }
   for(const [k,c] of chunks)if(!wanted.has(k)&&Math.max(Math.abs(c.cx/256-gx),Math.abs(c.cz/256-gz))>STREAMING_TUNING.retainRadius){
    c.group.visible=false;c.group.removeFromParent();states.set(k,'ready');
   }
  }
  // The loading screen can use more of each refresh, without increasing
  // the streaming budget or delaying physics while riding.
  if(loading)queue.run(16.7,6,256);
  else queue.run(lastUpdateTime?time-lastUpdateTime:16.7);
  lastUpdateTime=time;
  // Retain a bounded LRU cache, disposing at most one old tile per frame.
  if(chunks.size>STREAMING_TUNING.maxCached){
   let oldestKey='',oldest:Chunk|undefined;
   for(const [k,c] of chunks)if(states.get(k)==='ready'&&(!oldest||c.lastUsed<oldest.lastUsed)){oldest=c;oldestKey=k}
   if(oldest){states.set(oldestKey,'unloading');release(oldest.group);chunks.delete(oldestKey);states.delete(oldestKey)}
  }
  eye.set(x,height(x,z),z);
  for(const g of landmarks.values())g.visible=g.bounds.distanceToPoint(eye)<viewDistance+32;
  activeChunks=0;
  ready=true;
  const playerX=Math.round(x/256),playerZ=Math.round(z/256);
  for(let a=playerX-1;a<=playerX+1;a++)for(let b=playerZ-1;b<=playerZ+1;b++)if(!chunks.has(a+','+b))ready=false;
  const ox=Math.round(x/256),oz=Math.round(z/256),physicsKey=ox+','+oz;
  if(physicsCell!==physicsKey){const colliderStart=performance.now();physicsCell=physicsKey;obstacles.length=0;
   for(const home of homes)if(!home.owned&&!home.visiting)obstacles.push(home.barrier);
   for(let i=ox-1;i<=ox+1;i++)for(let j=oz-1;j<=oz+1;j++){const key=i+','+j;obstacles.push(...(fixedCells.get(key)??[]),...(chunks.get(key)?.hits??[]))}colliderMs=performance.now()-colliderStart;
  }
  for(const c of chunks.values()){
   if(!c.group.parent)continue;
   c.group.visible=c.group.bounds.distanceToPoint(eye)<viewDistance+32;
   if(!c.group.visible)continue;
   activeChunks++;
   const d=Math.hypot(c.cx-x,c.cz-z);
   c.details.visible=d<BIOME_TUNING.detailDistance+(c.details.visible?24:-24);
   if(c.canSimplify){
    const simplify=d>(c.simplified?380:450);
    if(simplify!==c.simplified){
     const g=c.land.geometry,full=g.index!.count-coarse.length;
     g.setDrawRange(simplify?full:0,simplify?coarse.length:full);
     c.simplified=simplify;
    }
   }
  }
  birds.position.set(x,height(x,z)+55,z);birds.children.forEach((b,i)=>b.position.set(Math.sin(time*.00012+i*.2)*100,Math.sin(time*.002+i)*2,Math.cos(time*.00012+i*.2)*100));}};
}

export function makeWorld(scene:T.Scene){
 const work=makeWorldSteps(scene);let next=work.next();while(!next.done)next=work.next();return next.value;
}
export async function makeWorldProgressively(scene:T.Scene,onProgress?:()=>void){
 const work=makeWorldSteps(scene);let generationMs=0,maxGenerationStepMs=0;
 for(;;){
  const start=performance.now();
  do{const stepStart=performance.now(),next=work.next(),stepMs=performance.now()-stepStart;generationMs+=stepMs;maxGenerationStepMs=Math.max(maxGenerationStepMs,stepMs);if(next.done)return Object.assign(next.value,{generationMs,maxGenerationStepMs})}while(performance.now()-start<6);
  onProgress?.();await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 }
}
