// finance.dateOf(0) is 1 January 2026, a Thursday.
export const isMotocrossSunday=day=>Number.isSafeInteger(day)&&day>=0&&day%7===3;
export const latestMotocrossSunday=day=>day-(day+4)%7;
export const entryFee=50;
export const minimumLapMs=95_000;
export const maximumLapMs=1_200_000;
export const validLapTime=ms=>Number.isInteger(ms)&&ms>=minimumLapMs&&ms<=maximumLapMs;
export const prizeFor=rank=>[800,400,200][rank-1]??50;
const names=['Caio Barreto','Luana Reis','Davi Santana','Bia Marques','Pedro Nunes','Rafaela Lima'];
const baseSeconds=[174,186,197,209,222,238];

export function sundayRiders(day){
 return names.map((name,index)=>{
  const jitter=((day*37+index*173+day%19*index*43)%601)-300;
  return {id:'npc:'+index,name,ms:baseSeconds[index]*1000+jitter*10};
 });
}

export function leaderboard(day,riders=[]){
 return [...sundayRiders(day),...riders.filter(rider=>validLapTime(rider.ms))]
  .sort((left,right)=>left.ms-right.ms||(left.id<right.id?-1:left.id>right.id?1:0));
}
