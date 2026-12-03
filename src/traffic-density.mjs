export const trafficDensities={
  low:{label:'Baixa',regionLimit:3},
  medium:{label:'Média',regionLimit:6},
  high:{label:'Alta',regionLimit:10},
};
export const defaultTrafficDensity='medium';
// Four riders can occupy four different regions of the same room.
export const maxRoomTraffic=4*trafficDensities.high.regionLimit;
export const isTrafficDensity=value=>typeof value==='string'&&Object.hasOwn(trafficDensities,value);
