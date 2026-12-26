export const startHour=17;
export const daylightMs=40*60_000;
export const nightMs=20*60_000;
export const dayMs=daylightMs+nightMs;
export const startTime=nightMs/2+(startHour-6)*daylightMs/12;
export const sharedDay=now=>Math.floor((now+startTime)/dayMs);
