import {test} from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {axis,Controller,touchSteering} from '../src/input';
import {createBike,disposeBike} from '../src/vehicle-models';
import {CruiseControl} from '../src/riding';
import {vehicles} from '../src/vehicles';
import {Ride} from '../src/riding';
import * as T from 'three';
test('the frame polls the controller before the map suspends gameplay, including over the phone',()=>{
 const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const frame=main.slice(main.indexOf('function frame(now: number)'));
 const poll=frame.indexOf('controller.poll(');
 const map=frame.indexOf('chart.dialog.open');
 const world=frame.indexOf('updateHomeAccess()');
 assert.ok(poll>=0&&poll<map&&map<world);
 assert.match(frame.slice(map,world),/chart\.pad\(pad, dt\);\s*return;/);
 assert.equal(frame.match(/controller\.poll\(/g)?.length,1);
});

test('gamepad deadzone, analog triggers, edge buttons and disconnect',()=>{
 const c=new Controller(),pad={id:'test-pad',connected:true,mapping:'standard',axes:[.5,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0,touched:false}))} as Gamepad;
 assert.equal(axis(.1,.14),0);assert.ok(axis(.5,.14)>.4);pad.buttons[7].value=.4;pad.buttons[3].pressed=true;
 pad.buttons[15].pressed=true;
 const input=c.poll(.14,1,[pad]);
 assert.ok(input.next && input.rightHeld);
 const held=c.poll(.14,1,[pad]);
 assert.ok(!held.next && held.rightHeld);
 pad.buttons[15].pressed=false;
 assert.equal(c.poll(.14,1,[pad]).rightHeld,false);
 assert.equal(input.throttle,.4);assert.ok(input.turn<0);assert.equal(input.camera,true);assert.equal(c.poll(.14,1,[pad]).camera,false);assert.equal(c.poll(.14,1,[]).disconnected,true);assert.equal(c.poll(.14,1,[]).throttle,0);
});
test('touch direction buttons match keyboard steering direction',()=>{assert.equal(touchSteering(true,false),1);assert.equal(touchSteering(false,true),-1);assert.equal(touchSteering(false,false),0)});
test('A / cross interacts once per press and stays held for washing, X / square does neither',()=>{
 const controller=new Controller();
 const buttons=Array.from({length:16},()=>({pressed:false,value:0,touched:false}));
 const pad={id:'standard',connected:true,mapping:'standard',axes:[],buttons} as Gamepad;
 function read(connected=true){
  const {start,interactHeld}=controller.poll(.14,1,connected?[pad]:[]);
  return [start,interactHeld];
 }
 buttons[2].pressed=true;
 const first=controller.poll(.14,1,[pad]);
 assert.ok(first.phone&&!first.start&&!first.interactHeld);
 assert.equal(controller.poll(.14,1,[pad]).phone,false);
 buttons[2].pressed=false;
 assert.equal(controller.poll(.14,1,[pad]).phone,false);
 buttons[2].pressed=true;
 assert.equal(controller.poll(.14,1,[pad]).phone,true);
 assert.equal(controller.poll(.14,1,[]).phone,false);
 buttons[2].pressed=false;
 buttons[0].pressed=true;
 assert.deepEqual(read(),[true,true]);
 assert.deepEqual(read(),[false,true]);
 buttons[0].pressed=false;
 assert.deepEqual(read(),[false,false]);
 buttons[0].pressed=true;
 assert.deepEqual(read(),[true,true]);
 assert.deepEqual(read(false),[false,false]);
});

