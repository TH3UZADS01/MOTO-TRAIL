import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,Object3D,Raycaster,Vector3} from 'three';
import {assignLocalBikeLayer,LOCAL_BIKE_LAYER} from '../src/rear-view-mirror';
import {createRider} from '../src/rider';
import {validateProgress} from '../src/save-schema';
import {vehicles} from '../src/vehicles';
import {createBike,disposeBike} from '../src/vehicle-models';

function visible(root:Object3D){
 const pieces:Mesh[]=[];
 root.traverseVisible(o=>{if(o instanceof Mesh)pieces.push(o)});
 return pieces;
}

test('the character survives save validation independently of the helmet and defaults to the original rider',()=>{
 for(const value of [true,false,undefined,'true']){
  const data=validateProgress({settings:{femaleRider:value,fullFace:true}});
  assert.equal(data.settings?.femaleRider,value===true);
  assert.equal(data.settings?.fullFace,true);
  assert.deepEqual(validateProgress(JSON.parse(JSON.stringify(data))).settings,data.settings);
 }
});

test('switching outfits preserves mirror layers, works with either helmet and reuses meshes',()=>{
 const rig=createRider(new Group());
 assignLocalBikeLayer(rig.root);
 const original=visible(rig.root);
 assert.equal(visible(rig.anatomy.head).length,1);
 rig.setFullFace(true);
 const integral=visible(rig.anatomy.head)[0];
 rig.setFemale(true);
 const tail=rig.root.getObjectByName('Ponytail')!;
 for(const full of [true,false]){
  rig.setFullFace(full);
  rig.setFemale(true);
  assert.equal(rig.root.getObjectByName('Ponytail'),tail);
  const head=visible(rig.anatomy.head);
  assert.equal(head.filter(o=>!o.userData.hair).length,1);
  assert.equal(head.includes(integral),full);
  assert.ok(head.includes(tail as Mesh));
  for(const o of visible(rig.root))assert.ok(o.layers.isEnabled(LOCAL_BIKE_LAYER));
  rig.update(15,0,1/60,true);
  assert.equal(visible(rig.anatomy.head).length,0);
  rig.update(15,0,1/60);
  rig.setFemale(false);
  assert.equal(visible(rig.anatomy.head).length,1);
 }
 assert.deepEqual(visible(rig.root).map(o=>o.uuid),original.map(o=>o.uuid));
});

test('hands relax on release and wrap the grips again with or without gloves',()=>{
 const rig=createRider(new Group()),parent=new Group();
 parent.add(rig.root);
 const hands=rig.limbs.map(l=>l.glove);
 for(const female of [false,true])for(const gloves of ['original','casual'] as const){
  rig.setFemale(female);
  rig.setOutfit({gloves});
  rig.update(0,0,1/60);
  for(const hand of hands){
   assert.deepEqual(hand.morphTargetInfluences,[0,0,0]);
   const g=hand.geometry;
   assert.equal(g.attributes.position.count,g.morphAttributes.normal[0].count);
   assert.equal(g.attributes.position.count,g.morphAttributes.position[0].count);
   assert.ok(g.index!.array.every(i=>i<g.attributes.position.count));
  }
  rig.onFoot(0,0,0,0,1,1,0,0,0);
  for(const hand of hands)assert.deepEqual(hand.morphTargetInfluences,[1,0,0]);
  rig.update(0,0,1/60);
  rig.onFoot(0,0,0,0,1,1,0,0,1);
  for(const hand of hands)assert.deepEqual(hand.morphTargetInfluences,[0,0,0]);
 }
});

