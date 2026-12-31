import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Scene,Triangle,Vector3} from 'three';
import {rainRinse,roadGrime,WashPass} from '../src/bike-dirt';
import {WashJet,washStation} from '../src/wash-jet';
import {validateProgress} from '../src/save-schema';
import {createBike,disposeBike} from '../src/vehicle-models';
import {vehicles} from '../src/vehicles';
import {mirrorDonors,validMirror} from '../src/custom-kit.mjs';

test('only factory mirrors can be donated and every vehicle can fit and remove a pair',()=>{
 for(const id of ['cg150','yz450f','crf450r','ktm450','sahara','invalid'])assert.equal(validMirror(id),false);
 for(const choice of [...mirrorDonors,'none','invalid']){
  const save=validateProgress({career:{garage:{cg150:{mirrors:choice}}}});
  assert.equal(save.career.garage.cg150?.mirrors,choice==='invalid'?undefined:choice);
 }
 for(const {id} of vehicles){
  const bike=createBike(id);
  try{
   const parent=id==='gsx750'||id==='r15'?bike.body:bike.steering;
   const originals=parent.children.filter(o=>o.name==='FactoryMirror');
   const meshes=parent.children.filter((o):o is Mesh=>o instanceof Mesh&&!!o.geometry.index);
   const originalIndices=meshes.map(m=>m.geometry.index!.array.slice());
   const visible=()=>parent.children.filter(o=>o.name.endsWith('_Mirrors')&&o.visible);
   bike.setSteering(.3);
   bike.applyStyle({mirrors:'none'});
   const removed=originals.some(o=>!o.visible)||meshes.some(m=>m.geometry.drawRange.count<m.geometry.index!.count);
   assert.equal(removed,mirrorDonors.some(d=>d===id),id);
   for(const donor of mirrorDonors){
    if(id===donor)continue;
    bike.applyStyle({mirrors:donor,kit:{guards:'on'}});
    const pairs=visible();
    assert.equal(pairs.length,1,id+' '+donor);
    assert.equal(pairs[0].children.length,2);
    for(const mount of pairs[0].children){
     assert.ok(mount.children.length,donor);
     assert.ok(Number.isFinite(mount.getWorldPosition(new Vector3()).y));
    }
    assert.ok(originals.every(o=>!o.visible));
   }
   bike.applyStyle({mirrors:'none'});
   assert.equal(visible().length,0);
   bike.applyStyle({});
   assert.ok(originals.every(o=>o.visible));
   meshes.forEach((m,i)=>assert.deepEqual(m.geometry.index!.array,originalIndices[i]));
  }finally{disposeBike(bike)}
 }
});

test('wet trails soil bike and clothes faster, stopping adds no dirt',()=>{
 const dry=roadGrime('terra',0,250),mud=roadGrime('terra',.8,250);
 assert.ok(mud.bike>dry.bike&&mud.clothes>dry.clothes);
 assert.ok(mud.bike>mud.clothes&&dry.clothes>roadGrime('asfalto',0,250).clothes);
 assert.deepEqual(roadGrime('lama',1,0),{bike:0,clothes:0});
 assert.equal(dry.bike,250/19500);
 assert.equal(dry.clothes,250/19500*.52/3);
 assert.equal(mud.bike,350/9600);
 assert.equal(mud.clothes,350/9600*.81/3);
 assert.equal(roadGrime('asfalto',0,4320).clothes,.01*.24/3);
 const wash=new WashPass();
 assert.equal(wash.rinse(1,1),.2);
 assert.equal(wash.progress(.8),20);
 assert.equal(wash.rinse(.8,4),.8);
 wash.reset();
 assert.ok(wash.rinse(.01,1)<.01);
});

test('each bike gets dirty on both wheels before the lower frame and luggage',()=>{
 for(const {id} of vehicles){
  const bike=createBike(id);
  try{
   for(const wheel of bike.wheels){
    let found=false;
    wheel.traverseVisible(mesh=>{
     if(!(mesh instanceof Mesh))return;
     const starts=mesh.geometry.getAttribute('dirtStart');
     if(!starts)return;
     found=true;
     assert.ok(starts.array.every((v:number)=>v===0),id);
    });
    assert.ok(found,id);
   }
   let low=false;
   bike.body.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return;
    const start=mesh.geometry.getAttribute('dirtStart');
    if(!start)return;
    if(start.getX(0)>.13&&start.getX(0)<.35)low=true;
    if(mesh.parent===bike.cargo)assert.ok(start.getX(0)>.35,id);
   });
   assert.ok(low,id);
  }finally{disposeBike(bike)}
 }
});

test('rain rinses exposed bikes gradually and leaves stubborn grime for the wash bay',()=>{
 assert.equal(rainRinse(.8,0,60),.8);
 assert.equal(rainRinse(.1,1,600),.1);
 assert.equal(rainRinse(1,.5,60),rainRinse(1,1,30));
 assert.ok(Math.abs(rainRinse(1,1,60)-.82)<1e-8);
 const bike={value:rainRinse(1,1,600)},clothes={value:.7};
 assert.equal(bike.value,.2);
 const wash=new WashPass();
 wash.update(bike,clothes,roadGrime('asfalto',1,0),5);
 assert.equal(bike.value,0);
 assert.equal(clothes.value,.7);
});

test('the wash only rinses the bike even when clothes are dirtier',()=>{
 const wash=new WashPass(),bike={value:.25},clothes={value:.95};
 const stopped=roadGrime('asfalto',0,0);
 wash.update(bike,clothes,stopped,1);
 assert.ok(bike.value>0&&bike.value<.25);
 assert.equal(clothes.value,.95);
 wash.update(bike,clothes,stopped,2);
 assert.equal(bike.value,0);
 assert.equal(clothes.value,.95);
});

