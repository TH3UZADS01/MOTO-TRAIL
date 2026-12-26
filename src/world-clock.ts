// The calendar stores elapsed play milliseconds from midnight. The shared
// world clock instead starts at 17:00. Both use the same sunrise and sunset.
import {daylightMs,nightMs,dayMs,startTime} from './world-time.mjs';
export {startHour,startTime,dayMs} from './world-time.mjs';
const sunrise=nightMs/2,sunset=sunrise+daylightMs;
const dayHour=daylightMs/12,nightHour=nightMs/12;

export function hourOfDay(time:number){
 const t=((time%dayMs)+dayMs)%dayMs;
 if(t<sunrise)return t/nightHour;
 if(t<sunset)return 6+(t-sunrise)/dayHour;
 return 18+(t-sunset)/nightHour;
}

// Hours above 24 carry into the following date, including during sleep.
export function timeOfDay(hour:number){
 const days=Math.floor(hour/24),h=hour-days*24;
 const phase=h<6?h*nightHour:h<18?sunrise+(h-6)*dayHour:sunset+(h-18)*nightHour;
 return days*dayMs+phase;
}
export function worldTimeAt(hour:number){return (timeOfDay(hour)-startTime+dayMs)%dayMs}
