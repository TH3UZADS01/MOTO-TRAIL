import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,nearestWork} from '../src/phone';
import {sampleWeather} from '../src/weather';
import {startTime,timeOfDay} from '../src/world-clock';
import {pixCents} from '../src/phone-pix';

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