test('wash requires both the bike on the pad and a rider near the hose',()=>{
 const bay={x:5,z:1,angle:Math.PI/2};
 assert.equal(washStation([bay],5,1,5,4.6),bay);
 assert.equal(washStation([bay],5,1,5,-2),undefined);
 assert.equal(washStation([bay],5,9,5,4.6),undefined);
 const scene=new Scene(),jet=new WashJet(scene),bike=createBike('pop');
 scene.add(bike.root);
 bike.riderRig.update(0,0,1/60);
 bike.riderRig.onFoot(-2,0,0,1.57,1,1,0,0,0,undefined,true);
 jet.aim(120,30);jet.update(.016,bike,bay);
 assert.ok(scene.children[0].visible);
 jet.update(0,bike);
 assert.ok(!scene.children[0].visible);
 disposeBike(bike);
});

test('visual upgrades and clothing dirt survive validation with invalid options removed',()=>{
 const gear={finish:'metalico',rimColor:'#2266aa',boxColor:'#445566',box:true,mirrors:'r1200gs'};
 const data=validateProgress({career:{garage:{pop:gear}},clothingDirt:.57});
 assert.equal(data.clothingDirt,.57);
 const saved=data.career.garage.pop!;
 assert.equal(saved.finish,gear.finish);
 assert.equal(saved.rimColor,gear.rimColor);
 assert.equal(saved.boxColor,gear.boxColor);
 assert.equal(saved.mirrors,gear.mirrors);
 const invalid=validateProgress({career:{garage:{pop:{rimColor:'red',finish:'oops'}}},clothingDirt:-5});
 assert.equal(invalid.career.garage.pop?.rimColor,undefined);
 assert.equal(invalid.career.garage.pop?.finish,undefined);
 assert.equal(invalid.clothingDirt,0);
});

test('GS mirrors replace factory assemblies and stay bolted on through steering',()=>{
 for(const {id} of vehicles){
  const bike=createBike(id);
  try{
   const parent=id==='gsx750'||id==='r15'?bike.body:bike.steering;
   const factoryAssemblies=parent.children.filter(o=>o.name==='FactoryMirror');
   const meshes=parent.children.filter((o):o is Mesh=>o instanceof Mesh&&!!o.geometry.index);
   const original=meshes.map(m=>m.geometry.index!.array.slice());
   bike.setSteering(.38);
   bike.applyStyle({mirrors:'r1200gs'});
   bike.root.updateMatrixWorld(true);
   const pair=parent.getObjectByName('R1200GS_Mirrors');
   if(id==='r1200gs'){assert.ok(!pair);continue}
   assert.ok(pair?.visible,id);
   assert.equal(pair.children.length,2);
   if(factoryAssemblies.length)assert.ok(factoryAssemblies.every(m=>!m.visible),id);
   else if(!['sahara','cg150','yz450f','crf450r','ktm450'].includes(id))
    assert.ok(meshes.some(m=>!m.visible||m.geometry.drawRange.count<m.geometry.index!.count),id);
   for(const mount of pair.children){
    const triangle=new Triangle(),closest=new Vector3(),socket=mount.getWorldPosition(new Vector3());
    let nearest=Infinity;
    for(const m of meshes){
     if(!m.visible)continue;
     const g=m.geometry;
     const end=Math.min(g.index!.count,g.drawRange.start+g.drawRange.count);
     for(let i=g.drawRange.start;i+2<end;i+=3){
      triangle.a.fromBufferAttribute(g.attributes.position,g.index!.getX(i)).applyMatrix4(m.matrixWorld);
      triangle.b.fromBufferAttribute(g.attributes.position,g.index!.getX(i+1)).applyMatrix4(m.matrixWorld);
      triangle.c.fromBufferAttribute(g.attributes.position,g.index!.getX(i+2)).applyMatrix4(m.matrixWorld);
      if(triangle.getArea()>0)nearest=Math.min(nearest,triangle.closestPointToPoint(socket,closest).distanceTo(socket));
     }
    }
    assert.ok(nearest<.002||(['caloi','urban'].includes(id)&&nearest<.04),id+' '+nearest);
   }
   bike.applyStyle({});
   assert.equal(pair.visible,false);
   assert.ok(factoryAssemblies.every(m=>m.visible),id);
   meshes.forEach((m,i)=>assert.deepEqual(m.geometry.index!.array,original[i]));
   bike.applyStyle({mirrors:'r1200gs'});
   assert.equal(parent.getObjectByName(pair.name),pair);
  }finally{disposeBike(bike)}
 }
});

test('wheel stripes and finish are reversible on every bike',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id);
  try{
   const factory=bike.paintMaterials.map(m=>[m.roughness,m.metalness]);
   bike.applyStyle({finish:'fosco',rimColor:'#fa3434',boxColor:'#113344'});
   for(const wheel of bike.wheels){
    const rings=wheel.children.filter(o=>o.name==='Friso de roda');
    assert.equal(rings.length,2);
    for(const ring of rings)assert.ok(ring instanceof Mesh&&ring.visible&&ring.material.color.getHexString()==='fa3434');
   }
   assert.ok(bike.paintMaterials.length>0,spec.id);
   assert.ok(bike.paintMaterials.every(m=>m.roughness===.94));
   bike.applyStyle({});
   assert.deepEqual(bike.paintMaterials.map(m=>[m.roughness,m.metalness]),factory);
   for(const wheel of bike.wheels)assert.equal(wheel.getObjectByName('Friso de roda')?.visible,false);
  }finally{disposeBike(bike)}
 }
});
