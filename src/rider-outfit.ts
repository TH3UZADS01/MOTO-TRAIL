import {bootFoot,bootShaft} from './riding-boots';
import {handGeometry} from './rider-hand';
import {baggyLeg,baggyWaist,oversized,shortsLeg} from './loose-clothing';
import {cloudSlide} from './cloud-slide';
import {sneaker} from './air-force';
import {quilted} from './bobojaco';
import {hoodie} from './hoodie';
import {defaultJacketTexture} from './jacket-print';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { isSneaker,backpackFor,backpacks,skinTones,skinToneIndex,partKeys,type Parts,clothingKeys, helmetKeys, type RiderColors, outfits, type PieceId } from './outfits';

type Piece='torso'|'hips'|'upperArm'|'forearm'|'glove'|'thigh'|'shin'|'boot';
const black=0x1c2229;

// Each rider owns their geometry. Keep the authored colours and silhouettes
// so switching back restores the original, including the fitted outfit.
function garment(mesh:T.Mesh, piece:Piece,side:number){
 if(piece==='glove'){
  let covered=true,color=0x684430;
  return (choice:PieceId,paint:RiderColors,_scale:number,skin:number)=>{
   const gloved=choice==='original',hex=gloved?paint.gloves??0x684430:skin;
   if(covered===gloved&&color===hex)return;
   covered=gloved;color=hex;
   mesh.geometry.dispose();
   mesh.geometry=handGeometry(gloved,hex);
  };
 }
 const g=mesh.geometry, pos=g.getAttribute('position'), color=g.getAttribute('color');
 const original=color.array.slice(), coords=pos.array.slice();
 const tint=new T.Color();
 return (choice:PieceId,paint:RiderColors,scale:number,skin:number,boots:boolean)=>{
  const id=choice==='curto'?'cria':isSneaker(choice)?'original':choice;
  if(mesh.geometry!==g){mesh.geometry.dispose();mesh.geometry=g}
  if(piece==='boot'&&isSneaker(choice)){
   const shoe=sneaker(choice,paint.shoes,paint.shoeTrim,side);
   mesh.geometry=shoe.foot;
   return shoe.cuff;
  }
  if(id==='baggy'&&piece==='hips'){
   mesh.geometry=baggyWaist(paint.pants??outfits.baggy.pants);
   mesh.geometry.scale(scale/mesh.scale.x,scale/mesh.scale.y,scale/mesh.scale.z);
   return;
  }
  if(id==='baggy'&&(piece==='thigh'||piece==='shin')){
   mesh.geometry=baggyLeg(piece,paint.pants??outfits.baggy.pants,boots);
   return;
  }
  if(id==='cria'&&piece==='thigh'){
   const female=mesh.name==='Jeans leg';
   mesh.geometry=shortsLeg(female&&choice==='curto',female,paint.pants??outfits.cria.pants,skin);
   return;
  }
  if(id==='cria'&&(piece==='torso'||piece==='upperArm')){
   mesh.geometry=oversized(piece,paint.top??outfits.cria.top,paint.trim??outfits.cria.trim,skin);
   if(piece==='torso')mesh.geometry.scale(scale/mesh.scale.x,scale/mesh.scale.y,scale/mesh.scale.z);
   return;
  }
  if(piece==='boot'&&id!=='casual'&&id!=='cria'){
   mesh.geometry=bootFoot(paint.shoes??outfits.original.shoes);
   return;
  }
  if(piece==='boot'&&id==='cria'){
   mesh.geometry=cloudSlide(paint.shoes??outfits.cria.shoes,side,skin);
   return;
  }
  if((id==='bobojaco'||id==='moletom'||id==='redbull')&&(piece==='torso'||piece==='upperArm'||piece==='forearm')){
   const p={...outfits[id],...paint};
   mesh.geometry=id==='bobojaco'?quilted(piece,p.top,p.trim):hoodie(piece,p.top,p.trim,id==='redbull',mesh.name==='Riding jacket');
   if(piece==='torso')mesh.geometry.scale(scale/mesh.scale.x,scale/mesh.scale.y,scale/mesh.scale.z);
   return;
  }
  color.array.set(original);
  pos.array.set(coords);
  if(id==='original'){
   for(let i=0;i<pos.count;i++){
    const source=tint.fromBufferAttribute(color,i).getHex();
    let hex:number|undefined,shade=1;
    switch(piece){
     case 'torso': case 'upperArm': case 'forearm':
      if([0xe0cba1,0xb5a580,0xe99044,0xf7e7c7,0xd4c29b].includes(source))hex=paint.trim;
      else {
       hex=paint.top;
       if(source!==0x506e5f&&source!==0x507767)shade=.48;
      }
      break;
     default:
      if([0x684430,0x694430,0xc4b8a3].includes(source))continue;
      hex=paint.pants;
      if([0x435c73,0x49617a,0x405873].includes(source))shade=1.24;
      if([0x2a3b50,0x304459].includes(source))shade=.72;
    }
    if(hex===undefined)continue;
    tint.setHex(hex).multiplyScalar(shade);
    color.setXYZ(i,tint.r,tint.g,tint.b);
   }
  }else{
   const p={...outfits[id],...paint}, short=id==='cria'||id==='casual',sport=id==='esportivo';
   for(let i=0;i<pos.count;i+=3){
    // Both triangles of a band share the same endpoints.
    const a=pos.getY(i),b=pos.getY(i+1),c=pos.getY(i+2);
    const y=(Math.min(a,b,c)+Math.max(a,b,c))/2;
    const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3;
    const source=tint.fromBufferAttribute(color,i).getHex();
    let hex:number=p.top;
    switch(piece){
     case 'torso': {
      const panel=[0x374f43,0x334746,0x25373a,0x263d3c].includes(source);
      const stripe=[0xe0cba1,0xb5a580,0xe99044,0xf7e7c7,0xd4c29b].includes(source);
      if(!short && stripe)hex=p.trim;
      else if(!short && panel)hex=black;
      else if(sport && Math.abs(x*mesh.scale.x)>.099)hex=black;
      break;
     }
     case 'upperArm':
      if(short && y>0)hex=skin;
      else if(!short && y>0)hex=sport?p.trim:black;
      break;
     case 'forearm': hex=short?skin:y>.3?p.trim:sport||id==='couro'?p.top:black;break;
     case 'hips': case 'thigh': hex=p.pants;break;
     case 'shin': hex=id==='cria'?skin:p.pants;break;
     case 'boot': hex=y<-.68?black:p.shoes;break;
    }
    tint.setHex(hex);
    if((piece==="thigh"||piece==="shin") && hex===p.pants && [0x435c73,0x49617a,0x405873].includes(source))tint.multiplyScalar(1.24);
    for(let j=i;j<i+3;j++){
     color.setXYZ(j,tint.r,tint.g,tint.b);
     if(short&&piece==='forearm')pos.setX(j,pos.getX(j)*.86);
    }
   }
  }
  color.needsUpdate=pos.needsUpdate=true;
  // Only the exposed forearm changes shape here. Preserve authored cloth normals.
  if(piece==='forearm')g.computeVertexNormals();
  g.computeBoundingSphere();
 };
}

