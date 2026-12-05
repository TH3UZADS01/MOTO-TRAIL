import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openCareer} from '../src/career';
import {LocalProgressStore,SaveConflict,legacyBackupKey,previousSaveKey,progressKey} from '../src/save-store';
import {validateProgress} from '../src/save-schema';
import {ExplorationProgress} from '../src/exploration';
import {CarameloMission,CARAMELOS_POSITIONS} from '../src/caramelos-mission';
import {places} from '../src/map-layout';

function memory(entries:Record<string,string>={}){
 const contents=new Map(Object.entries(entries)),writes:string[]=[];
 return {contents,writes,getItem:(key:string)=>contents.get(key)??null,
  setItem:(key:string,value:string)=>{writes.push(key);contents.set(key,value)},
  removeItem:(key:string)=>{contents.delete(key)}};
}

test('legacy migration retains progress across domains, backs up the exact source and runs once',()=>{
 const career={money:7493.35,owned:['pop','africaTwin','cub'],pet:false,
  garage:{africaTwin:{box:true,tyre:'trilha',color:'#ee8899',km:2461.2,motor:82,freios:77,pneus:91,forkCondition:68,
   prep:{engine:'cam',gearing:'short',suspension:'trail',brakes:'improved',bought:['cam','short','trail','improved']}}},
  tanks:{africaTwin:9.2},expedition:{id:'travessia',next:3,paused:true},completedTrips:['vila'],
  job:{id:'temporary',session:'old-room',cargo:5},cooldowns:[{x:12,z:4,until:Date.now()+90000}]};
 const position={id:'africaTwin',bx:123,bz:456,by:12,bh:.4,x:124,z:456,y:12,side:-1,walking:true,engineRunning:false};
 const legacy={
  'moto-trail-career-v2':JSON.stringify(career),
  'pe-na-estrada':JSON.stringify({vehicle:'africaTwin',cameraTilt:-4,soloTraffic:false}),
  'ride-fuel-v2':JSON.stringify({africaTwin:15,pop:1.42}),
  'bike-colors-v2':JSON.stringify({pop:'#342133'}),
  'bike-dirt-v2':JSON.stringify({cub:.4}),
  'explored-places-v2':JSON.stringify(['Vila do Ipê','Camping do Lago']),
  'caramelos-mission-v3':JSON.stringify({found:['caramelo-1'],discovered:['caramelo-3','caramelo-1']}),
  'moto-trail-travel-v1':JSON.stringify(position),
  'ride-nickname':'Ana',
 };
 const storage=memory(legacy),repo=new LocalProgressStore(storage);
 const result=repo.read(),{data}=result;
 assert.equal(result.version,1);
 assert.equal(result.revision,0);
 assert.match(result.progressId,/^[0-9a-f-]{36}$/);
 assert.ok(Number.isFinite(Date.parse(result.updatedAt)));
 assert.equal(storage.writes[0],legacyBackupKey);
 assert.deepEqual(JSON.parse(storage.getItem(legacyBackupKey)!),legacy);
 assert.equal(data.career.money,career.money);
 assert.deepEqual(new Set(data.career.owned),new Set(career.owned));
 assert.deepEqual(data.career.garage.africaTwin,career.garage.africaTwin);
 assert.deepEqual(data.career.tanks,{africaTwin:9.2,pop:1.42});
 assert.equal(data.career.pet,false);
 assert.equal(data.career.cubUnlocked,true);
 assert.deepEqual(data.career.expedition,career.expedition);
 assert.deepEqual(data.career.completedTrips,career.completedTrips);
 assert.equal(data.settings?.vehicle,'africaTwin');
 assert.equal(data.settings?.soloTraffic,false);
 assert.equal(data.settings?.firstPersonTilt,data.settings?.cameraTilt);
 assert.deepEqual(data.colors,{pop:'#342133'});
 assert.deepEqual(data.dirt,{cub:.4});
 assert.ok(data.explored.includes('Camping do Lago'));
 assert.deepEqual(data.caramelos,{found:['caramelo-1'],discovered:['caramelo-3','caramelo-1']});
 assert.deepEqual(data.soloPosition,position);
 assert.equal(data.nickname,'Ana');
 assert.ok(!('job' in data.career)&&!('cooldowns' in data.career));
 storage.setItem('moto-trail-career-v2','{"money":1}');
 assert.deepEqual(repo.read(),result);
});

