import {initialQuality} from './graphics-quality';
import {normalizeSettings,type Settings} from './settings';
import {localProgress} from './save-store';

export type {Settings} from './settings';
export function load():Settings {
 const quality=typeof window==='undefined'?'medio':initialQuality(window.innerWidth,window.innerHeight,window.devicePixelRatio||1,navigator.hardwareConcurrency||4,(navigator as Navigator&{deviceMemory?:number}).deviceMemory);
 return normalizeSettings(localProgress().read().data.settings??{},quality);
}
export function save(settings:Settings){
 try{localProgress().update(data=>{data.settings=settings})}catch{}
}
