import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Light,Scene,Sprite,Vector3} from 'three';
import type {RemotePlayer} from '../src/network';
import {RemoteRiders} from '../src/remote-riders';

test('joins use the latest snapshot, load one bike per frame and keep light counts stable',()=>{
 const scene=new Scene(),riders=new RemoteRiders(scene);
 Object.assign(riders,{label:()=>new Sprite()});
 const player=(id:string,x:number,sequence=0):RemotePlayer=>({
  id,name:id,connected:true,state:{sequence,vehicleId:'pop',x,y:0,z:0,heading:0,speed:0,
   pitch:0,lean:0,steer:0,headlightOn:true,braking:true,mirrors:'none'}
 });
 const lights=()=>{
  const result:Light[]=[];
  scene.traverseVisible(o=>{if(o instanceof Light)result.push(o)});
  return result;
 };
 const initial=lights();
 let now=0;
 function frame(){
  riders.render(now+=16,.016,0,new Vector3());
  assert.deepEqual(lights().map(l=>l.uuid),initial.map(l=>l.uuid));
 }
 riders.update([player('a',-310,-1)],now);
 frame();
 assert.equal(riders.peers.size,0);
 riders.update([player('a',20),player('b',10),player('c',5)],now);
 frame();
 assert.deepEqual([...riders.peers.keys()],['a']);
 riders.update([player('a',20),player('b',3,1)],now);
 frame();
 assert.equal(riders.peers.get('b')?.bike.root.position.x,3);
 assert.equal(initial.length,2);
 for(const light of initial){
  assert.ok(light.intensity>0);
  assert.ok(Math.abs(light.position.x-3)<1);
 }
 frame();
 assert.equal(riders.peers.size,2);
 const last=riders.peers.get('b')!.bike;
 last.dirt.value=.9;
 last.licensePlate.setPlate('ABC1D23');
 riders.update([],now);
 frame();
 assert.ok(initial.every(l=>l.intensity===0));
 riders.update([player('c',5)],now);
 frame();
 const reused=riders.peers.get('c')!;
 assert.equal(reused.bike,last);
 assert.equal(reused.bike.dirt.value,0);
 assert.notEqual(reused.bike.licensePlate.code,'ABC1D23');
 assert.equal(reused.frames.length,1);
 assert.equal(reused.bike.root.position.x,5);
 riders.clear();
 frame();
 assert.equal(riders.peers.size,0);
});
