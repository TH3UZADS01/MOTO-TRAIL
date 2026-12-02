import type {TrafficView} from './traffic-view';
import type {Ride} from './riding';
export interface SoloTraffic {
  clock:number;
  update(dt:number,view:TrafficView,player:{x:number;z:number},ride:Ride,riding:boolean,highBeam?:boolean):void;
}
export function loadSoloTraffic(signal:AbortSignal):Promise<SoloTraffic>;
