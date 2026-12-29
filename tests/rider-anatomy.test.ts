import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,Object3D,Quaternion,Raycaster,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {createRider,RIDER_TUNING} from '../src/rider';
import {vehicles} from '../src/vehicles';

const world=(o:Object3D)=>o.getWorldPosition(new Vector3());
const close=(a:Vector3,b:Vector3,context:string)=>assert.ok(a.distanceTo(b)<1e-7,context);
test('waist covers both thigh pivots on foot and legs regain saddle clearance',()=>{
 const rig=createRider(new Group());
 new Group().add(rig.root);
 for(const female of [false,true])for(const pants of ['original','baggy','cria'] as const){
  rig.setFemale(female);rig.setOutfit({pants});
  rig.update(12,0,1/60);
  const seated=rig.limbs.map(l=>l.leg.socket.position.clone());
  rig.onFoot(0,0,0,0,1,1,0,0,0);
  rig.root.updateMatrixWorld(true);
  const waist=rig.hips.children.find(o=>o instanceof Mesh&&o.visible);
  assert.ok(waist);
  rig.limbs.forEach(l=>{
   const from=world(l.leg.socket);
   from.x+=l.side*.025;from.z+=.4;
   const ray=new Raycaster(from,new Vector3(0,0,-1),0,.55);
   assert.ok(ray.intersectObject(waist,false).length,`waist overlap: ${female} ${pants} ${l.side}`);
  });
  rig.update(12,0,1/60);
  rig.limbs.forEach((l,i)=>close(l.leg.socket.position,seated[i],'saddle clearance'));
 }
});
test('fitted thighs mirror each other and keep the fuller contour behind the hip',()=>{
 const rig=createRider(new Group());
 new Group().add(rig.root);
 rig.setFemale(true);
 rig.update(0,0,1/60);
 rig.onFoot(0,0,0,0,1,1,0,0,0);
 rig.root.updateMatrixWorld(true);
 const profiles=rig.limbs.map(l=>{
  const mesh=l.leg.upper.getObjectByName('Jeans leg') as Mesh;
  const hip=world(l.leg.socket);
  const from=hip.clone().add(new Vector3(0,-.09,-.4));
  const hit=new Raycaster(from,new Vector3(0,0,1)).intersectObject(mesh,false)[0];
  assert.ok(hit&&hip.z-hit.point.z>.095);
  return hit.point;
 });
 profiles[0].x*=-1;
 close(profiles[0],profiles[1],'mirrored posterior');
});
test('standing beside a fallen bike straightens the knees and relaxes both hands',()=>{
 const rig=createRider(new Group()),parent=new Group();
 parent.add(rig.root);parent.rotation.set(.12,.7,Math.PI/2);
 for(const side of [-1,1])for(const heading of [0,1.3]){
  rig.update(0,.5,1/60);
  rig.onFoot(2,0,3,heading,1,side,1.2,0,0);
  for(const l of rig.limbs){
   const thigh=world(l.leg.lower).sub(world(l.leg.socket)),shin=world(l.leg.tip).sub(world(l.leg.lower));
   assert.ok(thigh.angleTo(shin)<.14);
   const glove=l.arm.tip.children[0],wrist=world(l.arm.tip);
   assert.ok(world(glove).sub(wrist).normalize().y<-.99);
   const palm=new Vector3(0,-1,0).applyQuaternion(glove.getWorldQuaternion(new Quaternion()));
   const inward=new Vector3(-l.side,0,0).applyAxisAngle(new Vector3(0,1,0),heading);
   assert.ok(palm.dot(inward)>.99);
   assert.ok(Math.abs(world(l.leg.tip.children[0]).y-.04*RIDER_TUNING.bodyScale)<1e-6);
  }
 }
});
test('the supporting boot stays planted across a slope and through each stride',()=>{
 const rig=createRider(new Group()),parent=new Group();
 parent.add(rig.root);
 const floor=(x:number,z:number)=>.19*x-.07*z;
 for(const stride of [0,.45,1])for(let i=0;i<24;i++){
  rig.update(0,0,1/60);
  rig.onFoot(0,0,0,.45,1,1,i*Math.PI/12,stride,0,floor);
  const gaps=rig.limbs.map(l=>{
   const p=world(l.leg.tip.children[0]);
   return p.y-.04*RIDER_TUNING.bodyScale-floor(p.x,p.z);
  });
  assert.ok(Math.abs(Math.min(...gaps))<1e-6);
  if(!stride)assert.ok(Math.abs(Math.max(...gaps))<1e-6);
 }
});
test('visible joints retain their lengths, contacts and shared sockets through every rider entry point',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig,{pelvis,spine,chest,neck,head}=rig.anatomy;
  assert.equal(spine.parent,pelvis);assert.equal(chest.parent,spine);
  assert.equal(neck.parent,chest);assert.equal(head.parent,neck);
  const waist=spine.position.clone(),chestOffset=chest.position.clone();
  for(const fps of [30,60,120])for(let f=0;f<90;f++){
   const steer=Math.sin(f/15),stand=(1-Math.cos(f/14))/2;
   bike.setSteering(.47*steer);bike.body.rotation.set(.28*steer,.5,-.35*steer);
   rig.update(f<10?0:15,steer,1/fps,false,steer,.8,false,Math.max(0,steer),-.35*steer,false,
    {stand,rise:stand*.17,brace:steer*.1,sideLean:.3*steer,absorption:0});
   if(f>=50&&f<70)rig.onFoot(.55,.1,0,.4,(f-49)/20,1,f/10,1,0);
   if(f>=70)rig.accident(1/fps,f>80);
   close(spine.position,waist,'fixed waist');close(chest.position,chestOffset,'fixed spine');
   for(const l of rig.limbs){
    assert.equal(l.arm.socket.parent,chest);assert.equal(l.leg.socket.parent,pelvis);
    for(const [chain,endpoint] of [[l.arm,l.hand],[l.leg,l.foot]] as const){
     assert.equal(chain.upper.parent,chain.socket);assert.equal(chain.lower.parent,chain.upper);
     assert.equal(chain.tip.parent,chain.lower);close(world(chain.socket),world(chain.upper),'shared socket');
     const proximal=world(chain.upper),hinge=world(chain.lower),distal=world(chain.tip);
     assert.ok(Math.abs(proximal.distanceTo(hinge)-chain.lower.position.y)<1e-7,spec.id);
     assert.ok(Math.abs(hinge.distanceTo(distal)-chain.tip.position.y)<1e-7,spec.id);
     const upperSkin=chain.upper.children.find(c=>c.type==='Mesh')!,lowerSkin=chain.lower.children.find(c=>c.type==='Mesh')!;
     close(upperSkin.localToWorld(new Vector3(0,.5,0)),hinge,'visible hinge');
     close(lowerSkin.localToWorld(new Vector3(0,-.5,0)),hinge,'visible hinge');
     close(world(chain.tip.children[0]),world(endpoint),'readout matches visible contact');
    }
   }
  }
  disposeBike(bike);
 }
});
test('out-of-reach grips stop at full anatomical reach with the shoulder attached',()=>{
 const steering=new Group();steering.position.z=4;
 const rig=createRider(steering);
 rig.update(10,0,1/60);
 for(const l of rig.limbs){
  assert.ok(l.gripTarget.distanceTo(l.hand.position)>2);
  const length=world(l.arm.socket).distanceTo(world(l.arm.tip));
  assert.ok(length<=RIDER_TUNING.upperArmLength+RIDER_TUNING.forearmLength);
  assert.ok(length>.99*(RIDER_TUNING.upperArmLength+RIDER_TUNING.forearmLength));
 }
});
test('seated hands and boots reach their targets on all motorcycles',()=>{
 for(const spec of vehicles){
  const bike=createBike(spec.id),rig=bike.riderRig;
  rig.update(10,0,1);
  for(const l of rig.limbs){
   close(l.hand.position,l.gripTarget,spec.id+' grip');
   close(rig.root.worldToLocal(world(l.leg.tip)),l.ankleTarget,spec.id+' peg');
  }
  disposeBike(bike);
 }
});
test('the same sustained pose converges at 30, 60 and 120 FPS',()=>{
 const sample=(fps:number)=>{
  const rig=createRider(new Group());
  for(let f=0;f<fps*2;f++)rig.update(12,.4,1/fps,false,.45,.6,false,.6);
  return [rig.anatomy.chest,...rig.limbs.map(l=>l.arm.lower)].map(world);
 };
 const reference=sample(60);for(const fps of [30,120])sample(fps).forEach((p,i)=>close(p,reference[i],'frame rate'));
});
