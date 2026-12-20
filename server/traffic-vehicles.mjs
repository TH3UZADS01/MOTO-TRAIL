export const TRUCK_TYPE=3;
// Keep three of the old five patrol slots in each block of 25 traffic IDs.
export function isPatrol(id,type){
 const slot=id%25;
 return type!==TRUCK_TYPE&&(slot===1||slot===11||slot===16);
}
export const TRUCK_PAINTS=[0xeeeade,0x8c2e2e,0x264971,0x325e49,0xd79538,0x6e7a84,0x267c76,0x8e593f];
export const TRAFFIC_CAR={w:.875,l:2,bw:.12,bl:.20,height:1.2,frontAxle:1.28,rearAxle:1.28};
export const TRAFFIC_TRUCK={w:1.17,l:3.7,bw:.08,bl:.16,height:3.21,frontAxle:2.50,rearAxle:1.66};
export const trafficShape=type=>type===TRUCK_TYPE?TRAFFIC_TRUCK:TRAFFIC_CAR;
