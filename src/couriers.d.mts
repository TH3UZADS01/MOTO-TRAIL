import type {BikeStyle} from './bike-style';
import type {VehicleId} from './vehicles';
export type Courier=BikeStyle&{bike:VehicleId;name:string;vest:string;color?:string};
export function validCourier(v:unknown,validVehicle:(id:string)=>boolean):v is Courier;
export function crossing(state:{near:boolean},distance:number,speed:number):boolean;
export function dressTraffic(packet:{cars:number[][];couriers?:{id:number;rider:Courier}[]},players:{id:string;state:{x:number;z:number};couriers?:Courier[]}[],slots:Map<string,number>):void;
