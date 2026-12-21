import type {VehicleId} from './vehicles';

export const oilTypes=['mineral','semissintetico','sintetico'] as const;
export type OilType=typeof oilTypes[number];
export const services=['oilChange','oilTopUp','leakRepair','plugClean','plugReplace','batteryCharge','batteryReplace'] as const;
export type Service={kind:typeof services[number];day:number;km:number;oilType?:OilType|'2t'};
export const historyLimit=16;

// Levels, wear, charge and health are percentages. On the Caloi, oilLevel
// measures the 2T reservoir and neither oil age nor a 4T grade applies.
export type Maintenance={
 oilKm:number;oilLevel:number;oilType:OilType|'2t';leak:boolean;
 plugWear:number;plugCleanings:number;batteryCharge:number;batteryHealth:number;
 history:Service[];
};
export type Parts=Partial<Record<`kit-${OilType}`|OilType|'2t'|'plug'|'battery',number>>;
export type PartsStock=Partial<Record<VehicleId,Parts>>;

// Sparse migration: absent data means freshly serviced, regardless of odometer.
// Never write defaults just by reading an old garage or a cloud snapshot.
export function maintenanceFor(id:VehicleId,gear?:{maintenance?:Maintenance}):Maintenance {
 return gear?.maintenance??{
  oilKm:0,oilLevel:100,oilType:id==='caloi'?'2t':'semissintetico',leak:false,
  plugWear:0,plugCleanings:0,batteryCharge:100,batteryHealth:100,history:[],
 };
}
