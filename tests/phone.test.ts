import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,nearestWork} from '../src/phone';
import {sampleWeather} from '../src/weather';
import {startTime,timeOfDay} from '../src/world-clock';
import {pixCents} from '../src/phone-pix';
import {PerspectiveCamera,Vector3} from 'three';
import {PhotoCamera,type PhotoKey} from '../src/photo-camera';

test('photo camera looks in the direction of the drag on both screen axes',()=>{
 const base=new PerspectiveCamera(),view=new PerspectiveCamera(),lens=new PhotoCamera();
 for(const [dx,dy] of [[1,0],[-1,0],[0,-1],[0,1]]){
  lens.reset();
  lens.drag(dx*.1,dy*.1);
  lens.update(view,base,0);
  const direction=view.getWorldDirection(new Vector3());
  assert.ok(dx?direction.x*dx>0:direction.y*dy<0);
 }
});

test('photo camera moves in six directions independently of the ride and recenters',()=>{
 const base=new PerspectiveCamera(),view=new PerspectiveCamera(),lens=new PhotoCamera();
 base.position.set(10,20,30);
 const directions:Record<PhotoKey,number[]>={KeyW:[0,0,-.5],KeyS:[0,0,.5],KeyA:[-.5,0,0],KeyD:[.5,0,0],KeyE:[0,.5,0],KeyQ:[0,-.5,0]};
 for(const [key,delta] of Object.entries(directions)){
  lens.reset();lens.pitch=.7;
  lens.press(key,key as PhotoKey);lens.update(view,base,.1);lens.release(key);
  lens.update(view,base,.1);
  assert.deepEqual(view.position.clone().sub(base.position).toArray(),delta);
 }
 lens.reset();lens.zoom=2;lens.yaw=Math.PI/2;
 lens.press('touch','KeyW');lens.release('touch');lens.update(view,base,.1);
 assert.deepEqual(view.position.toArray(),[9.75,20,30]);
 assert.equal(view.zoom,2);
 lens.reset();lens.update(view,base,.1);
 assert.deepEqual(view.position.toArray(),[10,20,30]);
 assert.equal(view.zoom,1);assert.ok(view.quaternion.equals(base.quaternion));
 assert.deepEqual(base.position.toArray(),[10,20,30]);
});

test('Pix parses centavos exactly and rejects ambiguous amounts',()=>{
 assert.equal(pixCents('0,01'),1);
 assert.equal(pixCents('123.4'),12340);
 assert.equal(pixCents('100'),10000);
 for(const bad of ['-1','1,009','1e2','1.000,00','NaN',''])assert.equal(pixCents(bad),0);
});

test('phone forecasts use the actual weather clock at sunset, midnight and sunrise',()=>{
 for(const h of [17.5,23.5,5.5]){
  const clock=timeOfDay(h+24)-startTime;
  const rows=forecast(clock,165);
  assert.equal(rows.length,7);
  rows.forEach((row,i)=>{
   const hour=(h+i)%24;
   assert.equal(row.label,String(Math.floor(hour)).padStart(2,'0')+':30');
   assert.deepEqual(row.weather,sampleWeather(timeOfDay(h+i+24)-startTime,hour,165));
  });
 }
});

test('job routes use the nearest workplace without changing the world list',()=>{
 const sites=[{name:'A',x:0,z:0},{name:'B',x:24,z:13}];
 const player={x:21,z:9};
 assert.deepEqual(nearestWork(player,sites),{site:sites[1],meters:5});
 assert.equal(sites[0].name,'A');
 assert.equal(nearestWork(player,[]),undefined);
});
