export type TrafficDensity='low'|'medium'|'high';
export const trafficDensities:Record<TrafficDensity,{label:string;regionLimit:number}>;
export const defaultTrafficDensity:TrafficDensity;
export const maxRoomTraffic:number;
export function isTrafficDensity(value:unknown):value is TrafficDensity;
