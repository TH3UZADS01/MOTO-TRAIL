import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Object3D,Vector3} from 'three';
import {createBike,disposeBike} from '../src/vehicle-models';
import {createRider,RIDER_TUNING} from '../src/rider';
import {vehicles} from '../src/vehicles';

const world=(o:Object3D)=>o.getWorldPosition(new Vector3());
const close=(a:Vector3,b:Vector3,context:string)=>assert.ok(a.distanceTo(b)<1e-7,context);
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
