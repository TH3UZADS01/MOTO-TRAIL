import guardModel from './handguard.json';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {VehicleId} from './vehicles';
import type {BikeStyle,RimFit} from './bike-style';
import type {Kit} from './custom-kit.mjs';
import {customPaint} from './custom-paint';
import type {makeHeadlight} from './headlight';

// Grip height, depth and top of the tank / centre spine in chassis space.
const anchors:Record<VehicleId,[number,number,number]>={
 pop:[1.02,.24,.632],cub:[1.03,.23,.417],cg150:[1.04,.22,.91],
 sahara:[1.25,.21,1.14],gsx750:[.89,.34,.97],twister:[.98,.30,.892],
 r1200gs:[1.16,.28,1.10],xt660r:[1.18,.35,1.02],saveiro:[.987,.43,1.049],tiger660:[.987,.43,1.049],tiger800:[1.2,.38,1.06],africaTwin:[1.17,.18,1.065],yz450f:[1.23,.25,.96],crf450r:[1.23,.25,.96],ktm450:[1.21,.27,.96],
 biz:[.988,.238,.76],r15:[.815,.28,.933],xj6:[1.03,.30,1.01],harley:[1.10,.16,.85],urban:[1.049,.185,.901],caloi:[.91,.15,.304]
};
const stockGlass:Partial<Record<VehicleId,string>>={
 r15:'Body_Windshield',sahara:'Body_Windshield',gsx750:'Body_Matte__662F2F2F__spec_trans',
 xt660r:'Steering_Glass',saveiro:'Body_Glass',tiger660:'Body_Glass',tiger800:'Body_Glass',africaTwin:'Body_glass_500ox',r1200gs:'Body_object_10'
};
type Bike={body:T.Group;steering:T.Group;wheels:T.Group[];rider:T.Group;paintMaterials:T.MeshStandardMaterial[]};
type XYZ=[number,number,number];
const material=(color:T.ColorRepresentation,metalness=.05,roughness=.6)=>new T.MeshStandardMaterial({color,roughness,metalness});
function part(group:T.Group,geometry:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const mesh=new T.Mesh(geometry,m);
 mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=!m.transparent;
 group.add(mesh);return mesh;
}
function box(group:T.Group,m:T.Material,w:number,h:number,d:number,x=0,y=0,z=0,r=.008){
 return part(group,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,x,y,z);
}
function rod(group:T.Group,m:T.Material,start:XYZ,end:XYZ,r=.009){
 const a=new T.Vector3(...start),b=new T.Vector3(...end),v=b.clone().sub(a);
 const tube=part(group,new T.CylinderGeometry(r,r,v.length(),8),m);
 tube.position.lerpVectors(a,b,.5);tube.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
}
// Build a tapered shell from horizontal sections [height, width, depth, corner radius, fore/aft offset].
type Section=[number,number,number,number,number?];
function shellShape(g:T.Group,m:T.Material,rows:Section[]){
 const points:number[]=[],index:number[]=[];
 const n=20;
 for(const [i,[y,w,d,r,z=0]] of rows.entries()){
  for(let j=0;j<n;j++){
   const quadrant=Math.floor(j/5),a=(quadrant+(j%5)/4)*Math.PI/2;
   const xSign=quadrant===0||quadrant===3?1:-1;
   points.push(xSign*(w/2-r)+r*Math.cos(a),y,z+(quadrant<2?1:-1)*(d/2-r)+r*Math.sin(a));
   const k=i*n+j,l=i*n+(j+1)%n;
   if(i)index.push(k-n,k,l,l,l-n,k-n);
  }
 }
 const last=(rows.length-1)*n;
 for(let j=1;j<n-1;j++)index.push(0,j,j+1,last,last+j+1,last+j);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setIndex(index);geo.computeVertexNormals();
 return part(g,geo,m);
}
// Bake fixed details once per material. The GPS display and moving assemblies remain independent.
function batch(g:T.Group){
 const buckets=new Map<T.Material,T.BufferGeometry[]>();
 g.updateWorldMatrix(true,true);
 const inverse=g.matrixWorld.clone().invert();
 g.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
  geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
  geo.deleteAttribute('uv');
  const list=buckets.get(o.material)??[];
  list.push(geo);buckets.set(o.material,list);
  if(geo!==o.geometry)o.geometry.dispose();
 });
 g.clear();
 for(const [m,list] of buckets){
  part(g,mergeGeometries(list),m);
  for(const geo of list)geo.dispose();
 }
}
function webbing(g:T.Group,m:T.Material,points:XYZ[],width:number){
 const strip=new T.BufferGeometry(),vertices:number[]=[],indices:number[]=[];
 points.forEach(([x,y,z],i)=>{
  for(const s of [-1,1])vertices.push(x+s*width/2,y,z);
  const j=i*2;
  if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
 });
 strip.setAttribute('position',new T.Float32BufferAttribute(vertices,3));strip.setIndex(indices);strip.computeVertexNormals();
 part(g,strip,m);
}
// Grip centre, rearward sweep, vertical slope and lever clearance, in neutral chassis space.
// Shear the spine along the grip while keeping the shield facing the road.
const gripMount:Record<VehicleId,[number,number,number,number,number,number]>={
 pop:[.304,1.002,.18,.15,0,1.25],cub:[.30,1.013,.203,.12,0,1.13],cg150:[.277,1.004,.182,.2,-.04,1.23],
 sahara:[.334,1.226,.13,.34,-.13,1.52],gsx750:[.278,.843,.348,.54,-.38,1.65],twister:[.34,.961,.258,.29,0,1.55],
 r1200gs:[.378,1.157,.251,.37,-.04,1.52],xt660r:[.323,1.2,.2095,.345,-.048,1.6],saveiro:[.322,1.081,.321,.31,0,1.56],tiger660:[.322,1.081,.321,.31,0,1.56],tiger800:[.38,1.2,.23,.36,0,1.6],africaTwin:[.333,1.147,.178,.36,0,1.69],yz450f:[.36,1.226,.211,.31,0,1.6],crf450r:[.36,1.226,.211,.31,0,1.6],ktm450:[.39,1.21,.222,.27,0,1.56],
 biz:[.249,.988,.238,.15,0,1.05],r15:[.275,.815,.28,.15,-.12,1.15],xj6:[.35,1.03,.30,.25,0,1.08],harley:[.277,1.041,.122,.55,-.20,1.55],urban:[.298,1.046,.185,.33,-.06,1.3],caloi:[.245,.908,.158,.29,0,1.31]
};
function handguards(group:T.Group,id:VehicleId,materials:Record<string,T.Material>){
 const [width,,,sweep,slope,reach]=gripMount[id];
 for(const [name,data] of Object.entries(guardModel)){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(data.vertices,3));
  geometry.scale(.0001,.0001,.0001);
  geometry.applyMatrix4(new T.Matrix4().set(1,0,0,0, slope,1,0,0, -sweep,0,reach,0, 0,0,0,1));
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  for(const sign of [-1,1]){
   const mesh=part(group,geometry,materials[name],sign*width);
   mesh.name=name;
   mesh.scale.x=sign;

  }
 }
}
// Centres of the grip ends in neutral chassis millimetres, negative X then positive X.
// Slopes dy/d|x| and dz/d|x| follow the rubber barrel, independent of the guard bracket.
type GripFit=[negative:XYZ,positive:XYZ,dy:number,dz:number];
const gripEnds:Record<VehicleId,GripFit>={
 cg150:[[-345,998,165],[344.5,998,165],-.164,-.39],
 pop:[[-369,998,162.5],[381,998,163.5],-.125,-.30],
 sahara:[[-392,1218,117],[370,1218,122],-.043,-.419],
 cub:[[-371,1012,196.5],[371,1012,196.5],-.012,-.15],
 urban:[[-356,1045,165],[356,1045,165],-.08,-.33],
 caloi:[[-303,908,142],[303,908,142],0,-.29],
 gsx750:[[-340,818,313],[340,818,313],-.42,-.58],
 twister:[[-402,960,237],[402,961,236.5],-.014,-.458],
 r1200gs:[[-458,1152,211],[458,1152,211],-.09,-.50],
 xt660r:[[-372,1198,193],[371,1198,193],-.048,-.345],saveiro:[[330,925,520],[330,925,520],0,0],tiger660:[[-415,1082,291],[412,1082,275],0,-.31],tiger800:[[-450,1200,210],[450,1200,210],-.06,-.4],africaTwin:[[-406,1141,141],[406,1141,141],-.073,-.443],
 yz450f:[[-425,1210,177],[425,1210,177],.02,-.20],crf450r:[[-425,1210,177],[425,1210,177],.02,-.20],ktm450:[[-463,1209,207.5],[463,1208,207],.02,-.20],
 biz:[[-306,988,229],[306,988,229],-.14,0],
 r15:[[-329,812,278],[333,812,278],-.14,-.12],
 xj6:[[-413,1030,286],[413,1030,286],-.25,0],
 harley:[[-338,1027,90],[340,1027,90],-.55,-.78]
};
function pcxWeights(group:T.Group,id:VehicleId){
 const [left,right,dy,dz]=gripEnds[id];
 const chrome=material(0xdbe4ec,.56,.14),black=material(0x14181b,.12,.54);
 // The workshop has no environment map. Reflect a soft sky and horizon on the turned metal.
 chrome.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   float h=reflected.y;
   vec3 finish=mix(vec3(.07,.055,.046),vec3(.51,.70,.92),smoothstep(-.07,.13,h));
   finish+=vec3(.54)*exp(-10.*abs(h-.34))+vec3(.33,.31,.27)*exp(-6.*abs(h+.62));
   finish*=.25+.75*smoothstep(.01,.18,abs(reflected.x+.34*reflected.z));
   outgoingLight=outgoingLight*.42+finish*(.12+.88*clamp(dot(outgoingLight,vec3(.86)),0.,1.));
   #include <opaque_fragment>
  `);
 };
 for(const tip of [left,right]){
  const end=new T.Group();group.add(end);
  const axis=new T.Vector3(Math.sign(tip[0]),dy,dz).normalize();
  // Recess the collar slightly into the end face, including on angled throttle caps.
  end.position.set(...tip).multiplyScalar(.001).addScaledVector(axis,-.0025);
  end.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
  const turn=(profile:number[][])=>part(end,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001)),32),chrome);

  // Raised collar, tapered barrel and countersunk outer face.
  turn([[0,0],[15,0],[18,.8],[19,2],[19,8],[18.6,9],[17.9,9.4],[18.1,10],
   [16.4,37],[16,38],[15,39],[13.8,39.4],[12.8,39],[6.1,34],[5,33.8],[0,33.8]]);
  part(end,new T.CylinderGeometry(.0057,.0057,.0015,20),black,0,.034);
  turn([[5.1,34.6],[5.1,35.6],[4.6,36],[2.9,36],[2.7,35.5]]);
  part(end,new T.CylinderGeometry(.0029,.0029,.0013,6),black,0,.0353);
 }
}
function wheelKit(group:T.Group,[radius,halfWidth]:RimFit,alloy:boolean,metal:T.Material){
 const iron=material(0x34383d,.36,.38);
 // Revolve a closed channel so even a wide rear rim seats against both sidewalls.
 const w=halfWidth;
 const section=[[-w,.007],[-w,0],[-w+.003,-.007],[-w*.57,-.012],
  [w*.57,-.012],[w-.003,-.007],[w,0],[w,.007],[-w,.007]];
 const profile=section.map(([x,dr])=>new T.Vector2(radius+dr,x));
 part(group,new T.LatheGeometry(profile,64),metal).rotation.z=Math.PI/2;
 // Spoke outline is authored at a nominal outer radius of .77.
 const r=(radius-.006)/.77;
 const hub=part(group,new T.CylinderGeometry(.247*r,.247*r,.099,24),iron);
 hub.rotation.z=Math.PI/2;
 if(alloy){
  // Five swept split spokes, narrowing into the rim with a fillet at the hub.
  const outline=new T.Shape();
  outline.moveTo(-.113,.176);
  outline.quadraticCurveTo(-.089,.49,-.195,.772);
  outline.lineTo(-.109,.772);
  outline.quadraticCurveTo(-.066,.56,.017,.407);
  outline.quadraticCurveTo(.106,.51,.14,.772);
  outline.lineTo(.208,.772);
  outline.quadraticCurveTo(.18,.443,.083,.176);
  outline.closePath();
  for(let i=0;i<5;i++){
   const spoke=new T.ExtrudeGeometry(outline,{depth:.113,bevelThickness:.012,bevelSize:.011,bevelSegments:2,curveSegments:5});
   spoke.translate(0,0,-.0565).scale(r,r,r).rotateY(Math.PI/2).rotateX(i*Math.PI*.4);
   part(group,spoke,metal);
  }
 }else{
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16,b=a+(i%4<2?.46:-.46),s=i%2?1:-1;
   rod(group,metal,[s*.043,.226*r*Math.cos(b),.226*r*Math.sin(b)],[s*w*.45,.774*r*Math.cos(a),.774*r*Math.sin(a)],.0023);
  }
 }
}
export function touringKit(id:VehicleId,bike:Bike,fits:readonly RimFit[],cargo:T.Group,pet:T.Group,passengerY:number,passengerZ:number,
 head:ReturnType<typeof makeHeadlight>|undefined,tail:T.Mesh,shell:T.MeshStandardMaterial){
 const {body,steering,wheels}=bike,[gripY,gripZ,tankY]=anchors[id];
 const paint=customPaint(id,body,wheels,fits,bike.paintMaterials,passengerY,[cargo,pet,bike.rider,...(head?[head.lens]:[]),tail]);
 const stock=body.getObjectByName(stockGlass[id]??'__none');
 const beam=head?.light.color.clone(),bulb=head?.lens.material.emissive.clone();
 const dark=material(0x171c22),strap=material(0x373d42),steel=material(0xc0c7cd,.57,.32),cloth=material(0x464b50,.01,.94);
 const ruby=material(0xcb1822,.17,.24),reflect=material(0xc4d0d6,.25,.32),casePaint=material(0x232528);
 const factoryCase=cargo.children.filter(o=>o.name==='factory-case');
 dark.side=T.DoubleSide;
 const accent=material(0xcccccc),rim=material(0xb2bbc4,.5,.32);
 const groups=new Map<string,T.Group>();
 const steeringOrigin=steering.position.clone();
 let stamp='',seatUsed=false,loaded:Kit['baggage'],phone:T.MeshBasicMaterial|undefined;
 let marker:T.Mesh|undefined;
 let gpsDisplay:CanvasRenderingContext2D|undefined;
 function show(key:string,parent:T.Group,place:XYZ,make:(g:T.Group)=>void){
  let g=groups.get(key);
  if(!g){
   g=new T.Group();g.name='kit-'+key;g.position.set(...place);
   if(parent===steering)g.position.sub(steeringOrigin);
   if(parent===cargo){
    shellShape(g,dark,[[-.032,.201,.223,.043],[.001,.296,.267,.052],[.026,.306,.277,.052]]);
   }
   make(g);
   if(key!=='gps'&&key!=='guards'&&!key.startsWith('screen-'))batch(g);
   g.traverse(o=>o.layers.mask=parent.layers.mask);
   parent.add(g);groups.set(key,g);
  }
  g.visible=true;return g;
 }
 function screen(g:T.Group,type:Kit['screen']){
  const tall=type==='high',sport=type==='sport',height=tall?.374:sport?.175:.263;
  const glass=material(type==='smoke'?0x192637:0xa2dded,.1,.14);
  glass.transparent=true;glass.opacity=type==='smoke'?.61:.25;glass.side=T.DoubleSide;glass.depthWrite=false;
  const plane=new T.PlaneGeometry(1,1,16,6),p=plane.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)*2,t=p.getY(i)+.5;
   p.setXYZ(i,x*(sport?.149:.184)*(1-.32*t*t+.065*Math.sin(t*Math.PI)),height*t-.052*x*x*t-.024*x**6*t,-height*t*(sport?.82:.52)-.082*x*x);
  }
    plane.computeVertexNormals();part(g,plane,glass);
  const edge:number[]=[];
  for(let j=0;j<=6;j++)edge.push(j*17);
  for(let j=1;j<=16;j++)edge.push(102+j);
  for(let j=5;j>=0;j--)edge.push(j*17+16);
  const lip=new T.CatmullRomCurve3(edge.map(i=>new T.Vector3().fromBufferAttribute(p,i)));
  part(g,new T.TubeGeometry(lip,36,.0028,5),material(0x50626d,.23,.29));
  for(const s of [-1,1]){
   rod(g,dark,[s*(id==='caloi'?.048:.085),-.085,-.05],[s*.113,.065,-.065]);
   box(g,steel,.02,.02,.018,s*.113,.065,-.065);
  }
 }
 function apply(style:BikeStyle){
  const k=style.kit??{},key=JSON.stringify([k,style.finish,style.boxColor]);
  if(k.topCase==='aluminium'&&!style.boxColor)shell.color.setHex(0xc2cbd1);
  if(stamp===key)return;
  stamp=key;
  paint(k,style.finish);
  for(const g of groups.values())g.visible=false;
  if(stock)stock.visible=!k.screen;
  const light=k.lamp&&({white:0xffffff,yellow:0xffc142,ice:0x9ed6ff})[k.lamp];
  if(head&&light){head.light.color.setHex(light);head.lens.material.emissive.setHex(light)}
  else if(head&&beam&&bulb){head.light.color.copy(beam);head.lens.material.emissive.copy(bulb)}
  accent.color.set(k.ink??'#d7dee4');rim.color.set(k.wheel??'#aeb8c2');
  if(k.wheels)wheels.forEach((wheel,i)=>show(String(k.wheels)+i,wheel,[0,0,0],g=>wheelKit(g,fits[i],k.wheels==='alloy',rim)));
  if(k.screen){
   const parent=head?head.light.parent as T.Group:steering;
   const lamp=head?head.light.position.clone().add(parent===steering?steeringOrigin:new T.Vector3()):new T.Vector3(0,1.09,.43);
   show('screen-'+k.screen,parent,id==='tiger660'?[0,.961,.742]:[0,lamp.y+.085,lamp.z-.035],g=>screen(g,k.screen));
  }
  if(id!=='tiger660'&&k.barEnds)show('pcx',steering,[0,0,0],g=>pcxWeights(g,id));
  if(id!=='tiger660'&&k.guards==='on'){
   const [,y,z]=gripMount[id];
   const guards=show('guards',steering,[0,y,z],g=>handguards(g,id,{
    graphite:dark,endWeight:dark,endPlug:steel,accent,alloy:material(0x6a727a,.47,.36),bolt:steel
   }));
   for(const part of guards.children)if(part.name==='endWeight'||part.name==='endPlug')part.visible=!k.barEnds;
  }
  // The R15 uses a central stem mount on the upper triple clamp.
  const stem=id==='r15',xt=id==='xt660r',ml=id==='urban';
  if(k.gps)show('gps',steering,stem?[0,.884,.393]:ml?[0,1.046,.233]:xt?[0,1.143,.299]:[0,gripY,gripZ],g=>{
   if(stem)rod(g,dark,[0,-.012,0],[0,.022,0],.023);
   else if(id==='caloi')rod(g,dark,[.093,0,0],[.093,0,.054],.012);
   else if(ml)rod(g,dark,[.134,0,0],[.159,0,0],.017);
   else if(xt)rod(g,dark,[.081,0,0],[.105,0,0],.017);
   else rod(g,dark,[-.15,0,0],[.15,0,0],.012);
   const x=id==='caloi'?.137:ml?.208:xt?.104:id==='gsx750'?.166:.136,y=ml?.098:xt?.159:id==='gsx750'?.098:.071;
   const frame=new T.Group();frame.position.set(stem?0:x,stem?.09:y,stem?.023:ml?-.057:xt?-.129:-.057);frame.rotation.set(stem?.86:.68,Math.PI,0);g.add(frame);
   // Keep the ML cradle between the mirror stem and the left instrument.
   if(id==='tiger660'){frame.position.set(.144,.096,-.109);frame.scale.set(.76,.76,1)}
   if(ml||id==='caloi')frame.scale.set(.83,.83,1);
   // Attach the short arm to the pivot on the back of the tilted cradle.
   const pivot=new T.Vector3(0,0,-.027).applyQuaternion(frame.quaternion).add(frame.position);
   rod(g,steel,[stem?0:ml?.146:.093,0,0],[pivot.x,pivot.y,pivot.z],.014);
   rod(frame,dark,[0,0,-.038],[0,0,-.008],.026);
   box(frame,strap,.17,.104,.019,0,0,0,.009);
   box(frame,dark,.166,.101,.015,0,0,.004,.007);
   for(const s of [-1,1]){
    box(frame,dark,.014,.042,.029,s*.086,0,0,.006);
    box(frame,strap,.028,.009,.025,0,s*.052,0,.004);
   }
   phone=new T.MeshBasicMaterial({color:0x11483e,toneMapped:false});
   part(frame,new T.PlaneGeometry(.149,.094),phone,0,0,.012);
   box(frame,material(0x103932),.149,.094,.002,0,0,.0105);
   marker=box(frame,accent,.012,.012,.004,0,0,.016);
   marker.rotation.z=Math.PI/4;
  });
  if(k.saddles&&id!=='africaTwin')show('saddles',body,[0,passengerY-.16,passengerZ],g=>{
   for(const s of [-1,1]){
    const bag=new T.Group();g.add(bag);bag.position.x=s*(xt?.36:.256);bag.rotation.x=-.09;
    for(const z of [-.11,.11]){
     if(xt){
      // Bridge both high silencers before dropping to the inner case walls.
      rod(g,strap,[s*.11,.155,z],[s*.27,.155,z],.012);
      rod(g,strap,[s*.27,.155,z],[s*.285,.05,z],.012);
     }else rod(bag,strap,[-s*.16,.09,z],[-s*.06,.026,z],.014);
    }
    shellShape(bag,cloth,[[-.123,.123,.275,.04],[-.101,.164,.343,.054],[-.065,.182,.378,.055],[.069,.177,.39,.05],[.115,.144,.357,.05]]);
    shellShape(bag,dark,[[.058,.184,.396,.05],[.081,.19,.402,.057],[.122,.159,.378,.052],[.135,.112,.311,.04]]);
    box(bag,strap,.026,.124,.255,s*.091,-.022,0,.013);
    box(bag,cloth,.028,.106,.239,s*.095,-.023,0,.014);
    box(bag,reflect,.012,.015,.104,s*.11,.008,0);
    for(const z of [-.135,.135]){
     rod(bag,dark,[s*.095,.07,z],[s*.082,-.104,z],.012);
     box(bag,steel,.016,.033,.038,s*.101,.038,z,.004);
     box(bag,dark,.018,.016,.026,s*.104,.038,z,.003);
    }
    box(bag,ruby,.077,.026,.012,0,.086,-.201);
   }
  });
  if(k.tankBag)show('tankBag',body,[0,tankY,ml?.026:id==='caloi'?0:.085],g=>{
   // Leave clearance below the GPS clamp at full steering lock.
   if(ml)g.scale.set(.94,.78,.92);
   if(id==='tiger660')g.scale.set(.85,.76,.91);
   if(id==='caloi')g.scale.set(.58,.95,.8);
   shellShape(g,dark,[[-.042,.161,.19,.05],[.005,.225,.258,.059],[.024,.226,.26,.06]]);
   shellShape(g,cloth,[[.018,.224,.26,.061],[.055,.211,.245,.058],[.087,.186,.198,.056,.013]]);
   shellShape(g,strap,[[.073,.204,.225,.06,.009],[.082,.204,.225,.06,.009],[.095,.181,.201,.055,.013]]);
   box(g,dark,.134,.01,.156,0,.095,.013);
   box(g,strap,.119,.006,.141,0,.101,.013);
   for(const s of [-1,1]){
    rod(g,reflect,[s*.105,.055,-.061],[s*.106,.055,.059],.003);
    rod(g,steel,[s*.095,.082,-.066],[s*.108,.054,-.082],.005);
    box(g,dark,.028,.051,.04,s*.071,-.032,-.019).rotation.z=-s*.33;
   }
  });
  loaded=k.baggage;
  // Follow the pillion pad on short tails, including the raised Africa Twin saddle.
  const bagZ=passengerZ+(id==='africaTwin'?-.122:id==='caloi'?-.10:(id==='ktm450'||id==='yz450f'||id==='crf450r')?-.078:id==='harley'?-.032:.012);
  const bagY=passengerY-(ml?.002:id==='africaTwin'?.036:(id==='ktm450'||id==='yz450f'||id==='crf450r')?.01:.018);
  if(k.baggage)show('rear-'+k.baggage,body,[0,bagY,bagZ],g=>{
   if(k.baggage==='pack'){
    shellShape(g,cloth,[[-.014,.197,.176,.05],[.027,.29,.232,.069],[.137,.278,.215,.075],[.227,.242,.179,.068],[.26,.163,.125,.05]]);
    box(g,dark,.205,.132,.058,0,.094,-.101,.029);
    box(g,strap,.187,.109,.056,0,.095,-.113,.028);
    for(const s of [-1,1]){
     box(g,strap,.054,.118,.112,s*.134,.082,0,.026);
     webbing(g,dark,[[s*.073,-.042,-.08],[s*.077,.022,-.129],[s*.077,.146,-.138],[s*.077,.229,-.087],[s*.063,.264,-.044],[s*.063,.264,.044],[s*.076,.223,.09],[s*.077,.042,.118],[s*.072,-.04,.08]],.024);
     box(g,steel,.033,.034,.012,s*.077,.099,-.143);
    }
    rod(g,dark,[-.05,.263,0],[.05,.263,0],.011);
   }else{
    const profile=[[-.226,0],[-.224,.074],[-.201,.101],[-.168,.109],[-.117,.102],[-.101,.099],[-.08,.104],[0,.11],[.08,.104],[.101,.099],[.117,.102],[.168,.109],[.201,.101],[.224,.074],[.226,0]];
    const lathe=(pairs:number[][],m:T.Material)=>part(g,new T.LatheGeometry(pairs.map(([x,r])=>new T.Vector2(r,x)),24),m,0,.099,0).rotateZ(Math.PI/2);
    lathe(profile,cloth);
    for(const s of [-1,1]){
     lathe([[s*.102-.016,.107],[s*.102,.103],[s*.102+.016,.107]],dark);
     part(g,new T.TorusGeometry(.096,.004,6,24),strap,s*.209,.099,0).rotation.y=Math.PI/2;
     part(g,new T.CylinderGeometry(.069,.069,.008,24),strap,s*.224,.099,0).rotation.z=Math.PI/2;
     box(g,dark,.011,.028,.086,s*.23,.099,0);
     box(g,reflect,.012,.008,.056,s*.231,.099,0);
     box(g,steel,.041,.032,.013,s*.102,.122,-.101);
     box(g,dark,.028,.018,.015,s*.102,.122,-.103);
     rod(g,dark,[s*.098,.06,-.092],[s*.14,-.055,-.063],.009);
    }
   }
  }).rotation.x=id==='africaTwin'?.22:0;
  if(seatUsed&&k.baggage)groups.get('rear-'+k.baggage)!.visible=false;
  if(k.can){
   const can=show('can',body,[0,passengerY-.181,passengerZ-.078],g=>{
    const red=material(0xbc3023),rib=material(0x92251b);
    box(g,red,.083,.164,.145,0,0,0,.016);
    for(const s of [-1,1]){
     rod(g,red,[0,.076,s*.036],[0,.104,s*.027],.012);
     for(const a of [-.68,.68])box(g,rib,.009,.129,.012,s*.041,0,0).rotation.x=a;
     box(g,dark,.095,.013,.164,0,s*.064,0);
    }
    rod(g,red,[0,.104,-.03],[0,.104,.03],.012);
    rod(g,dark,[0,.079,.052],[0,.099,.056],.018);
    rod(g,dark,[-.137,.05,0],[-.042,.05,0],.014);
    box(g,dark,.017,.15,.025,-.047,0,0);
    part(g,new T.CylinderGeometry(.022,.022,.018,10),dark,.046,0,0).rotation.z=Math.PI/2;
   });
   can.position.x=id==='africaTwin'?.458:k.saddles?.405:.215;
  }
  for(const mesh of factoryCase)mesh.visible=!k.topCase;
  casePaint.color.copy(shell.color);
  casePaint.metalness=k.topCase==='aluminium'?.42:.08;
  casePaint.roughness=k.topCase==='aluminium'?.36:.53;
  if(k.topCase==='aluminium'){
   show('case',cargo,[0,0,0],g=>{
    shellShape(g,casePaint,[[.023,.327,.27,.034],[.047,.391,.311,.036],[.213,.391,.311,.036],[.232,.376,.303,.036]]);
    shellShape(g,dark,[[.022,.342,.278,.032],[.047,.402,.322,.038],[.059,.402,.322,.038]]);
    shellShape(g,dark,[[.205,.398,.319,.036],[.225,.406,.325,.04],[.237,.406,.325,.04]]);
    shellShape(g,casePaint,[[.237,.398,.319,.038],[.258,.395,.315,.038],[.269,.346,.277,.032]]);
    for(const s of [-1,1]){
     for(const t of [-1,1]){
      box(g,dark,.064,.049,.059,s*.169,.236,t*.132,.014);
      box(g,strap,.052,.041,.055,s*.174,.054,t*.133,.012);
      box(g,steel,.017,.014,.042,s*.145,.272,t*.103);
      box(g,steel,.012,.012,.009,s*.154,.188,t*.156);
     }
     rod(g,dark,[s*.145,.281,-.104],[s*.145,.281,.104],.007);
     for(const y of [.092,.159])box(g,steel,.008,.014,.188,s*.196,y,0);
     box(g,ruby,.087,.031,.009,s*.107,.165,-.158,.004);
    }
    box(g,dark,.069,.105,.022,0,.196,-.162);
    box(g,steel,.044,.064,.01,0,.203,-.177);
    rod(g,dark,[0,.19,-.18],[0,.19,-.188],.009);
    box(g,strap,.125,.026,.009,0,.093,-.157);
    for(const x of [-.027,0,.027])box(g,reflect,.016,.015,.006,x,.093,-.163).rotation.z=-.37;
   });
  }else if(k.topCase==='plastic')show('plastic',cargo,[0,0,0],g=>{
   shellShape(g,dark,[[.021,.295,.233,.082],[.061,.369,.292,.096],[.148,.426,.336,.109],[.161,.421,.334,.109]]);
   shellShape(g,casePaint,[[.163,.425,.335,.108],[.199,.411,.324,.109],[.236,.365,.284,.104],[.255,.267,.213,.085],[.259,.179,.147,.065]]);
   shellShape(g,ruby,[[.136,.432,.342,.11],[.167,.433,.342,.11],[.181,.423,.339,.108]]);
   box(g,dark,.102,.077,.029,0,.137,-.168,.014);
   box(g,steel,.064,.021,.011,0,.14,-.185);
   box(g,strap,.199,.087,.027,0,.158,.162,.013);
  });
 }
 let warning:T.Mesh|undefined;
 return {apply,oilLight(lit:boolean){
  if(lit&&!warning){
   const icon=document.createElement('canvas');icon.width=icon.height=64;
   const c=icon.getContext('2d')!;
   c.fillStyle='#210c06';c.beginPath();c.arc(32,32,31,0,Math.PI*2);c.fill();
   c.strokeStyle='#ff3924';c.lineWidth=5;
   c.stroke(new Path2D('M12 25H35L49 21L34 39H15Z M24 24V17 M16 17H32'));
   c.fillStyle='#ff4934';c.fill(new Path2D('M49 27Q38 45 49 45Q60 45 49 27'));
   const map=new T.CanvasTexture(icon);map.colorSpace=T.SRGBColorSpace;
   warning=new T.Mesh(new T.PlaneGeometry(.039,.039),new T.MeshBasicMaterial({map,transparent:true,toneMapped:false}));
   warning.rotation.set(.68,Math.PI,0);
   warning.position.set(-.076,Math.max(gripY,tankY)+.05,gripZ+.025).sub(steeringOrigin);
   steering.add(warning);
  }
  if(warning)warning.visible=lit;
 },occupy(busy:boolean){
  if(seatUsed===busy)return;
  seatUsed=busy;
  if(loaded)groups.get('rear-'+loaded)!.visible=!busy;
 },gps(canvas:HTMLCanvasElement,speed:number){
  if(!phone||!groups.get('gps')?.visible)return;
  if(!gpsDisplay){
   const screen=canvas.ownerDocument.createElement('canvas');
   screen.width=384;screen.height=240;
   gpsDisplay=screen.getContext('2d')!;
   if(marker)marker.visible=false;
   phone.map=new T.CanvasTexture(screen);phone.map.colorSpace=T.SRGBColorSpace;
   phone.map.generateMipmaps=false;phone.map.minFilter=T.LinearFilter;
   phone.color.setHex(0xffffff);phone.needsUpdate=true;
   phone.transparent=true;
  }
  // Keep the HUD map untouched and draw the speed inside the phone's cropped view.
  const c=gpsDisplay,w=canvas.width,h=canvas.height;
  c.clearRect(0,0,384,240);
  c.drawImage(canvas,w*.14,h*.19,w*.72,h*.62,0,0,384,240);
  c.fillStyle='#071c22';c.beginPath();c.roundRect(8,166,112,66,12);c.fill();
  c.textAlign='center';
  c.fillStyle='#ffffff';c.font='bold 44px Arial';
  c.fillText(String(Math.round(Math.abs(speed)*3.6)),64,205);
  c.fillStyle='#69eadb';c.font='bold 20px Arial';
  c.fillText('km/h',64,226);
  phone.map!.needsUpdate=true;
 },dispose(){phone?.map?.dispose();if(warning)(warning.material as T.MeshBasicMaterial).map?.dispose()}};
}
