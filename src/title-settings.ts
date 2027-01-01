import {prepareCloudProfile,mountCloudMenu} from './cloud-menu';
import {helmetId,selectHelmet} from './outfits';
import {localProgress} from './save-store';
import {load,save,type Settings} from './persistence';
import {cameraControls,cameraControlNames,cameraValue,firstPersonControls,loadBikeCameraPreferences,saveBikeCameraPreferences,type FirstPersonControl} from './camera-preferences';
import {qualityPresets} from './graphics-quality';
import {bindAudioSettings} from './audio-settings';
import {isTrafficDensity} from './traffic-density.mjs';

const el=(id:string)=>document.getElementById(id)!;
const field=(id:string)=>el(id) as HTMLInputElement;

// Only preferences are editable before a ride. No scene, career or simulation is required.
export async function prepareTitle(){
 await prepareCloudProfile();
 const settings=load();
 const cloud=mountCloudMenu(()=>'',()=>{});
 if(!field('nickname').value)field('nickname').value=localProgress().read().data.nickname??'';
 const panel=el('panel');
 panel.classList.add('before-ride');
 el('home').onclick=()=>panel.classList.add('hidden');
 el('home').textContent='Voltar ao menu';
 el('pet-active').closest('label')!.hidden=true;
 const traffic=['intro-traffic','solo-traffic'].map(field);
 for(const choice of traffic){
  choice.value=settings.soloTraffic?settings.soloTrafficDensity:'off';
  choice.onchange=()=>{
   settings.soloTraffic=isTrafficDensity(choice.value);
   if(isTrafficDensity(choice.value))settings.soloTrafficDensity=choice.value;
   traffic.forEach(other=>other.value=choice.value);
   save(settings);
  };
 }
 bindAudioSettings(settings,()=>save(settings));
 const controls:Partial<Record<keyof Settings,string>>={
  quality:'quality',adaptiveQuality:'adaptive-quality',motionBlur:'motion-blur',ambientOcclusion:'ambient-occlusion',bloom:'bloom',targetFps:'target-fps',customPixelRatio:'custom-pixel-ratio',
  bikeMirrors:'bike-mirrors-enabled',rearMirror:'rear-mirror-enabled',rearMirrorFps:'rear-mirror-fps',rearMirrorWidth:'rear-mirror-resolution',
  sensitivity:'sensitivity',deadzone:'deadzone',postureKey:'posture-key',postureButton:'posture-button',
  aeroPostureMode:'aero-posture-mode',transmission:'transmission',combinedBrakes:'combined-brakes',
  autoBlip:'auto-blip',autoTuck:'auto-tuck',
  carameloMapMode:'caramelo-map-mode',carameloDiscoveryRadius:'caramelo-discovery-radius',groundRoute:'ground-route',
 };
 function labels(){
  el('transmission-controls').textContent=settings.transmission==='manual'?'Manual · PageUp e PageDown para trocar de marcha.':'Automático · trocas gerenciadas pelo motor.';
  for(const key of ['posture-button','posture-key']){
   const select=el(key) as HTMLSelectElement;
   el('command-'+key).textContent=select.selectedOptions[0].textContent;
  }
  el('command-starter-button').textContent=settings.postureButton===8?'L3':'Voltar / View';
  el('command-drift-button').textContent=settings.postureButton===11?'L3':'R3';
 }
 for(const key of Object.keys(controls) as (keyof Settings)[]){
  const input=field(controls[key]!);
  const kind=typeof settings[key];
  if(kind==='boolean')input.checked=!!settings[key];else input.value=String(settings[key]);
  input.onchange=()=>{
   Object.assign(settings,{[key]:kind==='boolean'?input.checked:kind==='number'?Number(input.value):input.value});
   if(key==='customPixelRatio')field('quality').value=settings.quality='personalizado';
   if(key==='quality'&&settings.quality!=='personalizado'){
    const preset=qualityPresets[settings.quality];
    field('rear-mirror-fps').value=String(settings.rearMirrorFps=preset.mirrorFps);
    field('rear-mirror-resolution').value=String(settings.rearMirrorWidth=preset.mirrorWidth);
   }
   labels();save(settings);
  };
 }
 labels();
 const mode=field('camera-mode');
 mode.onchange=()=>{
  el('camera-first-options').hidden=mode.value!=='first';
  el('camera-third-options').hidden=mode.value==='first';
 };
 const bikeCameraPreferences=loadBikeCameraPreferences();
 const isFirstPersonControl=(key:string):key is FirstPersonControl=>(firstPersonControls as readonly string[]).includes(key);
 const cameraSettingValue=(key:(typeof cameraControlNames)[number])=>isFirstPersonControl(key)?bikeCameraPreferences[settings.vehicle]?.[key]??settings[key]:settings[key];
 for(const key of cameraControlNames){
  field(key).oninput=()=>{
   const value=cameraValue(key,Number(field(key).value));
   if(isFirstPersonControl(key)){
    bikeCameraPreferences[settings.vehicle]={...bikeCameraPreferences[settings.vehicle],[key]:value};
    saveBikeCameraPreferences(bikeCameraPreferences);
   }else settings[key]=value;
   el(key+'-value').textContent=value+cameraControls[key].unit;
  };
  field(key).onchange=()=>save(settings);
 }
 function cameraValues(){
  for(const key of cameraControlNames){
   const value=cameraSettingValue(key);
   field(key).value=String(value);
   el(key+'-value').textContent=value+cameraControls[key].unit;
  }
 }
 cameraValues();
 el('camera-reset').onclick=()=>{
  delete bikeCameraPreferences[settings.vehicle];
  saveBikeCameraPreferences(bikeCameraPreferences);
  for(const key of cameraControlNames)if(!isFirstPersonControl(key))settings[key]=cameraControls[key].initial;
  cameraValues();save(settings);
 }; 
 let disposed=false,preview:Promise<void>|undefined,release:(()=>void)|undefined;
 async function outfit(){
  const [{WebGLRenderer},{mountOutfitMenu}]=await Promise.all([import('three'),import('./outfit-menu')]);
  if(disposed)return;
  const renderer=new WebGLRenderer();
  const draw=mountOutfitMenu(renderer,settings,()=>save(settings));
  release=()=>{draw.dispose();renderer.dispose();renderer.forceContextLoss()};
  const rider=field('rider-pause'),helmet=field('helmet-pause');
  rider.value=settings.femaleRider?'female':'male';
  helmet.value=helmetId(settings);
  rider.onchange=helmet.onchange=()=>{
   settings.femaleRider=rider.value==='female';
   if(!settings.femaleRider&&settings.parts.pants==='curto')settings.parts.pants='cria';
   selectHelmet(settings,helmet.value);
   draw();save(settings);
  };
  draw();
 }
 el('settings-tab-other').addEventListener('click',()=>{
  preview??=outfit().catch(()=>{
   preview=undefined;
   el('outfit-turn').textContent='Não foi possível abrir a prévia 3D.';
  });
 });
 return {cloud,firstPerson:()=>mode.value==='first',
  open(character:boolean){
   panel.classList.remove('hidden');
   const tab=el(character?'settings-tab-other':'settings-tab-graphics');
   tab.click();tab.focus();
  },
  dispose(){disposed=true;release?.();cloud.stopGift?.();cloud.dialog.remove()},
 };
}
