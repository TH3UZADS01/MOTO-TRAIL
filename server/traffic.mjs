import {readFileSync} from 'node:fs';
import {buildTrafficRoute, TrafficSimulation} from './traffic-core.mjs';

let route;
export class RoomTraffic extends TrafficSimulation {
  constructor(limit,options){
    route ??= buildTrafficRoute(JSON.parse(readFileSync(new URL('./traffic-lanes.json',import.meta.url),'utf8')));
    super(route,limit,options);
  }
}
