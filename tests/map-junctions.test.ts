import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracks,BRISA_VIADUCT,horizons} from '../src/map-layout';
import {roadQuad,ipeApron,junctions,bendStation,junctionTrack} from '../src/road-junctions';
import {contactSurface} from '../src/terrain';

test('permanent roads, coastal streets and the crossing inside the camping trail have masks',()=>{
 for(const [id,i] of [['main',1501],['main',4253],['camp',369],['north',443],['west',728],
  ['east',0],['south',0],['brisa-palmas',75],['brisa-acesso-1',11],['coast',1072],
  ['main',0],['main',4999],['rodovia-poente',3841]] as const){
  const track=tracks.find(t=>t.id===id)!;
  assert.ok(junctions.get(track)?.has(i),id+' '+i);
 }
 const flyover=tracks.find(t=>t.id===BRISA_VIADUCT)!;
 assert.ok(junctions.get(flyover)?.has(0));
 assert.ok(junctions.get(flyover)?.has(flyover.points.length-2));
 assert.equal(junctions.get(flyover)?.has(61),false);
 assert.equal(junctions.get(tracks[0])?.has(3789),false);
});

test('the Poente and Cobre lanes and shoulders meet along exactly the same edge',()=>{
 const [a,b]=horizons.roads,last=a.points.length-1;
 for(const extra of [0,1.3]){
  const h=a.width/2+extra,w=b.width/2+extra;
  const p=roadQuad(a,last-1,-h,h),q=roadQuad(b,0,-w,w);
  assert.deepEqual(p[1],q[0]);
  assert.deepEqual(p[2],q[3]);
 }
 const arc=[-3,-2,-1,0,1,2,3].map(i=>i<=0?bendStation(a,last+i)!:bendStation(b,i)!);
 for(let i=1;i<arc.length;i++)assert.ok(Math.abs(arc[i].angle-arc[i-1].angle)<.14);
});

test('the new turning surface is asphalt without inserting a GPS road or paving the island',()=>{
 assert.ok(!tracks.includes(ipeApron));
 for(const p of ipeApron.points)assert.equal(contactSurface(p.x,p.z),'asfalto');
 assert.equal(junctionTrack(horizons.origin.x-20,-.8),undefined);
});