test('validation repairs bad fields, skips unrecognized motorcycles and removes all transient state',()=>{
 const data=validateProgress({
  career:{money:-20,owned:['unknown','cg150','cg150'],garage:{unknown:{box:true},
   cg150:{motor:120,freios:-4,pneus:'bad',km:175,color:'invalid',tyre:'invalid',prep:{suspension:'cam',bought:['cam','other']}}},
   tanks:{unknown:4,cg150:35,pop:-2},expedition:{id:'vila',next:7},
   market:{until:500,list:[{id:'invalid',vehicle:'unknown'}]},job:{id:'expired'},cooldowns:[{until:500}]},
  settings:{vehicle:'unknown',motor:14,autoTuck:'yes',firstPersonHeight:500,headlight:true},
  colors:{pop:'#123456',unknown:'#123456'},dirt:{cg150:2,pop:'bad'},explored:['Camping do Lago',1,'Camping do Lago'],
  caramelos:{found:['caramelo-2'],discovered:[false]},soloPosition:{id:'unknown',bx:1,bz:2},
  room:'room',token:'token',speed:50,cargo:{kg:2},multiplayerPosition:{x:1,z:2},
 });
 assert.equal(data.career.money,0);
 assert.deepEqual(data.career.owned,['cg150']);
 assert.equal(data.career.garage.cg150?.motor,100);
 assert.equal(data.career.garage.cg150?.freios,0);
 assert.equal(data.career.garage.cg150?.pneus,100);
 assert.equal(data.career.garage.cg150?.prep?.suspension,'original');
 assert.deepEqual(data.career.garage.cg150?.prep?.bought,['cam']);
 assert.equal(data.career.garage.cg150?.km,175);
 assert.deepEqual(data.career.tanks,{cg150:14,pop:0});
 assert.equal(data.career.expedition,undefined);
 assert.deepEqual(data.career.market?.list,[]);
 assert.equal(data.settings?.vehicle,'cg150');
 assert.equal(data.settings?.motor,1);
 assert.equal(data.settings?.autoTuck,false);
 assert.deepEqual(data.colors,{pop:'#123456'});
 assert.deepEqual(data.dirt,{cg150:1});
 assert.deepEqual(data.explored,['Camping do Lago']);
 assert.deepEqual(data.caramelos,{found:['caramelo-2'],discovered:['caramelo-2']});
 assert.equal(data.soloPosition,undefined);
 assert.deepEqual(Object.keys(data).sort(),['caramelos','career','colors','dirt','explored','settings']);
 assert.ok(!('job' in data.career)&&!('cooldowns' in data.career));
 assert.ok(!('headlight' in data.settings!));
});

test('revision and identity are stable, stale writes fail and corrupt saves recover the previous revision',()=>{
 const storage=memory(),a=new LocalProgressStore(storage),b=new LocalProgressStore(storage);
 const initial=a.read();
 const first=b.update(state=>{state.career.money=219.75},initial);
 assert.equal(first.progressId,initial.progressId);
 assert.equal(first.revision,initial.revision+1);
 assert.throws(()=>a.update(data=>{data.career.money=5},initial),SaveConflict);
 assert.equal(a.update(()=>{}).revision,first.revision);
 const second=a.update(data=>{data.explored=['Camping do Lago']},first);
 assert.equal(second.revision,first.revision+1);
 assert.equal(JSON.parse(storage.getItem(previousSaveKey)!).revision,first.revision);
 storage.setItem(progressKey,'{malformed');
 assert.deepEqual(b.read(),first);
 assert.equal(b.update(data=>{data.nickname='Ana'}).data.career.money,219.75);
 const future=JSON.stringify({...b.read(),version:100});
 storage.setItem(progressKey,future);
 assert.throws(()=>a.update(data=>{data.career.money=0}),/versão mais recente/);
 assert.equal(storage.getItem(progressKey),future);
});

