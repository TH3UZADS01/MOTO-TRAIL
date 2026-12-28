import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Ignition} from '../src/ignition';
import {Powertrain} from '../src/powertrain';
import {vehicles} from '../src/vehicles';

test('tap between frames inserts the key, then a hold starts and a tap stops',()=>{
 const key=new Ignition(),engine=new Powertrain();
 engine.stop();
 function frame(held=false){
  const result=key.update(.01,held,engine.running);
  if(result.changed&&!key.inserted)engine.stop();
  engine.starter(.01,result.crank,vehicles[0],100,1,true,()=>1);
  return result;
 }
 key.begin();
 for(let i=0;i<80;i++)frame();
 assert.equal(key.inserted,true);
 assert.equal(key.reach,1);
 assert.equal(engine.running,false);
 for(let i=0;i<100;i++)frame(true);
 assert.equal(engine.ignition,'starting');
 assert.equal(key.press,1);
 frame();
 assert.equal(engine.ignition,'off');
 assert.equal(key.inserted,true);
 for(let i=0;i<120;i++)frame(true);
 assert.equal(engine.running,true);
 frame();
 frame(true);
 for(let i=0;i<150;i++)frame();
 assert.equal(engine.running,false);
 assert.equal(key.visible,false);
 assert.equal(key.reach,0);
});

test('a hold without a key never cranks or toggles on release',()=>{
 const key=new Ignition();
 let prompts=0;
 for(let i=0;i<60;i++){
  const result=key.update(.016,true,false);
  if(result.missing)prompts++;
  assert.equal(result.crank,false);
 }
 key.update(.016,false,false);
 assert.equal(prompts,1);
 assert.equal(key.moving,false);
});

test('cancel and long presses never remove a running bike’s key',()=>{
 const key=new Ignition();
 key.update(.01,true,true);
 key.cancel();
 key.update(.01,false,true);
 for(let i=0;i<50;i++)key.update(.01,true,true);
 key.update(.01,false,true);
 assert.equal(key.inserted,true);
 assert.equal(key.moving,false);
});
