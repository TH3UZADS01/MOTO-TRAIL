import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Mesh,Object3D,Raycaster,Vector3} from 'three';
import {stormHelmet} from '../src/storm-helmet';
import {assignLocalBikeLayer,LOCAL_BIKE_LAYER} from '../src/rear-view-mirror';
import {createRider} from '../src/rider';
import {backpacks,backpackCapacity,equipBackpack,type Backpack,skinTones,outfits,type Outfit,clothingSettings,choices} from '../src/outfits';
import {validateProgress} from '../src/save-schema';
import {activeColors,helmetId,selectHelmet} from '../src/outfits';

function visible(root:Object3D){
 const pieces:Mesh[]=[];
 root.traverseVisible(o=>{if(o instanceof Mesh)pieces.push(o)});
 return pieces;
}

test('legacy saves migrate to individual pieces, preserve the skeleton and restore original clothing',()=>{
 for(const invalid of [undefined,'toString','unknown',false])assert.equal(validateProgress({settings:{outfit:invalid}}).settings?.parts?.top,'original');
 for(const female of [false,true]){
  const rig=createRider(new Group());
  assignLocalBikeLayer(rig.root);
  rig.setFemale(female);
  const initial=visible(rig.root);
  const snapshot=()=>initial.map(m=>Array.from(m.geometry.attributes.color?.array??[]));
  const original=snapshot();
  for(const outfit of Object.keys(outfits) as Outfit[]){
   const career=outfit==='couro'?{completedTrips:['vila']}:undefined;
   const parts=validateProgress({career,settings:{outfit}}).settings!.parts!;
   assert.ok(Object.hasOwn(choices.top,parts.top!));
   rig.setOutfit(parts);
   if(outfit!=='original')assert.ok(snapshot().some((a,i)=>a.some((v,j)=>v!==original[i][j])));
   const meshes=visible(rig.root);
   rig.setOutfit(parts);
   assert.deepEqual(visible(rig.root).map(m=>m.uuid),meshes.map(m=>m.uuid));
   assert.ok(meshes.every(m=>m.layers.isEnabled(LOCAL_BIKE_LAYER)));
   rig.setFullFace(true);
   rig.update(12,.2,1/60,true);
   assert.equal(visible(rig.anatomy.head).length,0);
   rig.setFullFace(false);
   rig.update(0,0,1/60);
  }
  rig.setOutfit({});
  assert.deepEqual(snapshot(),original);
  assert.deepEqual(visible(rig.root).map(m=>m.uuid),initial.map(m=>m.uuid));
 }
});

test('Storm III has recessed sun glasses, a separate nose guard and a compact chin',()=>{
 const helmet=stormHelmet();
 const ray=new Raycaster();
 function depth(name:string,x:number,y:number){
  ray.set(new Vector3(x,y,3),new Vector3(0,0,-1));
  const hit=ray.intersectObject(helmet.getObjectByName(name)!,false)[0];
  assert.ok(hit,name);
  return hit.point.z;
 }
 for(const x of [-.45,0,.45]){
  const lens=depth('Óculos solares Storm III',x,.1);
  assert.ok(depth('Viseira Storm III',x,.1)-lens>.15);
  const guard=depth('Narigueira Storm III',x,-.255);
  assert.ok(guard>lens&&guard<depth('Viseira Storm III',x,-.255));
 }
 assert.ok(depth('LS2 Storm III',0,-.7)<1.28);
});

test('Storm III preserves its paint, glasses and shield across rider changes',()=>{
 const prefs=validateProgress({settings:{}}).settings!;
 selectHelmet(prefs,'storm');
 prefs.riderColors.storm={shell:0x778899,decal:0x1155ee};
 const settings=validateProgress({settings:prefs}).settings!;
 assert.equal(helmetId(settings),'storm');
 assert.equal(settings.fullFace,true);
 const rig=createRider(new Group());
 assignLocalBikeLayer(rig.root);
 const head=()=>visible(rig.anatomy.head);
 const apply=()=>rig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
 apply();
 rig.setOutfit(settings.parts,activeColors(settings));
 const shell=head().find(m=>m.name==='LS2 Storm III')!;
 const colors=shell.geometry.attributes.color;
 const palette=new Set(Array.from({length:colors.count},(_,i)=>new Color().fromBufferAttribute(colors,i).getHex()));
 assert.ok(palette.has(0x778899)&&palette.has(0x1155ee));
 for(const female of [true,false]){
  rig.setFemale(female);
  assert.ok(head().every(m=>m.layers.isEnabled(LOCAL_BIKE_LAYER)));
  assert.equal(head().filter(m=>m.name.endsWith('Storm III')).length,4);
  rig.update(0,0,1/60,true);
  assert.equal(head().length,0);
  rig.update(0,0,1/60);
 }
 for(const id of ['full','jet','trail','open']){
  selectHelmet(settings,id);
  apply();
  assert.equal(shell.visible,false);
  assert.equal(helmetId(settings),id);
 }
});

