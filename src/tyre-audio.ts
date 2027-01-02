import type {Ride} from './riding';
import type {WheelContact} from './traction';

export type TyreState=Pick<Ride,'speed'|'frontContact'|'rearContact'|'frontBrakeSlip'|'burnoutSpeed'|'drift'|'fallen'>&Partial<Pick<Ride,'frontWheelSpeed'|'rearWheelSpeed'>>&{spec?:Pick<Ride['spec'],'id'>};
const files={roll:'gravel.mp3',dirt:'braking-on-gravel.mp3',slide:'slide.wav'};
type Track=keyof typeof files;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const loose=(w:WheelContact)=>w.surface==='terra'||w.surface==='grama'||w.surface==='cascalho'||w.surface==='areia'||w.surface==='lama';

export function wheelSpin(speed:number,wheelSpeed?:number){
 return Math.max(0,Math.abs(wheelSpeed??speed)-Math.abs(speed)*1.08-.5);
}

export function tyreMix(ride?:TyreState){
 const mix={roll:0,dirt:0,slide:0};
 if(!ride||ride.fallen)return mix;
 const speed=Math.abs(ride.speed);
 for(const wheel of [ride.frontContact,ride.rearContact]){
  if(wheel.normalLoad<=0)continue;
  const rear=wheel===ride.rearContact;
  const driven=ride.spec?.id==='saveiro'?!rear:rear;
  const spin=driven?Math.max(ride.burnoutSpeed,wheelSpin(speed,rear?ride.rearWheelSpeed:ride.frontWheelSpeed)):0;
  const lock=rear?(ride.drift.active?1:0):ride.frontBrakeSlip;
  const slip=Math.max(Math.abs(wheel.slipRatio),Math.abs(wheel.lateralSlip),lock);
  const skid=Math.max(clamp(spin/7),clamp((slip-.16)/.48)*clamp((speed-.6)/4));
  if(loose(wheel)){
   mix.roll+=.5*clamp((speed-.25)/3)*(.42+.58*clamp(speed/17))*(1-.85*skid);
   mix.dirt=Math.max(mix.dirt,skid);
  }else if(wheel.surface==='asfalto')mix.slide=Math.max(mix.slide,skid);
 }
 return mix;
}

// Blend the end into the beginning once at decode time. Loop past the
// overlapping intro so even the short gravel skid has a continuous seam.
function loopPoints(buffer:AudioBuffer,key:Track){
 const end=Math.floor(buffer.sampleRate*(key==='slide'?buffer.duration*.85:buffer.duration));
 const n=Math.floor(Math.min(buffer.sampleRate*.09,end*.18));
 for(let c=0;c<buffer.numberOfChannels;c++){
  const data=buffer.getChannelData(c);
  for(let i=0;i<n;i++){
   const a=i/(n-1)*Math.PI/2;
   data[end-n+i]=data[end-n+i]*Math.cos(a)+data[i]*Math.sin(a);
  }
 }
 return {start:n/buffer.sampleRate,end:end/buffer.sampleRate};
}

type Voice={source:AudioBufferSourceNode;gain:GainNode};
export class TyreAudio{
 private tracks:Partial<Record<Track,{buffer:AudioBuffer;start:number;end:number;voice?:Voice}>>={};
 constructor(private ctx:AudioContext,private output:AudioNode){}
 async load(){
  await Promise.all((Object.keys(files) as Track[]).map(async key=>{
   try{
    const response=await fetch('/audio/'+files[key]);
    if(!response.ok)throw Error(String(response.status));
    const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());
    this.tracks[key]={buffer,...loopPoints(buffer,key)};
   }catch(error){console.warn('Áudio de pneu indisponível',files[key],error)}
  }));
 }
 update(ride?:TyreState){
  const mix=tyreMix(ride),speed=Math.abs(ride?.speed??0);
  const pace=clamp(Math.max(speed,ride?.burnoutSpeed??0)/26);
  this.play('roll',mix.roll*.85,.72+.52*clamp(speed/24));
  this.play('dirt',mix.dirt*.82,.86+.3*pace);
  this.play('slide',mix.slide*.64,.88+.24*pace);
 }
 private play(key:Track,level:number,rate:number){
  const track=this.tracks[key];
  if(!track)return;
  const t=this.ctx.currentTime;
  if(level<.002){
   if(track.voice){
    const {gain,source}=track.voice;
    gain.gain.setTargetAtTime(0,t,.018);
    source.stop(t+.1);
    track.voice=undefined;
   }
   return;
  }
  if(!track.voice){
   const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
   source.buffer=track.buffer;
   source.loop=true;source.loopStart=track.start;source.loopEnd=track.end;
   source.playbackRate.value=rate;gain.gain.value=0;
   source.connect(gain);gain.connect(this.output);
   source.onended=()=>{source.disconnect();gain.disconnect()};
   source.start(t);
   track.voice={source,gain};
  }
  track.voice.gain.gain.setTargetAtTime(level,t,key==='roll'?.055:.018);
  track.voice.source.playbackRate.setTargetAtTime(rate,t,.08);
 }
}