test('clutch and front brake independently reach, squeeze and release with two fingers',()=>{
 const rig=createRider(new Group());
 new Group().add(rig.root);
 const left=rig.limbs.find(l=>l.side===1)!.glove,right=rig.limbs.find(l=>l.side===-1)!.glove;
 const step=(clutchLever:number,frontBrake:number,frames=1)=>{
  for(let i=0;i<frames;i++)rig.update(10,0,1/60,true,0,0,false,0,0,false,undefined,0,false,0,0,0,2,1,{clutchLever,frontBrake});
 };
 for(const gloves of ['casual','original'] as const){
  rig.setOutfit({gloves});
  step(1,0,2);
  assert.ok(left.morphTargetInfluences![1]>.4);
  assert.equal(left.morphTargetInfluences![2],0);
  assert.deepEqual(right.morphTargetInfluences,[0,0,0],'rear braking alone leaves the right hand on the grip');
  step(1,.5,25);
  assert.ok(left.morphTargetInfluences![2]>.99);
  assert.ok(Math.abs(right.morphTargetInfluences![2]-.5)<.001);
  const g=right.geometry,base=g.attributes.position,[,cover,pull]=g.morphAttributes.position;
  let travel=0;
  for(let i=0;i<base.count;i++){
   if(base.getX(i)<-.1)assert.equal(pull.getZ(i),base.getZ(i));
   travel=Math.max(travel,cover.getZ(i)-pull.getZ(i));
  }
  assert.ok(travel>.5);
  step(0,1,25);
  assert.deepEqual(left.morphTargetInfluences,[0,0,0]);
  assert.ok(right.morphTargetInfluences![2]>.99);
  rig.onFoot(0,0,0,0,1,1,0,0,0);
  assert.deepEqual(right.morphTargetInfluences,[1,0,0]);
 }
});

test('hair moves with the wind and gait and follows the helmet through mounting and falls',()=>{
 const rig=createRider(new Group()),parent=new Group(),seat=new Group();
 parent.add(rig.root,seat);
 rig.setFemale(true);
 const tail=rig.root.getObjectByName('Ponytail')!;
 const atRest=tail.rotation.x;
 rig.update(28,0,1);
 assert.ok(tail.rotation.x>atRest+.5);
 rig.update(0,0,2);
 assert.ok(Math.abs(tail.rotation.x-atRest)<.01);
 rig.onFoot(0,0,0,0,1,1,0,0,0);
 for(const l of rig.limbs){
  assert.ok(Math.abs(l.hand.position.x)>.23,'gloves clear the thighs');
  assert.ok(l.glove.scale.z*.96>l.glove.position.z,'the cuff overlaps the wrist');
 }
 for(const blend of [.25,.5,.75,1]){
  rig.update(0,0,1/60);
  rig.onFoot(0,0,0,0,blend,1,Math.PI/2,.75,0);
  assert.ok(tail.rotation.z>0);
  const anchor=rig.head.worldToLocal(tail.getWorldPosition(new Vector3()));
  assert.ok(anchor.z<-.08&&anchor.y<0);
 }
 rig.onPassenger(seat,true);
 assert.equal(visible(rig.anatomy.head).length,0);
 rig.accident(1/60,true);
 assert.ok(visible(rig.anatomy.head).includes(tail as Mesh));
});

test('the female rider keeps the same grips, footrests and camera on every vehicle',()=>{
 for(const {id} of vehicles){
  const bike=createBike(id),rig=bike.riderRig;
  try{
   rig.update(12,0,1);
   const eye=rig.eye.clone(),pivot=rig.neckPivot.clone();
   rig.setFemale(true);
   rig.update(12,0,0);
   assert.deepEqual(rig.eye,eye,id);
   assert.deepEqual(rig.neckPivot,pivot,id);
   for(const l of rig.limbs){
    assert.ok(l.hand.position.distanceTo(l.gripTarget)<1e-7,id+' grip');
    const ankle=rig.root.worldToLocal(l.leg.tip.getWorldPosition(new Vector3()));
    assert.ok(ankle.distanceTo(l.ankleTarget)<1e-7,id+' peg');
   }
  }finally{disposeBike(bike)}
 }
});