test('Jet Sport retains paint, swaps cleanly and hides its visor in first person',()=>{
 const settings=validateProgress({settings:{jetHelmet:true,riderColors:{jet:{shell:0x777777,decal:0x1188ee}}}}).settings!;
 assert.equal(helmetId(settings),'jet');
 const rig=createRider(new Group());
 assignLocalBikeLayer(rig.root);
 const head=()=>visible(rig.anatomy.head);
 const original=head().map(m=>m.uuid);
 rig.setFullFace(false,false,true);
 rig.setOutfit(settings.parts,activeColors(settings),3);
 const shell=head().find(m=>m.name==='Jet Sport')!;
 const colors=shell.geometry.attributes.color;
 const palette=new Set(Array.from({length:colors.count},(_,i)=>new Color().fromBufferAttribute(colors,i).getHex()));
 assert.ok(palette.has(0x777777)&&palette.has(0x1188ee));
 for(const female of [true,false]){
  rig.setFemale(female);
  assert.ok(head().every(m=>m.layers.isEnabled(LOCAL_BIKE_LAYER)&&!original.includes(m.uuid)));
  assert.equal(head().filter(m=>m.name==='Viseira Jet Sport').length,1);
  rig.update(0,0,1/60,true);
  assert.equal(head().length,0);
  rig.update(0,0,1/60);
 }
 selectHelmet(settings,'open');
 rig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet);
 assert.deepEqual(head().map(m=>m.uuid),original);
});

test('trail helmet is independent of clothing and follows the rider',()=>{
 const settings=validateProgress({settings:{fullFace:true,trailHelmet:true}}).settings;
 assert.equal(settings?.trailHelmet,true);
 assert.equal(settings?.fullFace,false);
 const rig=createRider(new Group());
 assignLocalBikeLayer(rig.root);
 const head=()=>visible(rig.anatomy.head);
 const original=head().map(m=>m.uuid);
 rig.setOutfit({top:'esportivo'});
 assert.deepEqual(head().map(m=>m.uuid),original);
 rig.setFullFace(false,true);
 const trail=head().find(m=>m.name==='Capacete de trilha');
 assert.ok(trail?.layers.isEnabled(LOCAL_BIKE_LAYER));
 rig.setFemale(true);
 rig.setOutfit({});
 assert.ok(head().includes(trail!));
 rig.update(12,.2,1/60,true);
 assert.equal(head().length,0);
 rig.update(0,0,1/60);
 rig.setFullFace(true);
 assert.ok(!head().includes(trail!));
 rig.setFemale(false);
 rig.setFullFace(false,true);
 assert.ok(head().includes(trail!));
 rig.setFullFace(false);
 assert.deepEqual(head().map(m=>m.uuid),original);
});

