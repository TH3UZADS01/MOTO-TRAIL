import type {Career} from './career';
import type {ExplorationProgress} from './exploration';
import type {Destination} from './navigation';
import {chargeTransport} from './finance';
import type {MapPoint} from './navigation';
import {blocked,overlapsHeight,type Obstacle} from './obstacle';
import {deepWater,groundOnRoute,nearestTravelRoute} from './terrain';

export const travelRate=8;
export function requireTravelDestination(progress:ExplorationProgress,site:Destination){
 if(!progress.known(site))throw Error('Descubra o destino antes de viajar.');
}
export function travelFare(metres:number){
 if(!Number.isFinite(metres)||metres<=0)throw Error('Percurso inválido.');
 // Transport receipts are whole reais, with two or three digits.
 return Math.max(10,Math.min(999,Math.ceil(metres*travelRate/1000)));
}

export function travelBlock(s:Career,now=Date.now()){
 if(s.job)return 'Conclua ou cancele o frete ou trabalho antes de viajar.';
 if(s.expedition&&!s.expedition.paused)return 'Pause a expedição antes de viajar.';
 const seconds=Math.ceil(((s.finance?.parking?.receipt?.fastTravelUntil??0)-now)/1000);
 if(seconds>0)return 'Próxima viagem em '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

export function payTravel(s:Career,metres:number,now=Date.now()){
 const reason=travelBlock(s,now);
 if(reason)throw Error(reason);
 chargeTransport(s,{key:crypto.randomUUID(),amount:travelFare(metres)});
 s.finance!.parking!.receipt!.fastTravelUntil=now+300_000;
}

// Use the road next to the marker, never a shop interior or a private garage.
export function travelArrival(site:MapPoint,hits:readonly Obstacle[]){
 const road=nearestTravelRoute(site.x,site.z,site.y,220);
 if(road.distance>=220)throw Error('Destino distante da estrada.');
 const {track,index}=road,a=track.points[index],b=track.points[index+1];
 const angle=Math.atan2(b.x-a.x,b.z-a.z),sin=Math.sin(angle),cos=Math.cos(angle);
 const offset=Math.max(0,track.width/2-1.15);
 const side=(site.x-road.x)*cos-(site.z-road.z)*sin>=0?1:-1;
 for(const sign of [side,-side])for(const along of [0,4,-4,8,-8]){
  const x=road.x+sign*offset*cos+along*sin,z=road.z-sign*offset*sin+along*cos;
  const y=groundOnRoute(x,z,track.id);
  if(deepWater(x,z)||nearestTravelRoute(x,z,y,12).distance>track.width/2)continue;
  if(hits.some(o=>overlapsHeight(o,y,y+2)&&blocked(o,x,z,1.1)))continue;
  return {x,z,y,heading:angle+(sign>0?Math.PI:0)};
 }
 throw Error('Chegada bloqueada. Escolha outro ponto na estrada.');
}
