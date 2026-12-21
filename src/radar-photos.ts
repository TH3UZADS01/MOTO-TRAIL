// Radar fine photos live in the browser, keyed by ticket time, so the
// career save and cloud document never carry image data.
const KEY='moto-trail-radar-photos';
function read():Record<string,string>{
 try{const value=JSON.parse(localStorage.getItem(KEY)??'{}');return value&&typeof value==='object'?value:{}}catch{return{}}
}
export function saveRadarPhoto(time:number,dataUrl:string){
 try{
  const photos=read();photos[time]=dataUrl;
  for(const key of Object.keys(photos).sort((a,b)=>Number(b)-Number(a)).slice(20))delete photos[key];
  localStorage.setItem(KEY,JSON.stringify(photos));
 }catch{}
}
export function radarPhoto(time:number):string|undefined{
 const value=read()[time];
 return typeof value==='string'&&value.startsWith('data:image/')?value:undefined;
}
