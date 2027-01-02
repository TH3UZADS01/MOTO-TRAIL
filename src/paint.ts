import type {VehicleId} from './vehicles';
import type {createBike} from './vehicle-models';
import {validColor} from './save-schema';
import {localProgress} from './save-store';
export const PALETTE=['#234c91','#b72d32','#eebf29','#e5e5db','#242932','#41836b','#df793b','#864e9d'];
export const DEFAULT_COLORS:Record<VehicleId,string>={gsx750:'#bb2430',twister:'#b51f26',xt660r:'#0a59d9',saveiro:'#c21a20',tiger660:'#65ab28',tiger800:'#fff8f8',africaTwin:'#f1f0ec',r1200gs:'#c7c9cb',pop:'#d92b20',cub:'#c71923',urban:'#bb2634',caloi:'#edb721',cg150:'#242932',biz:'#f3f2ed',r15:'#2045c7',xj6:'#f1f1ef',harley:'#d91b46',yz450f:'#202bdc',crf450r:'#e31922',ktm450:'#ff6600',sahara:'#c91e2c'};
export {validColor};
export function loadColors(){return {...DEFAULT_COLORS,...localProgress().read().data.colors}}
export function saveColors(colors:Record<VehicleId,string>){try{localProgress().update(data=>{data.colors=colors})}catch{}}
export function applyBikeColor(bike:ReturnType<typeof createBike>,color:string){if(!validColor(color))return;for(const material of bike.paintMaterials)material.color.set(color)}
