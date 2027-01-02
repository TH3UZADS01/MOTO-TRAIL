import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Mesh,MeshBasicMaterial,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {vehicles} from '../src/vehicles';
import {validKit,type Kit} from '../src/custom-kit.mjs';
import {validateProgress} from '../src/save-schema';

const kit:Kit={gps:'on',barEnds:'pcx',guards:'on',screen:'high',saddles:'on',tankBag:'on',baggage:'roll',can:'on',
 wheels:'spokes',wheel:'#ac8756',topCase:'aluminium',lamp:'ice',tank:'#111111',seat:'#eecc11',
 frame:'#112288',fairing:'#884499',spring:'#ccbbaa',thread:'#aabbcc',ink:'#ffff11',carbon:'tank',graphics:'race'};
test('kit validates color, selection and unknown fields on local and remote equipment',()=>{
 assert.ok(validKit(kit));
 for(const bad of [null,[],{...kit,seat:'red'},{gps:true},{wheels:'truck'},{motor:100},{constructor:'on'}])assert.ok(!validKit(bad));
 const data=validateProgress({career:{garage:{pop:{kit,finish:'perolizado'}}}});
 assert.deepEqual(data.career.garage.pop?.kit,kit);
 assert.equal(data.career.garage.pop?.finish,'perolizado');
});
test('rear luggage stays on the pillion and clears both top cases',()=>{
 for(const {id} of vehicles.filter(v=>v.id!=='saveiro')){
  const b=createBike(id);
  try{
   const seat=b.body.getObjectByName('passenger-seat')!;
   for(const baggage of ['pack','roll'] as const)for(const topCase of ['aluminium','plastic'] as const){
    b.applyStyle({kit:{baggage,topCase}});
    b.body.updateWorldMatrix(true,true);
    const bag=b.body.getObjectByName('kit-rear-'+baggage)!;
    const box=b.cargo.getObjectByName(topCase==='aluminium'?'kit-case':'kit-plastic')!;
    assert.ok(Math.abs(bag.position.z-seat.position.z)<.06,id);
    assert.ok(new Box3().setFromObject(bag,true).min.z>new Box3().setFromObject(box,true).max.z,
     `${id}: ${baggage} touches ${topCase}`);
   }
  }finally{disposeBike(b)}
 }
});
test('all bikes accept, switch and remove touring equipment without duplicate meshes',()=>{
 for(const {id} of vehicles.filter(v=>v.id!=='saveiro')){
  const b=createBike(id);
  try{
   const original=b.headlight?.light.color.getHex();
   const stock=b.cargo.children.filter(o=>o.name==='factory-case');
   assert.equal(stock.length,3);
   b.applyStyle({kit,finish:'cromado'});
   // Legacy kits can still contain a spring tint, but must never add external shocks.
   assert.equal(b.body.getObjectByName('kit-spring'),undefined,id);
   assert.equal(b.headlight?.light.color.getHex(),['yz450f','crf450r'].includes(id)?undefined:0x9ed6ff);
   assert.equal(b.steering.getObjectByName('kit-gps')?.visible,true);
   assert.ok(b.body.getObjectByName('kit-screen-high')?.visible);
   assert.equal(!!b.steering.getObjectByName('kit-pcx')?.visible,id!=='tiger660',id);
   if(id==='sahara')assert.equal(b.steering.getObjectByName('Steering_Steering_Material5'),undefined);
   const plugs=(b.steering.getObjectByName('kit-guards')?.children??[]).filter(o=>['endWeight','endPlug'].includes(o.name));
   assert.equal(plugs.length,id==='tiger660'?0:4);
   assert.ok(plugs.every(o=>!o.visible));
   const labels:string[]=[];
   const screen={getContext:()=>({clearRect(){},drawImage(){},beginPath(){},roundRect(){},fill(){},
    fillText(text:string){labels.push(text)}})};
   const canvas={width:240,height:150,ownerDocument:{createElement:()=>screen}} as unknown as HTMLCanvasElement;
   b.touring.gps(canvas,30);
   const display=b.steering.getObjectByName('kit-gps')!.getObjectsByProperty('isMesh',true)
    .find(o=>o instanceof Mesh&&o.material instanceof MeshBasicMaterial) as Mesh<import('three').BufferGeometry,MeshBasicMaterial>;
   const height=display.parent!.position.y;
   if(id==='xt660r'){
    b.body.updateWorldMatrix(true,true);
    const cradle=new Box3().setFromObject(display.parent!,true);
    assert.ok(cradle.min.y>1.24&&cradle.max.z<.23,JSON.stringify(cradle));
    for(const end of plugs.filter(o=>o.name==='endWeight')){
     const centre=new Box3().setFromObject(end,true).getCenter(new Vector3());
     assert.ok(centre.distanceTo(new Vector3(Math.sign(centre.x)*.391,1.197,.186))<.003);
    }
    const cases=b.body.getObjectByName('kit-saddles')!;
    cases.traverse(o=>{
     if(!(o instanceof Mesh))return;
     const p=o.geometry.attributes.position;
     for(let i=0;i<p.count;i++){
      const v=o.localToWorld(new Vector3().fromBufferAttribute(p,i));
      if(v.y<.975)assert.ok(Math.abs(v.x)>.25,'clear both XT exhausts');
     }
    });
   }else assert.ok(height>=.06&&height<=.10,`${id}: GPS cradle height ${height}`);
   const map=display.material.map!;
   assert.equal(map.image,screen);
   assert.deepEqual(labels,['108','km/h']);
   const revision=map.version;
   b.touring.gps(canvas,0);
   assert.deepEqual(labels.slice(-2),['0','km/h']);
   assert.ok(map.version>revision);
   const zones=new Set<number>();
   b.body.traverse(o=>{
    if(o instanceof Mesh&&o.geometry.attributes.kitCoord)zones.add(o.geometry.attributes.kitCoord.getW(0));
   });
   assert.ok(zones.has(-1)&&(zones.has(-2)||zones.has(-4))&&(zones.has(-3)||zones.has(-4)),id);
   assert.ok(b.wheels.every((w,i)=>w.getObjectByName('kit-spokes'+i)?.visible));
   b.touring.occupy(true);assert.equal(b.body.getObjectByName('kit-rear-roll')?.visible,false);
   b.touring.occupy(false);assert.equal(b.body.getObjectByName('kit-rear-roll')?.visible,true);
   b.applyStyle({kit:{...kit,baggage:'pack',wheels:'alloy',screen:'sport',topCase:'plastic'}});
   assert.equal(b.body.getObjectByName('kit-screen-high')?.visible,false);
   assert.equal(b.body.getObjectByName('kit-rear-roll')?.visible,false);
   assert.equal(b.steering.children.filter(o=>o.name==='kit-gps').length,1);
   b.applyStyle({kit:{barEnds:'pcx'}});
   assert.equal(!!b.steering.getObjectByName('kit-pcx')?.visible,id!=='tiger660',id);
   b.applyStyle({kit:{guards:'on'}});
   assert.ok(plugs.every(o=>o.visible));
   assert.equal(!!b.steering.getObjectByName('kit-pcx')?.visible,false,id);
   b.pet.setUnlocked(true);
   b.root.updateMatrixWorld(true);
   const dog=new Box3().setFromObject(b.pet.group,true);
   for(const topCase of ['plastic','aluminium'] as const){
    b.applyStyle({kit:{topCase}});
    assert.ok(stock.every(o=>!o.visible));
    const lid=b.cargo.getObjectByName(topCase==='plastic'?'kit-plastic':'kit-case')!;
    assert.ok(lid.visible);
    assert.ok(new Box3().setFromObject(lid,true).max.z<dog.min.z,id);
   }
   b.applyStyle({});
   assert.ok(stock.every(o=>o.visible));
   b.root.traverseVisible(o=>assert.ok(!o.name.startsWith('kit-'),id+o.name));
   assert.equal(b.headlight?.light.color.getHex(),original);
  }finally{disposeBike(b)}
 }
});