test('migration failure leaves legacy data intact and retries when the backup can be stored',()=>{
 const legacy='{"money":4242,"owned":["pop"],"garage":{"pop":{"km":18}}}';
 const storage=memory({'moto-trail-career-v1':legacy});
 let fail=true;
 const repo=new LocalProgressStore({...storage,setItem(key,value){
  if(fail&&key===legacyBackupKey)throw Error('quota');
  storage.setItem(key,value);
 }});
 assert.equal(repo.read().data.career.money,4242);
 assert.equal(storage.getItem(progressKey),null);
 assert.throws(()=>repo.update(data=>{data.career.money=0}),/backup/);
 assert.equal(storage.getItem('moto-trail-career-v1'),legacy);
 fail=false;
 assert.equal(repo.read().data.career.garage.pop?.km,18);
 assert.equal(JSON.parse(storage.getItem(legacyBackupKey)!)['moto-trail-career-v1'],legacy);
});

test('a corrupt legacy section can fall back without losing independent progress',()=>{
 const legacy={
  'moto-trail-career-v2':'{broken',
  'moto-trail-career-v1':'{"money":165,"owned":["pop","cg150"]}',
  'bike-colors-v2':'not a save',
  'bike-colors-v1':'{"cg150":"#114488"}',
  'pe-na-estrada':'{"vehicle":"cg150"}',
  'moto-trail-travel-v1':'{"id":"cg150","bx":20,"bz":15,"bh":0,"x":21,"z":15,"walking":true,"speed":27,"lean":0.4}',
 };
 const storage=memory(legacy);
 const {data}=new LocalProgressStore(storage).read();
 assert.equal(data.career.money,165);
 assert.equal(data.settings?.vehicle,'cg150');
 assert.equal(data.colors.cg150,'#114488');
 assert.equal(data.soloPosition?.walking,true);
 assert.ok(!('speed' in data.soloPosition!)&&!('lean' in data.soloPosition!));
 assert.deepEqual(JSON.parse(storage.getItem(legacyBackupKey)!),legacy);
});

test('gameplay entry points share the envelope and legacy freight becomes only a one-time notice',t=>{
 const storage=memory({'moto-trail-career-v2':'{"money":42,"job":{"id":"freight","session":"room"}}'});
 const session=memory({'ride-room-v2':'{"token":"private"}'});
 for(const [name,value] of Object.entries({localStorage:storage,sessionStorage:session,window:new EventTarget()})){
  const previous=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else Reflect.deleteProperty(globalThis,name)});
 }
 const career=openCareer();
 assert.equal(career.canceledOnLoad,true);
 assert.equal(career.state.job,null);
 assert.equal(openCareer().canceledOnLoad,false);
 assert.equal(session.getItem('ride-room-v2'),'{"token":"private"}');
 const exploration=new ExplorationProgress(places);
 exploration.discover(places[0].name);
 const caramelos=new CarameloMission();
 caramelos.collect(CARAMELOS_POSITIONS[0].id);
 career.changeNow(state=>{state.money+=20});
 const {data}=new LocalProgressStore(storage).read();
 assert.equal(data.career.money,62);
 assert.deepEqual(data.explored,[places[0].name]);
 assert.deepEqual(data.caramelos.found,[CARAMELOS_POSITIONS[0].id]);
 assert.ok(!storage.getItem(progressKey)!.includes('private'));
 assert.ok(!storage.getItem(progressKey)!.includes('freight'));
});

test('an unreadable only copy is retained for recovery instead of initializing a new wallet',()=>{
 const raw='broken JSON',disk=memory({[progressKey]:raw}),store=new LocalProgressStore(disk);
 assert.throws(()=>store.read(),/preservado/);
 assert.equal(disk.getItem(progressKey),raw);
 assert.equal(disk.getItem(progressKey+'-corrupt'),raw);
 assert.throws(()=>store.update(d=>{d.career.money=0}),/preservado/);
});