// Batch the details on each bone into one vertex-coloured mesh.
function accessory(parent:T.Object3D,material:T.Material,scale:number,mask:number){
 const xyz:number[]=[],rgb:number[]=[];
 function add(g:T.BufferGeometry,hex:number,x:number,y:number,z:number,rz=0,rx=0){
  g.rotateZ(rz).rotateX(rx).translate(x,y,z);
  const p=g.attributes.position,c=new T.Color(hex);
  for(let i=0;i<(g.index?.count??p.count);i++){
   const j=g.index?g.index.getX(i):i;
   xyz.push(p.getX(j),p.getY(j),p.getZ(j));rgb.push(c.r,c.g,c.b);
  }
  g.dispose();
 }
 function box(hex:number,x:number,y:number,z:number,w:number,h:number,d:number,r=.005,rz=0,rx=0){
  add(new RoundedBoxGeometry(w,h,d,1,r),hex,x,y,z,rz,rx);
 }
 function finish(name:string){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  const m=new T.Mesh(g,material);
  m.scale.setScalar(scale);m.layers.mask=mask;m.castShadow=m.receiveShadow=true;
  m.name=name;m.userData.cosmetic=true;parent.add(m);
  return m;
 }
 return {add,box,finish};
}

export function wardrobe(chest:T.Group,material:T.Material,scale:number,reference:T.Mesh){
 const clothes:(()=>void)[]=[];
 const jacketTorsos:{mesh:T.Mesh;patch?:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>}[]=[];
 let parts:Parts={},hood:T.Mesh|undefined,lift=0,phase=0,tiedHair=false;
 function updateHood(speed:number,dt:number,lean:number,tuck=0){
  if(!hood)return;
  const soft=parts.top==='moletom'||parts.top==='redbull';
  const target=soft?T.MathUtils.smoothstep(speed,6,26):T.MathUtils.smoothstep(speed,9,30);
  lift+=(target-lift)*(1-Math.exp(-dt*(target>lift?5:3.6)));
  phase=(phase+dt*(10+lift*13))%(Math.PI*20);
  const flutter=(soft?1.35:1)*(.059*Math.sin(phase)+.029*Math.sin(phase*1.7));
  // Let the fold open below the nape as the wind catches the hood.
  const loaded=backpackFor(parts)!=='none';
  hood.position.y=(loaded?.224:tiedHair?.187-.048*lift:soft?.217-.033*lift:.217)*scale;
  hood.scale.y=scale*(loaded?.36:1);
  hood.scale.z=scale*(tiedHair?1-.3*lift:soft?1-.22*lift:1);
  // The wind stays horizontal even as the rider folds over the tank.
  hood.rotation.set(.07+lift*((tiedHair?1.06:1.23)+flutter-.84*tuck),lift*(.07*Math.sin(phase*.6)-.22*lean),lift*.045*Math.cos(phase),'YXZ');
 }
 const extras:T.Mesh[]=[];
 let paint:RiderColors={},tone=1;
 const helmets:((colors:RiderColors)=>void)[]=[];
 function bindHelmet(mesh:T.Mesh,shell:number,decal:number,highlight?:number){
  const attr=mesh.geometry.getAttribute('color'),original=attr.array.slice();
  const tint=new T.Color();
  function apply(colors:RiderColors){
   attr.array.set(original);
   for(let i=0;i<attr.count;i++){
    const source=tint.fromBufferAttribute(attr,i).getHex();
    const hex=source===skinTones[1].color?skinTones[tone].color:source===skinTones[1].lip?skinTones[tone].lip:source===shell||source===highlight?colors.shell:source===decal?colors.decal:undefined;
    if(hex===undefined)continue;
    tint.setHex(hex);
    if(source===highlight)tint.lerp(white,.12);
    attr.setXYZ(i,tint.r,tint.g,tint.b);
   }
   attr.needsUpdate=true;
  }
  const white=new T.Color(0xffffff);
  helmets.push(apply);
  if(tone!==1||paint.shell!==undefined||paint.decal!==undefined)apply(paint);
 }
 function bind(mesh:T.Mesh,piece:Piece,side=1,cuffPivot?:T.Group){
  const apply=garment(mesh,piece,side);
  const slot=piece==='boot'?'shoes':piece==='glove'?'gloves':
   piece==='hips'||piece==='thigh'||piece==='shin'?'pants':'top';
  let shaft:T.Mesh|undefined;
  const dress=()=>{
   const boots=parts.shoes!=='casual'&&parts.shoes!=='cria'&&!isSneaker(parts.shoes);
   const cuff=apply(parts[slot]??'original',paint,scale,skinTones[tone].color,boots);
   if(cuffPivot)cuffPivot.visible=!!cuff;
   if(piece!=='shin'&&!cuff)return;
   if(shaft)shaft.visible=boots||!!cuff;
   if(!boots&&!cuff)return;
   const color=paint.shoes??outfits.original.shoes;
   if(!cuff&&shaft?.userData.color===color)return;
   const geometry=cuff??bootShaft(color,side);
   if(shaft){
    shaft.geometry.dispose();
    shaft.geometry=geometry;
   }else{
    shaft=new T.Mesh(geometry,material);
    shaft.name=cuff?.name??'Cano da bota';
    if(cuffPivot){shaft.scale.copy(mesh.scale);shaft.position.copy(mesh.position)}
    shaft.castShadow=shaft.receiveShadow=shaft.userData.cosmetic=true;
    shaft.layers.mask=mesh.layers.mask;
    (cuffPivot??mesh).add(shaft);
   }
   shaft.userData.color=color;
  };
  if(piece==='torso'){
   jacketTorsos.push({mesh});
   if(parts.top==='couro')updateJacketPatches(parts);
  }
  clothes.push(dress);
  if(piece==='boot'||piece==='shin'||(parts[slot]??'original')!=='original'||clothingKeys.some(k=>paint[k]!==undefined))dress();
  return mesh;
 }
 function jacketPatch(mesh:T.Mesh){
   const geometry=new T.PlaneGeometry(.18*scale,.18*scale,12,12).rotateY(Math.PI);
   const patch=new T.Mesh(geometry,new T.MeshStandardMaterial({roughness:.85,side:T.DoubleSide,alphaTest:.5}));
   patch.name='Estampa da jaqueta de couro';
   patch.layers.mask=mesh.layers.mask;
   patch.userData.cosmetic=true;
   patch.visible=false;
   mesh.add(patch);
   // Project the patch onto each torso silhouette in its local coordinates.
   const surface=new T.MeshBasicMaterial({side:T.DoubleSide});
   const ray=new T.Raycaster(),probe=new T.Mesh(mesh.geometry,surface);
   const position=geometry.getAttribute('position');
   for(let i=0;i<position.count;i++){
    const x=position.getX(i)/mesh.scale.x,y=(position.getY(i)+.055*scale)/mesh.scale.y;
    ray.ray.origin.set(x,y,-4);
    ray.ray.direction.set(0,0,1);
    position.setXYZ(i,x,y,(ray.intersectObject(probe,false)[0]?.point.z??-.10*scale/mesh.scale.z)-.0025*scale/mesh.scale.z);
   }
   surface.dispose();
   geometry.computeVertexNormals();
   return patch;
 }
 let print:T.Texture|undefined;
 function updateJacketPatches(mix:Parts){
  for(const torso of jacketTorsos){
   if(mix.top==='couro')torso.patch??=jacketPatch(torso.mesh);
   const patch=torso.patch;
   if(!patch)continue;
   patch.visible=mix.top==='couro';
   if(!patch.visible)continue;
   const texture=print??defaultJacketTexture()??null;
   if(patch.material.map!==texture){
    patch.material.map=texture;
    patch.material.needsUpdate=true;
   }
  }
 }
 function setOutfit(mix:Parts={},colors:RiderColors={},skinTone=1,jacketPrint?:T.Texture){
  const printChanged=print!==jacketPrint;
  print=jacketPrint;
  const next=skinToneIndex(skinTone),skinChanged=tone!==next;
  tone=next;
  const clothingChanged=skinChanged||parts.backpack!==mix.backpack||partKeys.some(k=>parts[k]!==mix[k])||clothingKeys.some(k=>colors[k]!==paint[k]);
  const helmetChanged=skinChanged||helmetKeys.some(k=>colors[k]!==paint[k]);
  if(!clothingChanged&&!helmetChanged){
   if(printChanged)updateJacketPatches(mix);
   return;
  }
  paint={...colors};
  if(helmetChanged)for(const apply of helmets)apply(paint);
  if(!clothingChanged)return;
  parts={...mix};
  const id=parts.top==='curto'||isSneaker(parts.top)?'original':parts.top??'original';
  for(const dress of clothes)dress();
  updateJacketPatches(mix);
  for(const mesh of extras){mesh.removeFromParent();mesh.geometry.dispose()}
  extras.length=0;
  hood=undefined;
  const p={...outfits[id],...paint},mask=reference.layers.mask;
  const pack=backpackFor(parts);
  if(id==='bobojaco'||id==='moletom'||id==='redbull'){
   const model=id==='bobojaco'?quilted('hood',p.top,p.trim):hoodie('hood',p.top,p.trim,id==='redbull');
   hood=new T.Mesh(model,material);
   hood.name=id==='redbull'?'Capuz Red Bull':id==='moletom'?'Capuz Moletom':'Capuz Bobojaco';
   hood.scale.setScalar(scale);
   hood.position.z=-.095*scale;
   hood.layers.mask=mask;
   hood.castShadow=hood.receiveShadow=hood.userData.cosmetic=true;
   chest.add(hood);
   extras.push(hood);
   updateHood(0,0,0);
  }else lift=phase=0;
  if(pack==='none'&&id!=='esportivo')return;
  const body=accessory(chest,material,scale,mask);
  const anchor=hood?-.132:id==='cria'?-.121:-.103;
  if(pack!=='none'){
   for(const side of [-1,1]){
    body.box(black,side*.117,.063,-anchor-.011,.035,.252,.031,.009,-side*.125);
    body.box(black,side*.101,.171,0,.036,.028,-2*anchor,.01);
    body.box(black,side*.091,.137,anchor,.031,.079,.034,.009,side*.27);
   }
  }
  if(pack==='motoboy'||pack==='viajeiro'){
   const delivery=pack==='motoboy',w=delivery?.39:.29,h=delivery?.395:.35,d=delivery?.28:.17;
   const back=anchor-d;
   const base=id===pack?paint.top:undefined,detail=id===pack?paint.trim:undefined;
   const trim=detail??(delivery?outfits.motoboy.trim:0xb58455);
   body.box(base??(delivery?outfits.motoboy.top:0x454e3f),0,-.025,back+d/2,w,h,d,.032);
   body.box(black,0,.113,back+d/2,w+.009,.025,d+.008);
   body.box(black,0,-.071,back,w-.048,.181,.036,.014);
   body.box(trim,0,-.122,back-.02,w-.054,.026,.006);
   for(const side of [-1,1]){
    body.box(black,side*(w/2-.04),-.032,back-.018,.022,.304,.012);
    if(delivery)body.box(trim,side*w/2,-.122,back+d/2,.005,.029,d-.032);
   }
   if(delivery)for(const x of [-.05,0,.05])body.box(base??outfits.motoboy.top,x,-.048,back-.023,.026,.073,.007,.003,-.48);
  }else if(pack!=='none'){
   // Compact daypack, two-pocket street pack and tall hiking pack.
   const [w,h,d,fabric,accent]={
    small:[.225,.262,.105,0x293c50,0x63cebf],
    medium:[.278,.338,.146,0x34333c,0xf6a94a],
    large:[.314,.416,.19,0x445645,0xdab078]
   }[pack];
   const back=anchor-d,top=.144,y=top-h/2;
   body.box(fabric,0,y,back+d/2,w,h,d,.05);
   body.box(black,0,top-.007,anchor-.031,.09,.031,.025,.012);
   body.box(black,0,y-h*.16,back,w*.85,h*.48,.053,.026);
   body.box(fabric,0,y-h*.18,back-.014,w*.83,h*.41,.05,.024);
   body.box(accent,0,y-h*.13,back-.04,w*.42,.013,.005);
   body.box(accent,w*.29,y+.03,back-.031,.012,.036,.009,.003,.23);
   if(pack!=='small'){
    body.box(black,0,top-.062,back,w*.69,.012,.009);
    for(const side of [-1,1])
     body.box(black,side*w*.48,y-h*.21,back+d*.53,.049,h*.37,d*.71,.021);
   }
   if(pack==='large'){
    body.box(fabric,0,top-.026,back+d*.38,w+.009,.084,d*.95,.03);
    for(const side of [-1,1]){
     body.box(black,side*.091,top-.076,back-.022,.023,.123,.012);
     body.box(accent,side*.091,top-.108,back-.031,.032,.021,.009);
    }
   }
  }else{
   for(const side of [-1,1]){
    body.box(p.trim,side*.063,.045,-.119,.119,.026,.009,.004,side*.34);
    body.box(black,side*.063,.005,-.121,.119,.018,.009,.004,side*.34);
   }
  }
  extras.push(body.finish(pack==='none'?id:'Mochila '+backpacks[pack]));
 }
 function setTiedHair(enabled:boolean){
  if(enabled===tiedHair)return;
  tiedHair=enabled;
  updateHood(0,0,0);
 }
 return {bind,bindHelmet,setOutfit,updateHood,setTiedHair,needsBun:()=>!!hood||backpackFor(parts)!=='none'};
}