test('cruise control activates by speed, smooths throttle and cancels manual input',()=>{
 const cruise=new CruiseControl();
 assert.equal(cruise.activate(19),false);
 assert.equal(cruise.activate(40,true),true);
 assert.equal(cruise.targetKmh,40);
 assert.equal(cruise.observeManualThrottle(true),false);
 assert.equal(cruise.active,true);
 assert.equal(cruise.observeManualThrottle(false),false);
 assert.equal(cruise.observeManualThrottle(true),true);
 assert.equal(cruise.active,false);
 cruise.activate(60,false);
 const below=cruise.update(50,1/60);
 const flat=cruise.update(60,1/60);
 const above=cruise.update(70,1/60);
 assert.ok(below>0&&below<1);
 assert.ok(flat>=0&&flat<=1);
 assert.ok(above<=flat+.2);
 cruise.deactivate();
 assert.equal(cruise.update(60,1/60),0);
});
test('cruise HUD sync follows the central cruise state',()=>{
 const mainSource=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const styleSource=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.equal(mainSource.includes('syncCruiseIndicator();'),true);
 assert.equal(mainSource.includes('indicator.hidden=!cruise.active'),true);
 assert.equal(mainSource.includes('indicator.textContent=cruise.active'),true);
 assert.equal(styleSource.includes('.cruise-indicator[hidden]'),true);
 assert.equal(mainSource.includes('indicator.textContent=cruise.active'),true);
});
test('general menus and old D-pad vehicle swap paths are removed',()=>{
 const mainSource=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../src/interface.ts',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/id="vehicle-(intro|pause)"|direcional ←\/→ escolhe moto na pausa/);
 for(const id of ['start','online-open','intro-traffic','helmet-open','settings-open','cloud-home','credits-open'])
  assert.equal(ui.split('id="'+id+'"').length,2,id);
 assert.equal(mainSource.includes('!playing && !explorationBlocking && (pad.previous || pad.next)'),false);
 assert.doesNotMatch(mainSource,/el\("vehicle-(intro|pause)"\)/);
});
test('pause menu sheet is viewport-bounded and internally scrollable',()=>{
 const styleSource=readFileSync(new URL('../src/style.css',import.meta.url),'utf8').replaceAll('\r','');
 const sheet=styleSource.match(/#panel \.settings-sheet\s*\{([^}]*)\}/)?.[1]??'';
 assert.ok(sheet.includes('max-height: calc(100dvh - 32px)'));
 assert.ok(sheet.includes('overflow-y: auto'));
 assert.equal(styleSource.includes('#panel {\n  overflow: hidden'),true);
});
test('PC HUD removes minimap captions and rear-mirror decoration',()=>{
 const styleSource=readFileSync(new URL('../src/style.css',import.meta.url),'utf8').replaceAll('\r','');
 assert.equal(styleSource.includes('.route-panel small {\n  display: none;'),true);
 assert.equal(styleSource.includes('#rear-mirror::after {\n  display: none;'),true);
 assert.equal(styleSource.includes('#rear-mirror {\n  position: fixed;'),true);
 assert.equal(styleSource.includes('  border: none;\n  border-radius: 0;\n  box-shadow: none;'),true);
});
test('only the home garage allows a vehicle swap while paused',()=>{
 const mainSource=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const careerSource=readFileSync(new URL('../src/career-ui.ts',import.meta.url),'utf8');
 assert.equal(careerSource.includes('window.confirm'),false);
 assert.equal(careerSource.includes("isGarageActive:()=>dialog.open&&mode==='Garagem'"),true);
 assert.equal(careerSource.includes('Utilizar moto'),false);
 assert.equal(mainSource.includes('isDealerInteractionActive'),false);
 assert.equal(mainSource.includes('ride.fallen'),true);
 assert.ok(mainSource.includes('Math.abs(ride.speed) < 0.5'));
 const garage=mainSource.slice(mainSource.indexOf('async function garageAction'),mainSource.indexOf('function checkParking'));
 assert.ok(garage.includes("foot.mode!=='WALKING'||ride.fallen"));
 assert.ok(garage.includes('currentGarage()?.index!==home'));
 assert.ok(garage.includes('chooseVehicle(id)'));
});
test('push backwards escapes an overlapping obstacle without teleporting',()=>{
 const r=new Ride(),x=r.x,z=r.z,dx=Math.sin(r.heading),dz=Math.cos(r.heading);
 // Pop front tyre radius is 275 mm. Overlap its leading edge by 10 cm
 // without burying the axle inside the obstacle.
 const radius=.5,front=r.spec.wheelbase/2+.275,offset=front+radius-.1;
 const o=[{x:x+dx*offset,z:z+dz*offset,r:radius}];
 assert.ok(offset>front&&offset-radius<front);
 for(let i=0;i<120;i++)r.step(1/60,0,0,0,o,true);
 assert.ok(r.speed<0);
 assert.ok((r.x-x)*dx+(r.z-z)*dz< -1);
 assert.ok(r.distance>1);
 const d=r.distance;
 for(let i=0;i<60;i++)r.step(1/60,0,0,0,o);
 assert.equal(r.speed,0);
 assert.ok(r.distance>=d);
});
test('pushing at speed first brakes before moving backwards',()=>{const r=new Ride();r.speed=15;r.step(1/60,0,0,0,[],true);assert.ok(r.speed>14);});
// Different bikes may legitimately use the same number of batched meshes.
test('vehicle models have distinct geometry except the shared MX450 chassis and dispose GPU resources',()=>{
 const fingerprints=new Map<string,string>();
 for(const spec of vehicles){
  const b=createBike(spec.id);assert.equal(b.wheels.length,2);assert.ok(b.rider.children.length>0);
  const hash=createHash('sha256');let disposed=0;
  b.root.traverse(o=>{if(o instanceof T.Mesh){
   const positions=o.geometry.getAttribute('position').array;
   hash.update(Buffer.from(positions.buffer,positions.byteOffset,positions.byteLength));
   o.geometry.addEventListener('dispose',()=>disposed++);
  }});
  fingerprints.set(spec.id,hash.digest('hex'));disposeBike(b);assert.ok(disposed>0);
 }
 assert.equal(fingerprints.get('yz450f'),fingerprints.get('crf450r'));
 assert.equal(new Set(fingerprints.values()).size,vehicles.length-1);
});
