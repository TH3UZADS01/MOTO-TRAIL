import {skinToneIndex,clothingSettings,type Parts,type ColorBook} from './outfits';
import {defaultTrafficDensity,isTrafficDensity,type TrafficDensity} from './traffic-density.mjs';
import {cameraValue,type CameraPreferences} from './camera-preferences';
import {isVehicleId,type VehicleId} from './vehicles';
import {qualityPresets,type Quality} from './graphics-quality';
export type Settings=CameraPreferences & {soloTraffic:boolean;soloTrafficDensity:TrafficDensity;postureKey:string;postureButton:number;fullFace:boolean;trailHelmet:boolean;jetHelmet:boolean;stormHelmet:boolean;femaleRider:boolean;skinTone:number;parts:Parts;riderColors:ColorBook;quality:Quality;adaptiveQuality:boolean;motionBlur:boolean;ambientOcclusion:boolean;bloom:boolean;customPixelRatio:number;targetFps:30|60;motor:number;effects:number;ambient:number;vehicle:VehicleId;transmission:'manual'|'automatic';autoTuck:boolean;aeroPostureMode:'hold'|'toggle';combinedBrakes:boolean;groundRoute:boolean;autoBlip:boolean;deadzone:number;sensitivity:number;bikeMirrors:boolean;rearMirror:boolean;rearMirrorFps:10|15|20|30;rearMirrorWidth:256|512|768;carameloMapMode:'exploration'|'easy';carameloDiscoveryRadius:25|35|50};
const range=(n:unknown,fallback:number,min=0,max=1)=>typeof n==='number'&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
export function normalizeSettings(p:Partial<Settings>&{outfit?:unknown},fallbackQuality:Quality):Settings {
 const quality=p.quality && (Object.hasOwn(qualityPresets,p.quality) || p.quality==='personalizado') ? p.quality : fallbackQuality;
 const preset=qualityPresets[quality==='personalizado'?'medio':quality];
 return {
  soloTraffic:p.soloTraffic!==false,
  soloTrafficDensity:isTrafficDensity(p.soloTrafficDensity)?p.soloTrafficDensity:defaultTrafficDensity,
  postureKey:['KeyT','KeyU','KeyO'].includes(p.postureKey??'')?p.postureKey!:'KeyT',
  postureButton:[10,11,8].includes(p.postureButton??-1)?p.postureButton!:10,
  fullFace:p.fullFace===true && p.trailHelmet!==true,
  trailHelmet:p.trailHelmet===true,
  stormHelmet:p.stormHelmet===true&&p.fullFace===true&&!p.trailHelmet,
  jetHelmet:p.jetHelmet===true&&!p.trailHelmet&&!p.fullFace,
  femaleRider:p.femaleRider===true,
  skinTone:skinToneIndex(p.skinTone),
  ...clothingSettings(p.parts,p.outfit,p.femaleRider===true,p.riderColors),
  firstPersonFov:cameraValue('firstPersonFov',p.firstPersonFov),
  thirdPersonFov:cameraValue('thirdPersonFov',p.thirdPersonFov),
  firstPersonDistance:cameraValue('firstPersonDistance',p.firstPersonDistance),
  firstPersonHeight:cameraValue('firstPersonHeight',p.firstPersonHeight),
  firstPersonTilt:cameraValue('firstPersonTilt',p.firstPersonTilt??p.cameraTilt),
  cameraDistance:cameraValue('cameraDistance',p.cameraDistance),
  cameraHeight:cameraValue('cameraHeight',p.cameraHeight),
  cameraTilt:cameraValue('cameraTilt',p.cameraTilt),
  quality,
  adaptiveQuality:p.adaptiveQuality===true,
  motionBlur:p.motionBlur!==false,
  ambientOcclusion:p.ambientOcclusion!==false,
  bloom:p.bloom!==false,
  customPixelRatio:range(p.customPixelRatio,1,.5,2),
  targetFps:p.targetFps===30?30:60,
  motor:range(p.motor,.5),
  effects:range(p.effects,.5),
  ambient:range(p.ambient,.35),
  vehicle:isVehicleId(p.vehicle)?p.vehicle:'pop',
  transmission:p.transmission==='manual'?'manual':'automatic',
  autoBlip:typeof p.autoBlip==='boolean'?p.autoBlip:true,
  autoTuck:typeof p.autoTuck==='boolean'?p.autoTuck:false,
  aeroPostureMode:p.aeroPostureMode==='toggle'?'toggle':'hold',
  combinedBrakes:typeof p.combinedBrakes==='boolean'?p.combinedBrakes:false,
  groundRoute:p.groundRoute===true,
  deadzone:range(p.deadzone,.14,.05,.4),
  sensitivity:range(p.sensitivity,1,.5,1.8),
  bikeMirrors:typeof p.bikeMirrors==='boolean'?p.bikeMirrors:true,
  rearMirror:typeof p.rearMirror==='boolean'?p.rearMirror:true,
  rearMirrorFps:[10,15,20,30].includes(p.rearMirrorFps||0)?p.rearMirrorFps as Settings['rearMirrorFps']:preset.mirrorFps,
  rearMirrorWidth:[256,512,768].includes(p.rearMirrorWidth||0)?p.rearMirrorWidth as Settings['rearMirrorWidth']:preset.mirrorWidth,
  carameloMapMode:p.carameloMapMode==='easy'?'easy':'exploration',
  carameloDiscoveryRadius:[25,35,50].includes(p.carameloDiscoveryRadius||0)?p.carameloDiscoveryRadius as Settings['carameloDiscoveryRadius']:35,
 };
}
