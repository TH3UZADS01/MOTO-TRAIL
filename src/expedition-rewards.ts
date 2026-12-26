import type {Career} from './career';
import type {VehicleId} from './vehicles';

export const jacketTrip='vila';
export const harleyTrip='travessia';
export const harleyUnlockHint='Conclua a expedição Travessia do Horizonte para desbloquear';
export const jacketUnlockHint='Conclua a expedição Passeio da vila para desbloquear';

export function canBuyExpeditionBike(career:Pick<Career,'owned'|'completedTrips'>,id:VehicleId){
 return id!=='harley'||career.owned.includes(id)||career.completedTrips?.includes(harleyTrip)===true;
}

export function hasExpeditionJacket(career:Pick<Career,'completedTrips'>){
 return career.completedTrips?.includes(jacketTrip)===true;
}
