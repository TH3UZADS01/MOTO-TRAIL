import {isMotocrossSunday,latestMotocrossSunday,leaderboard,validLapTime} from '../src/motocross-results.mjs';
import {sharedDay} from '../src/world-time.mjs';

const validKey=key=>typeof key==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key);
const roundId=(room,day)=>room+':'+day;

export function roomMotocross(saved=[]){
 const rounds=new Map(saved);
 function board(round){
  return leaderboard(round.day,Object.values(round.riders).filter(r=>r.ms)
   .map(({id,name,ms})=>({id,name,ms})));
 }
 function snapshot(room,now){
  const day=sharedDay(now),round=rounds.get(roundId(room.instance,day));
  const last=latestMotocrossSunday(day);
  const previous=last<day?rounds.get(roundId(room.instance,last)):undefined;
  const winner=previous&&board(previous)[0];
  const list=round?board(round).filter(r=>!r.id.startsWith('npc:')):[];
  return {day,list,winner:winner&&{day:last,name:winner.name,ms:winner.ms}};
 }
 function enter(room,member,key,now,user){
  const day=sharedDay(now);
  if(!isMotocrossSunday(day)||!validKey(key))return false;
  const roundKey=roundId(room.instance,day);
  const round=rounds.get(roundKey)??{day,riders:{}};
  if(member.mx?.day===day&&member.mx.key!==key)return false;
  const rider=round.riders[key];
  if(!rider&&Object.keys(round.riders).length>=16)return false;
  if(rider&&(rider.user!==user||room.members.has(rider.member)&&rider.member!==member.id))return false;
  round.riders[key]={...(rider??{name:member.name,at:now,user}),id:'rider:'+member.id,member:member.id};
  rounds.set(roundKey,round);
  member.mx={day,key};
  return true;
 }
 function lap(room,member,ms,now){
  if(!validLapTime(ms)||member.mx?.day!==sharedDay(now))return false;
  const rider=rounds.get(roundId(room.instance,member.mx.day))?.riders[member.mx.key];
  if(!rider||rider.member!==member.id||ms>now-rider.at+1000||ms>=(rider.ms??Infinity))return false;
  rider.ms=ms;
  return true;
 }
 function result(room,day,key,now){
  if(typeof room!=='string'||!/^[\da-f]{32}$/i.test(room)||!isMotocrossSunday(day)||!validKey(key)||day>=sharedDay(now))return;
  const round=rounds.get(roundId(room,day)),rider=round?.riders[key];
  if(!round||!rider)return;
  const list=board(round);
  return {user:rider.user,rank:list.findIndex(row=>row.id===rider.id)+1,winner:{day,name:list[0].name,ms:list[0].ms},ms:rider.ms};
 }
 return {snapshot,enter,lap,result,persist:()=>[...rounds]};
}