test('both hoodie fronts follow the selected body when changing riders',()=>{
 const rig=createRider(new Group());
 for(const top of ['moletom','redbull'] as const){
  rig.setOutfit({top});
  function profile(female:boolean){
   rig.setFemale(female);
   const mesh=visible(rig.root).find(m=>m.geometry.name.endsWith(' torso'))!;
   const pos=mesh.geometry.getAttribute('position');
   let depth=0,width=0;
   for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)*mesh.scale.y;
    if(y>0&&y<.1)depth=Math.max(depth,pos.getZ(i)*mesh.scale.z);
    if(y>-.13&&y<-.04)width=Math.max(width,Math.abs(pos.getX(i)*mesh.scale.x));
   }
   return {depth,width};
  }
  const regular=profile(false),fitted=profile(true);
  assert.ok(fitted.depth>regular.depth+.015&&fitted.width<regular.width);
  assert.deepEqual(profile(false),regular);
 }
});

test('loose hair persists, moves in wind and clears backpacks and hoods',()=>{
 const settings=validateProgress({settings:{femaleRider:true,parts:{hair:'loose'}}}).settings!;
 assert.equal(settings.parts.hair,'loose');
 const rig=createRider(new Group());
 rig.setOutfit(settings.parts);
 rig.setFemale(true);
 rig.setFullFace(false,false,true);
 const hair=()=>visible(rig.root).filter(m=>m.userData.hair).map(m=>m.name);
 const back=rig.root.getObjectByName('Cabelo solto')!;
 assert.ok(back.visible&&!hair().includes('Ponytail'));
 for(let i=0;i<90;i++)rig.update(32,0,1/60);
 assert.ok(back.rotation.x>.5);
 for(let i=0;i<120;i++)rig.update(0,0,1/60);
 assert.ok(back.rotation.x<.01);
 for(const parts of [{top:'moletom'},{backpack:'large'},{top:'bobojaco',backpack:'motoboy'}] as const){
  rig.setOutfit({...parts,hair:'loose'});
  assert.ok(!back.visible&&hair().includes('Cabelo sobre os ombros')&&!hair().includes('Coque'));
  rig.update(12,0,1/60,true);
  assert.deepEqual(hair(),[]);
  rig.update(12,0,1/60);
 }
 rig.setFemale(false);
 assert.deepEqual(hair(),[]);
 rig.setFemale(true);
 rig.setOutfit({top:'moletom'});
 assert.deepEqual(hair(),['Coque']);
});

test('hair covers the nape below the Jet rim with and without a hood',()=>{
 const rig=createRider(new Group());
 rig.setFemale(true);
 rig.setFullFace(false,false,true);
 for(const top of ['moletom','casual'] as const){
  rig.setOutfit({top});
  rig.root.updateMatrixWorld(true);
  const hair=visible(rig.anatomy.head).find(m=>m.name===(top==='moletom'?'Coque':'Nape'))!;
  for(const x of [-.064,0,.064]){
   const origin=hair.localToWorld(new Vector3(x,-.071,-.3));
   const direction=new Vector3(0,0,1).transformDirection(hair.matrixWorld);
   assert.ok(new Raycaster(origin,direction).intersectObject(hair).length);
  }
 }
});

test('the hood gathers long hair only when Bobojaco is the active top',()=>{
 const rig=createRider(new Group());
 assignLocalBikeLayer(rig.root);
 const hair=()=>visible(rig.anatomy.head).filter(m=>m.userData.hair).map(m=>m.name);
 rig.setOutfit({top:'bobojaco'});
 rig.setFemale(true);
 assert.deepEqual(hair(),['Coque']);
 const bun=rig.root.getObjectByName('Coque')!;
 assert.ok(bun.layers.isEnabled(LOCAL_BIKE_LAYER));
 for(let i=0;i<90;i++)rig.update(35,0,1/60);
 assert.deepEqual(hair(),['Coque']);
 rig.setOutfit({top:'casual'});
 assert.deepEqual(hair(),['Nape','Ponytail']);
 rig.setOutfit({top:'bobojaco'});
 assert.deepEqual(hair(),['Coque']);
 rig.setFemale(false);
 assert.deepEqual(hair(),[]);
 rig.setFemale(true);
 rig.update(20,0,1/60,true);
 assert.deepEqual(hair(),[]);
 rig.update(20,0,1/60);
 assert.deepEqual(hair(),['Coque']);
 rig.setOutfit({});
 assert.deepEqual(hair(),['Nape','Ponytail']);
});
