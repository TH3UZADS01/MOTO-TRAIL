export const TRUCK_TYPE:3;
export function isPatrol(id:number,type:number):boolean;
export const TRUCK_PAINTS:readonly number[];
type TrafficShape={w:number;l:number;bw:number;bl:number;height:number;frontAxle:number;rearAxle:number};
export const TRAFFIC_CAR:TrafficShape;
export const TRAFFIC_TRUCK:TrafficShape;
export function trafficShape(type?:number):TrafficShape;