test('individual dyes restore authored meshes without tinting the face or bare limbs',()=>{
 const contains=(mesh:Mesh,hex:number)=>{
  const a=mesh.geometry.getAttribute('color'),c=new Color();
  for(let i=0;i<a.count;i++)if(c.fromBufferAttribute(a,i).getHex()===hex)return true;
  return false;
 };
 const paint={top:0xff0088,pants:0x124655,trim:0x00aa77,gloves:0xef2299,shoes:0xdabbad,shell:0x8800ff,decal:0x83ef01};
 for(const female of [false,true]){
  const rig=createRider(new Group());
  for(const mode of ['open','full','trail']){
   rig.setFullFace(mode==='full',mode==='trail');
   rig.setOutfit({},paint);
   rig.setFemale(female);
   const head=visible(rig.anatomy.head);
   for(const hex of [paint.shell,paint.decal])assert.ok(head.some(m=>contains(m,hex)),mode);
   if(mode==='open')assert.ok(head.some(m=>contains(m,0xb97d55)));
  }
  for(const id of Object.keys(outfits) as Outfit[]){
   rig.setOutfit(clothingSettings({},id,female,{}).parts);
   const snapshot=()=>visible(rig.root).map(m=>m.geometry.getAttribute('color')?.array.slice());
   const original=snapshot();
   rig.setOutfit(clothingSettings({},id,female,{}).parts,paint);
   const has=(hex:number)=>visible(rig.root).some(m=>m.geometry.hasAttribute('color')&&contains(m,hex));
   for(const hex of [paint.top,paint.pants,paint.shoes])assert.ok(has(hex),id);
   assert.equal(has(paint.gloves),id!=='cria'&&id!=='casual');
   if(id==='cria'||id==='casual')assert.ok(has(0xb97d55));
   rig.setOutfit(clothingSettings({},id,female,{}).parts);
   assert.deepEqual(snapshot(),original);
  }
 }
});
test('save keeps independent color choices and discards invalid slots',()=>{
 const riderColors={original:{top:0,pants:-1,shell:123},casual:{top:0xffffff},trail:{shell:0x123456,decal:1.2},unknown:{top:1}};
 assert.deepEqual(validateProgress({settings:{riderColors}}).settings?.riderColors,
  {original:{top:0},casual:{top:0xffffff},trail:{shell:0x123456}});
});

test('mixing garments preserves the selected cut, straps, dyes and helmet',()=>{
 const rig=createRider(new Group());
 const parts={top:'esportivo',pants:'original',shoes:'cria',gloves:'casual'} as const;
 const saved=validateProgress({settings:{outfit:'original',parts}}).settings!;
 assert.deepEqual(saved.parts,{...parts,backpack:'none'});
 rig.setOutfit(parts);
 const slides=visible(rig.root).filter(m=>m.geometry.name==='Chinelo nuvem');
 assert.equal(slides.length,2);
 for(const shoe of slides){
  shoe.geometry.computeBoundingBox();
  assert.equal(shoe.geometry.boundingBox!.min.y,-1);
  assert.ok(shoe.geometry.boundingBox!.max.z>1.9);
  assert.ok(shoe.layers.mask===rig.root.layers.mask);
 }
 const has=(hex:number)=>visible(rig.root).some(m=>{
  const attr=m.geometry.getAttribute('color');
  return attr&&new Color().fromBufferAttribute(attr,0).getHex()===hex;
 });
 assert.ok(has(outfits.esportivo.top));
 assert.ok(has(outfits.original.pants));
 rig.setOutfit({});
 assert.ok(slides.every(m=>m.geometry.name!=='Chinelo nuvem'));
});
test('Retirar ou trocar a mochila exige espaço para todos os itens pessoais',()=>{
 for(const id of Object.keys(backpacks) as Backpack[]){
  const parts={backpack:'motoboy' as Backpack};
  assert.equal(equipBackpack(parts,id,backpackCapacity[id]+1),false);
  assert.equal(parts.backpack,'motoboy');
  assert.equal(equipBackpack(parts,id,backpackCapacity[id]),true);
  assert.equal(parts.backpack,id);
 }
});

test('backpacks migrate independently of jackets and resize on both riders',()=>{
 for(const top of ['viajeiro','motoboy']){
  const legacy=validateProgress({settings:{parts:{top}}}).settings!;
  assert.equal(legacy.parts.backpack,top);
  assert.equal(validateProgress({settings:{parts:{top,backpack:'none'}}}).settings!.parts.backpack,'none');
 }
 for(const female of [false,true]){
  const rig=createRider(new Group());
  rig.setFemale(female);
  let height=0;
  for(const backpack of Object.keys(backpacks) as Backpack[]){
   const parts={top:'bobojaco',backpack} as const;
   const saved=validateProgress({settings:{parts}}).settings!;
   assert.equal(saved.parts.backpack,backpack);
   rig.setOutfit(saved.parts);
   const packs=visible(rig.root).filter(m=>m.name.startsWith('Mochila '));
   assert.equal(packs.length,backpack==='none'?0:1);
   assert.ok(rig.root.getObjectByName('Capuz Bobojaco'));
   if(['small','medium','large'].includes(backpack)){
    const g=packs[0].geometry;
    g.computeBoundingBox();
    const h=g.boundingBox!.max.y-g.boundingBox!.min.y;
    assert.ok(h>height);
    height=h;
   }
  }
  rig.setOutfit({top:'viajeiro',backpack:'none'});
  assert.ok(!visible(rig.root).some(m=>m.name.startsWith('Mochila ')));
 }
});

