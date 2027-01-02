// Wire limits in m/s, including extra-long final drives. Older servers
// disconnect on the first sample above their original per-model limit.
export const speedVersion=3;
export function reverseLimit(id,version=speedVersion){
 return id==='saveiro'&&version>=3?5:1.3;
}
export function roomSpeedLimit(id,version=speedVersion){
 switch(id){
  case 'gsx750':return 90;
  case 'saveiro':case 'tiger660':case 'tiger800':case 'xj6':case 'r1200gs':case 'africaTwin':return 75;
  case 'twister':case 'harley':return 57;
  case 'xt660r':case 'yz450f':case 'crf450r':case 'ktm450':return version>=2?56:51;
  case 'r15':case 'sahara':return 51;
  case 'cg150':return version>=2?45:40;
  default:return 38;
 }
}