test('factory guards restore independently of the Africa Twin mirror selection',()=>{
 const bike=createBike('africaTwin');
 try{
  const geo=(bike.steering.getObjectByName('Steering_plastics_d') as Mesh).geometry;
  const original=geo.index!.array.slice();
  const kit={guards:'on'} as const;
  bike.applyStyle({kit});
  const guardOnly=geo.drawRange.count;
  assert.ok(guardOnly<original.length);
  bike.applyStyle({kit,mirrors:'r1200gs'});
  assert.ok(geo.drawRange.count<guardOnly);
  bike.applyStyle({mirrors:'r1200gs'});
  assert.ok(geo.drawRange.count<original.length);
  assert.equal(bike.steering.getObjectByName('kit-guards')!.visible,false);
  bike.applyStyle({});
  assert.deepEqual(geo.index!.array,original);
  assert.equal(geo.drawRange.count,Infinity);
 }finally{disposeBike(bike)}
});

test('both wheel options follow each axle and its rim tape without changing tyre motion',()=>{
 for(const {id} of vehicles.filter(v=>v.id!=='saveiro')){
  const bike=createBike(id);
  try{
   const angles=()=>{
    bike.roll(1);
    return bike.wheels.map(w=>{const angle=w.rotation.x;w.rotation.x=0;return angle});
   };
   const stock=angles();
   for(const wheels of ['spokes','alloy'] as const){
    bike.applyStyle({kit:{wheels},rimColor:'#ffc010'});
    const diameters=bike.wheels.map((wheel,i)=>{
     const parts=wheel.getObjectByName('kit-'+wheels+i)!;
     const ring=wheel.getObjectByName('Friso de roda') as Mesh;
     const bounds=new Box3().setFromObject(parts,true);
     const tape=new Box3().setFromObject(ring,true);
     const diameter=bounds.max.y-bounds.min.y;
     assert.ok(Math.abs(diameter-(tape.max.y-tape.min.y))<.012,id);
     assert.ok(diameter<2/stock[i],id);
     return diameter;
    });
    if(['sahara','africaTwin','ktm450','r1200gs','pop','harley'].includes(id))
     assert.ok(diameters[0]+.03<diameters[1],id);
    assert.deepEqual(angles(),stock);
   }
  }finally{disposeBike(bike)}
 }
});

