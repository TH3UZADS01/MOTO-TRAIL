import type {BikeStyle} from './bike-style';
import type {VehicleId} from './vehicles';
export type Courier=BikeStyle&{bike:VehicleId;name:string;vest:string;color?:string};
export function validCourier(v:unknown,validVehicle:(id:string)=>boolean):v is Courier;
export function crossing(state:{near:boolean},distance:number,speed:number):boolean;
export type Delivery={id:string;rider:Courier;x:number;y:number;z:number;heading:number;speed:number};
export function validDelivery(v:unknown,validVehicle:(id:string)=>boolean):v is Delivery;
export function courierTraffic(delivery:Delivery,owner?:string):Delivery&{vehicleId:VehicleId;trafficPlayerId:string};
export function shareDeliveries(packet:{deliveries?:{owner:string;delivery:Delivery}[]},players:{id:string;couriers?:Delivery[]}[]):void;
