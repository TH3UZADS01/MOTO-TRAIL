import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,nearestWork} from '../src/phone';
import {sampleWeather} from '../src/weather';
import {startTime,timeOfDay} from '../src/world-clock';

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
