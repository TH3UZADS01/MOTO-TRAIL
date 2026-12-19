import type {Sound} from './audio';
import type {Settings} from './settings';

const channels={motor:'volume',effects:'effects',ambient:'ambience'} as const;
type Channel=keyof typeof channels;

export function bindAudioSettings(
 settings:Pick<Settings,Channel>,
 persist:()=>void,
 sound?:Pick<Sound,typeof channels[Channel]>,
){
 for(const key of Object.keys(channels) as Channel[]){
  const slider=document.getElementById(key) as HTMLInputElement;
  const channel=channels[key];
  slider.value=String(settings[key]);
  if(sound)sound[channel]=settings[key];
  const update=()=>{
   settings[key]=slider.valueAsNumber;
   if(sound)sound[channel]=settings[key];
  };
  slider.oninput=update;
  slider.onchange=()=>{
   if(settings[key]!==slider.valueAsNumber)update();
   persist();
  };
 }
}