test('Titan, Pop and XT chrome tips follow the measured grip axes through steering',()=>{
 // Independent reference points on the centreline of each rubber grip (mm).
 for(const id of ['cg150','pop','xt660r'] as const){
  const bike=createBike(id);
  try{
   bike.applyStyle({kit:{barEnds:'pcx'}});
   const weights=bike.steering.getObjectByName('kit-pcx')!;
   const chrome=weights.children[0] as Mesh;
   const p=chrome.geometry.attributes.position;
   for(const side of [-1,1]){
    const titan=id==='cg150';
    const outer=id==='xt660r'?new Vector3(side*371.5,1198,193):titan?new Vector3(side*345,998,165):new Vector3(side*(side<0?369:381),998,163);
    const inner=outer.clone().add(id==='xt660r'?new Vector3(-side*80,4,28):titan?new Vector3(-side*75,12,29):new Vector3(-side*80,10,24));

    const centre=new Vector3();
    let count=0;
    for(let i=0;i<p.count;i++){
     const v=new Vector3().fromBufferAttribute(p,i);
     if(v.x*side>0){centre.add(v);count++}
    }
    centre.divideScalar(count);
    for(const angle of [-.4,0,.4]){
     bike.setSteering(angle);
     const point=(v:Vector3)=>bike.steering.localToWorld(v.clone().multiplyScalar(.001).sub(bike.steering.position));
     const delta=chrome.localToWorld(centre.clone()).sub(point(outer));
     const direction=point(outer).sub(point(inner)).normalize();
     assert.ok(delta.dot(direction)>.012&&delta.dot(direction)<.031,id);
     assert.ok(delta.cross(direction).length()<.0015,id);
    }
   }
  }finally{disposeBike(bike)}
 }
});

test('Tiger Sport 660 keeps the original guards removable independently of mirrors',()=>{
 const b=createBike('tiger660');
 try{
  const stock=(b.steering.getObjectByName('Steering_Guards') as Mesh).geometry;
  assert.ok(validKit({guards:'none'},'tiger660'));
  assert.ok(!validKit({guards:'none'},'tiger800'));
  for(const part of [{guards:'on'},{barEnds:'pcx'}] as const){
   assert.ok(!validKit(part,'tiger660'));
   b.applyStyle({kit:part});
   assert.equal(b.steering.getObjectByName('kit-pcx'),undefined);
   assert.equal(b.steering.getObjectByName('kit-guards'),undefined);
   assert.equal(stock.drawRange.count,Infinity);
  }
  for(const mirrors of [undefined,'none','xj6'] as const){
   b.applyStyle({mirrors,kit:{guards:'none'}});
   assert.equal(stock.drawRange.count,0);
   b.applyStyle({mirrors});
   assert.equal(stock.drawRange.count,Infinity);
  }
 }finally{disposeBike(b)}
});