for(const top of ['bobojaco','moletom','redbull'] as const)
test(top+' hood rises in the wind and settles after slowing down',()=>{
 const rig=createRider(new Group());
 rig.setOutfit({top});
 const hood=rig.root.getObjectByName(top==='redbull'?'Capuz Red Bull':top==='moletom'?'Capuz Moletom':'Capuz Bobojaco')!;
 const rest=hood.rotation.x;
 for(let i=0;i<60;i++)rig.update(35,0,1/60);
 assert.ok(hood.rotation.x>rest+1);
 rig.setFemale(true);
 for(let i=0;i<120;i++)rig.update(0,0,1/60);
 assert.ok(Math.abs(hood.rotation.x-rest)<.01);
 rig.setOutfit({top:'casual'});
 assert.ok(!hood.parent);
});

test('raised hems, loose sleeves and independent gloves follow the chosen pieces',()=>{
 const rig=createRider(new Group());
 rig.setFemale(true);
 const lengths:number[]=[];
 for(const pants of ['curto','cria'] as const){
  rig.setOutfit({pants,top:'cria',gloves:'casual'});
  const pieces=visible(rig.root);
  const legs=pieces.filter(m=>m.geometry.name.startsWith('Shorts'));
  assert.equal(legs.length,2);
  assert.equal(pieces.filter(m=>m.geometry.name==='Manga oversized').length,2);
  const {position,color}=legs[0].geometry.attributes;
  let end=-1,width=0;
  for(let i=0;i<position.count;i++)if(new Color().fromBufferAttribute(color,i).getHex()!==0xb97d55){
   end=Math.max(end,position.getY(i));
   width=Math.max(width,Math.abs(position.getX(i)));
  }
  assert.ok(width>1.3);
  lengths.push(end);
 }
 assert.ok(lengths[0]<-.14&&lengths[1]>.45);
 const settings=clothingSettings({pants:'curto',top:'trilheiro',gloves:'esportivo'},undefined,false,{esportivo:{gloves:123}});
 assert.equal(settings.parts.pants,'cria');
 assert.equal(settings.parts.top,'casual');
 assert.equal(settings.parts.gloves,'original');
 assert.equal(settings.riderColors.original?.gloves,123);
});

for(const shoe of ['airforce','jordan'] as const)
test(shoe+' keeps its two colours independent of the other shoes',()=>{
 const settings=validateProgress({settings:{parts:{shoes:shoe},riderColors:{
  [shoe]:{shoes:0xede900,shoeTrim:0x881133},casual:{shoes:0x552200}
 }}}).settings!;
 assert.equal(settings.parts.shoes,shoe);
 const rig=createRider(new Group());
 for(const trim of [0x881133,0x102233]){
  const paint=activeColors(settings);
  assert.equal(paint.shoeTrim,trim);
  rig.setOutfit(settings.parts,paint);
  const shoes=visible(rig.root).filter(m=>m.geometry.name===choices.shoes[shoe]);
  assert.equal(shoes.length,2);
  for(const {geometry} of shoes){
   geometry.computeBoundingBox();
   assert.equal(geometry.boundingBox!.min.y,-1);
   assert.ok(geometry.attributes.position.array.every(Number.isFinite));
   const attr=geometry.attributes.color;
   const colors=new Set(Array.from({length:attr.count},(_,i)=>new Color().fromBufferAttribute(attr,i).getHex()));
   assert.ok(colors.has(0xede900)&&colors.has(trim));
  }
  settings.riderColors[shoe]!.shoeTrim=0x102233;
 }
 settings.parts.shoes='casual';
 assert.equal(activeColors(settings).shoes,0x552200);
 assert.equal(activeColors(settings).shoeTrim,undefined);
});

