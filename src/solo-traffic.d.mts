import type {TrafficView} from './traffic-view';
import type {Ride} from './riding';
import type {RoadNotice} from './road-events';
export interface SoloTraffic {
  clock:number;
  update(dt:number,view:TrafficView,player:{x:number;y:number;z:number},ride:Ride,riding:boolean,highBeam?:boolean,closures?:readonly RoadNotice[],couriers?:readonly import('./couriers.mjs').Delivery[]):void;
}
export function loadSoloTraffic(signal:AbortSignal,density?:import('./traffic-density.mjs').TrafficDensity):Promise<SoloTraffic>;
