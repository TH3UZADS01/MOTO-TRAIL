import {dressTraffic} from './couriers.mjs';
import {TrafficSimulation,buildTrafficRoute} from '../server/traffic-core.mjs';
import {TrafficContacts} from '../server/traffic-contacts.mjs';
import {defaultTrafficDensity,trafficDensities} from './traffic-density.mjs';

export async function loadSoloTraffic(signal,density){
  const response=await fetch(new URL('../server/traffic-lanes.json',import.meta.url),{signal});
  if(!response.ok)throw Error('Falha ao carregar as faixas');
  const data=await response.json();
  if(signal.aborted)throw new DOMException("Aborted","AbortError");
  return new SoloTraffic(buildTrafficRoute(data),density);
}

export class SoloTraffic {
  slots=new Map();
  clock=1000;
  contacts=new TrafficContacts();
  previous;
  lastContactClock=0;
  constructor(route,density=defaultTrafficDensity){
    const {regionLimit}=trafficDensities[density];
    // Leave room for cars that have just left the player's spawn region.
    this.simulation=new TrafficSimulation(route,2*regionLimit,{regionLimit});
  }
  update(dt,view,player,ride,riding,highBeam=false,closures=[],couriers){
    this.clock+=dt*1000;
    const state={highBeam,patrolId:view.responding,x:ride.x,y:ride.y,z:ride.z,speed:ride.speed,heading:ride.heading,
      lean:ride.lean,wheelie:ride.wheelie,vehicleId:ride.spec.id,fallen:ride.fallen,walker:riding?undefined:player};
    if(this.clock-this.simulation.last>=100){
      this.simulation.step([player],this.clock,ride.heading,[state],closures);
      this.contacts.record(this.simulation.cars,this.clock);
      const packet=this.simulation.packet();
      if(couriers?.length)dressTraffic(packet,[{id:'solo',state:player,couriers}],this.slots);
      view.receive(packet);
    }
    const hit=this.contacts.detect(this.previous,state,this.lastContactClock,this.clock);
    if(hit){
      const speed=Math.max(-1.3,Math.min(Math.max(0,state.speed),hit.vx*Math.sin(state.heading)+hit.vz*Math.cos(state.heading)));
      ride.applyTrafficImpact({...hit,speed});
      Object.assign(state,{x:ride.x,z:ride.z,speed:ride.speed,fallen:ride.fallen});
    }
    this.previous=state;this.lastContactClock=this.clock;
  }
}
