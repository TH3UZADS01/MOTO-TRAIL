import type {Career} from './career';
import {purchase} from './career';
import {sharedDay} from './world-time.mjs';
import {entryFee,isMotocrossSunday,leaderboard,prizeFor,validLapTime,type MotocrossTiming} from './motocross-results.mjs';

export type RaceEntry={day:number;room?:string;key?:string;ms?:number};
export type RaceWinner={day:number;name:string;ms:number};
export type MotocrossProgress={soloDay?:number;onlineDay?:number;entry?:RaceEntry;trophy?:true;winner?:RaceWinner};
export type RaceRow={id:string;name:string;ms:number};
export type RoomTimes={day:number;list:RaceRow[];winner?:RaceWinner};
export type RaceResult={rank:number;winner:RaceWinner};

export const roomRaceDay=sharedDay;
const safeDay=(day:unknown):day is number=>typeof day==='number'&&day<99_000_000&&isMotocrossSunday(day);
const id=(value:unknown):value is string=>typeof value==='string'&&/^[\da-f]{32}$/i.test(value);
const key=(value:unknown):value is string=>typeof value==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);

export function readRaceWinner(value:unknown):RaceWinner|undefined{
 const winner=value as RaceWinner;
 if(winner&&safeDay(winner.day)&&validLapTime(winner.ms)&&typeof winner.name==='string'&&winner.name.trim()&&winner.name.length<=24)
  return {day:winner.day,name:winner.name,ms:winner.ms};
}

export function readMotocross(value:unknown):MotocrossProgress|undefined{
 const saved=value as MotocrossProgress;
 if(!saved||typeof saved!=='object')return;
 const progress:MotocrossProgress={};
 if(safeDay(saved.soloDay))progress.soloDay=saved.soloDay;
 if(safeDay(saved.onlineDay))progress.onlineDay=saved.onlineDay;
 if(saved.trophy===true)progress.trophy=true;
 const winner=readRaceWinner(saved.winner);
 if(winner&&winner.day===progress.soloDay)progress.winner=winner;
 const entry=saved.entry;
 if(entry&&safeDay(entry.day)){
  const solo=entry.room===undefined&&entry.key===undefined&&entry.day===progress.soloDay;
  const online=id(entry.room)&&key(entry.key)&&entry.day===progress.onlineDay;
  if(solo||online){
   progress.entry={day:entry.day,...(online?{room:entry.room,key:entry.key}:{})};
   if(validLapTime(entry.ms))progress.entry.ms=entry.ms;
  }
 }
 if(Object.keys(progress).length)return progress;
}

export function raceFee(progress:MotocrossProgress|undefined){
 return progress?.soloDay===undefined&&progress?.onlineDay===undefined?0:entryFee;
}

export function enterMotocross(career:Career,entry:RaceEntry){
 const previous=career.motocross;
 if(previous?.entry||!safeDay(entry.day))throw Error('Inscrição indisponível.');
 const field=entry.room?'onlineDay':'soloDay';
 if(entry.day<=(previous?.[field]??-1))throw Error('Você já correu neste domingo.');
 purchase(career,raceFee(previous),()=>{
  const progress:MotocrossProgress={...previous,[field]:entry.day,entry};
  if(field==='soloDay')delete progress.winner;
  career.motocross=progress;
 });
}

export function recordMotocrossLap(career:Career,entry:RaceEntry,ms:number){
 const current=career.motocross?.entry;
 if(!current||current.day!==entry.day||current.room!==entry.room||current.key!==entry.key||
   !validLapTime(ms)||ms>=(current.ms??Infinity))return false;
 current.ms=ms;
 return true;
}

export function soloRaceResult(entry:RaceEntry,timing?:MotocrossTiming):RaceResult{
 const id='rider:local',list=leaderboard(entry.day,entry.ms?[{id,name:'Você',ms:entry.ms}]:[],timing);
 return {rank:list.findIndex(row=>row.id===id)+1,winner:{day:entry.day,name:list[0].name,ms:list[0].ms}};
}

export function finishMotocross(career:Career,entry:RaceEntry,result:RaceResult){
 const progress=career.motocross,current=progress?.entry;
 if(!current||!progress||current.key!==entry.key||current.room!==entry.room||current.day!==result.winner.day)return 0;
 if(!current.room)progress.winner=result.winner;
 delete progress.entry;
 if(result.rank===0||!validLapTime(current.ms))return 0;
 if(result.rank===1)progress.trophy=true;
 const prize=prizeFor(result.rank);
 career.money+=prize;
 return prize;
}