test('baggy jeans persist, tuck into boots and restore the fitted legs',()=>{
 const rig=createRider(new Group());
 for(const female of [false,true]){
  rig.setFemale(female);
  const settings=validateProgress({settings:{femaleRider:female,parts:{pants:'baggy',shoes:'jordan'},
   riderColors:{baggy:{pants:0x535359}}}}).settings!;
  assert.equal(settings.parts.pants,'baggy');
  assert.equal(activeColors(settings).pants,0x535359);
  for(const shoes of ['jordan','original'] as const){
   rig.setOutfit({...settings.parts,shoes},activeColors(settings));
   rig.update(16,.1,1/60);
   const jeans=visible(rig.root).filter(m=>m.geometry.name.startsWith('Baggy '));
   assert.equal(jeans.length,4);
   for(const {geometry} of jeans){
    geometry.computeBoundingBox();
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    if(geometry.name==='Baggy shin')assert.equal(geometry.boundingBox!.max.y>0,shoes==='jordan');
   }
  }
  rig.setOutfit({pants:'original'});
  assert.ok(!visible(rig.root).some(m=>m.geometry.name.startsWith('Baggy ')));
 }
});

test('shoe choices and raised boot shafts track both shins',()=>{
 assert.deepEqual(Object.values(choices.shoes),['Chinelo','Tênis','Air Force','Air Jordan','Botas']);
 const saved=clothingSettings({shoes:'trilheiro'},undefined,false,{trilheiro:{shoes:0x473725}});
 assert.equal(saved.parts.shoes,'original');
 assert.equal(saved.riderColors.original?.shoes,0x473725);
 const rig=createRider(new Group());
 const shafts=()=>visible(rig.root).filter(m=>m.geometry.name==='Cano da bota');
 for(const female of [true,false]){
  rig.setFemale(female);
  for(const shoes of ['cria','casual','airforce','jordan','original'] as const){
   rig.setOutfit({shoes,pants:'original'},{shoes:0xa53816});
   rig.update(18,.15,1/60);
   assert.equal(shafts().length,shoes==='original'?2:0);
   for(const shaft of shafts()){
    shaft.geometry.computeBoundingBox();
    assert.ok(shaft.geometry.boundingBox!.max.x>1.4);
    assert.ok(rig.limbs.some(l=>l.leg.lower===shaft.parent?.parent));
   }
  }
 }
});

test('all four tones follow both riders, open faces and exposed skin without changing the dyes',()=>{
 const rig=createRider(new Group());
 const dye={shell:0x209ade,top:0x07e190,shoes:0x312e2f};
 const has=(mesh:Mesh,hex:number)=>{
  const attr=mesh.geometry.getAttribute('color'),tint=new Color();
  if(!attr)return false;
  for(let i=0;i<attr.count;i++)if(tint.fromBufferAttribute(attr,i).getHex()===hex)return true;
  return false;
 };
 for(const invalid of [undefined,4,-1,1.2,'0'])assert.equal(validateProgress({settings:{skinTone:invalid}}).settings?.skinTone,1);
 assert.equal(new Set(skinTones.map(t=>t.color)).size,4);
 for(const tone of [0,3,2,1]){
  assert.equal(validateProgress({settings:{skinTone:tone}}).settings?.skinTone,tone);
  for(const female of [false,true]){
   const parts={top:'cria',pants:female?'curto':'cria',gloves:'casual',shoes:'cria'} as const;
   rig.setOutfit(parts,dye,tone);
   rig.setFemale(female);
   rig.setFullFace(false);
   const {color,lip}=skinTones[tone];
   const head=visible(rig.anatomy.head);
   for(const hex of [color,lip,dye.shell])assert.ok(head.some(m=>has(m,hex)));
   const all=visible(rig.root);
   for(const name of ['Chinelo nuvem','Manga oversized',female?'Shorts curtos':'Shorts longos']){
    assert.equal(all.filter(m=>m.geometry.name===name&&has(m,color)).length,2);
   }
   assert.ok(rig.limbs.every(l=>has(l.glove,color)));
   assert.ok(all.some(m=>has(m,dye.top)));
   rig.setFullFace(true);
   rig.setOutfit({...parts,top:'casual'},dye,tone);
   assert.ok(visible(rig.root).filter(m=>has(m,color)).length>=10);
  }
 }
});
