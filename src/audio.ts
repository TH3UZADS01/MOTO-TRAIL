import {TyreAudio,type TyreState} from './tyre-audio';
import { STARTER, prepareStarter } from "./starter";
import { WeatherAudio } from "./weather-audio";
import {stepSample,trafficMix,trafficVoice,type TrafficSound} from "./street-audio";
import type { Weather } from "./weather";
import { ENGINE_TUNING, type Powertrain } from "./powertrain";

import { DISCOVERY_SOUND_DURATION } from "./exploration";

import type { RemotePlayer } from "./network";

import { getVehicle, type VehicleId } from "./vehicles";

// High-RPM recordings supplied by the user; gains, pitch range and crossfade are tunable.

// Marcha lenta compartilhada por motos com o mesmo ronco base.
// Pop e Cub usam pop-idle.wav. O volume padrao de todos os WAVs idle e 0.85.
// Arquivos opcionais: se ausentes, mantem-se o som anterior.
export const GENERIC_IDLE_AUDIO_TUNING = {
  response: 0.025,
  idleGain: 0.85,
  idlePlaybackRate: 1.0,
  idleFadeStart: 0.02,
  idleFadeEnd: 0.18,
};

export const XJ6_AUDIO_TUNING = {
  ...GENERIC_IDLE_AUDIO_TUNING,
  accelerationGain: 0.60,
  coastGain: 0.38,
  coastIdleGain: 0,
  minRate: 0.28,
  maxRate: 1.35,
  filter: 15000,
};

export const R15_AUDIO_TUNING = {
  ...GENERIC_IDLE_AUDIO_TUNING,
  accelerationGain: 0.78,
  coastGain: 0.5,
  coastIdleGain: 0.38,
  minRate: 0.40,
  maxRate: 1.43,
  filter: 15000,
};

function sampleUrl(name: string) {
  // Both impacts are already retimed and pitched down in the sample.
  if (name === "saveiro-start" || name === "saveiro-horn") return `/audio/${name}.mp3`;
  if (name === "gearbox") return "/audio/gearbox-fast.wav";
  return `/audio/${name}.${name.startsWith("r15-") ? "m4a" : name.startsWith("xj6-") ? "mp3" : "wav"}`;
}

export const CG_AUDIO_TUNING = {
  accelerationGain: 0.45,
  coastGain: 0.4,
  coastIdleGain: 0.12, // volume do loop off-high, independente do WAV de marcha lenta
  idleGain: 0.85,
  minRate: 0.65,
  maxRate: 1.1,
  response: 0.025,
  filter: 7000,
  idlePlaybackRate: 1.0,
  idleFadeStart: 0.02,
  idleFadeEnd: 0.18,
};

export const SAHARA_AUDIO_TUNING = {
  accelerationGain: 0.9,

  coastGain: 0.4,

  coastIdleGain: 0.2,
  idleGain: 0.85,

  minRate: 0.85,

  maxRate: 1.5,

  response: 0.025,

  filter: 15000,
  // Velocidade do arquivo WAV exclusivo de marcha lenta.
  idlePlaybackRate: 1.0,
  // Intervalo normalizado do RPM em que o som de marcha lenta perde destaque.
  idleFadeStart: 0.02,
  idleFadeEnd: 0.18,
};

const SAVEIRO_AUDIO_TUNING = {
  outputGain: 3.5,
  ...GENERIC_IDLE_AUDIO_TUNING,
  accelerationGain: .9,
  coastGain: .47,
  coastIdleGain: .28,
  idleGain: 1,
  minRate: .32,
  maxRate: 1.16,
  filter: 8500,
};

export const AFRICA_AUDIO_TUNING = {
  ...GENERIC_IDLE_AUDIO_TUNING,
  accelerationGain: 0.68,
  coastGain: 0.35,
  coastIdleGain: 0.22,
  minRate: 0.45,
  maxRate: 1.10,
  filter: 15000,
};

// Ajustes exclusivos da GSX. Ganhos e pitches s�o multiplicadores.
// minRate/maxRate acompanham o RPM. O pitch geral continua em vehicles.ts.
export const GSX_AUDIO_TUNING = {
  outputGain: 3.2,
  accelerationGain: 0.9, // Volume acelerando.
  coastGain: 0.4, // Volume desacelerando em movimento.
  coastIdleGain: 0.2, // Volume do gsx-off em baixa velocidade.
  idleGain: 0.85, // Volume do gsx-idle.
  accelerationPitch: 1.0, // Tom do gsx-on, al�m do pitch geral.
  coastPitch: 1.0, // Tom do gsx-off, al�m do pitch geral.
  idlePlaybackRate: 1.0, // Tom independente da marcha lenta.
  minRate: 0.8, // Reprodu��o na parte baixa da faixa de RPM.
  maxRate: 1.35, // Reprodu��o na parte alta da faixa de RPM.
  response: 0.12, // Suaviza��o do volume em segundos.
  filter: 15000, // Corte do filtro em Hz. Maior deixa mais agudo passar.
  idleFadeStart: 0.02, // In�cio da transi��o, fra��o da faixa de RPM.
  idleFadeEnd: 0.18, // Fim da transi��o para os sons de movimento.
};

// Faixas em RPM compartilhadas pela aceleração e desaceleração.
// As sobreposições fazem a transição gradual; gain e pitch são independentes.
export const GSX_RPM_BANDS = {
  low: { start: 0, end: 8000, gain: 1, pitch: 1, brightnessDb: 2.5 },
  mid: { start: 4500, end: 14500, gain: 1, pitch: 1, brightnessDb: 0 },
  high: { start: 8000, end: Infinity, gain: 1, pitch: 1, brightnessDb: -2.5 },
};
export type GsxBand = keyof typeof GSX_RPM_BANDS;
const gsxBandOrder: GsxBand[] = ["low", "mid", "high"];

export function gsxBandGain(rpm: number, band: GsxBand, available: readonly GsxBand[]) {
  const bands=gsxBandOrder.filter(b=>available.includes(b));
  if(!bands.includes(band))return 0;
  // Se uma gravação opcional faltar, as restantes cobrem sua faixa.
  for(let i=1;i<bands.length;i++){
    const left=bands[i-1],right=bands[i];
    const start=Math.min(GSX_RPM_BANDS[right].start,GSX_RPM_BANDS[left].end);
    const end=Math.max(GSX_RPM_BANDS[right].start,GSX_RPM_BANDS[left].end);
    if(rpm<=start)return band===left?1:0;
    const sustainMid=left==="mid"&&right==="high";
    if(rpm<end||sustainMid){
      const t=Math.min(1,(rpm-start)/(end-start));
      const smooth=t*t*t*(t*(t*6-15)+10);
      // Reforço leve no meio da mistura para compensar a queda percebida de volume.
      // Some nas extremidades, preservando o volume de cada gravação isolada.
      const blendGain=1+0.08*Math.sin(smooth*Math.PI)**2;
      // Mantém 45% do mid no corte, com high predominante e potência equilibrada.
      const angle=smooth*(sustainMid?Math.acos(0.45):Math.PI/2);
      return (band===left?Math.cos(angle):band===right?Math.sin(angle):0)*blendGain;
    }
  }
  return band===bands[bands.length-1]?1:0;
}

export const AUDIO_ASSETS = [
  { name: "gsx-on-low", bank: "gsx750", load: true, band: "low", optional: true },
  { name: "gsx-on-mid", bank: "gsx750", load: true, band: "mid" },
  { name: "gsx-on-high", bank: "gsx750", load: true, band: "high", optional: true },
  { name: "gsx-off-low", bank: "gsx750", load: false, band: "low", optional: true },
  { name: "gsx-off-mid", bank: "gsx750", load: false, band: "mid" },
  { name: "gsx-off-high", bank: "gsx750", load: false, band: "high", optional: true },
  { name: "engine-idle", bank: "engine", load: false },
  { name: "engine-load", bank: "engine", load: true },

  { name: "moped-idle", bank: "moped", load: false },
  { name: "moped-load", bank: "moped", load: true },

  { name: "wind", bank: "wind", load: false },
  { name: "cg150-on-high", bank: "cg150", load: true },

  { name: "cg150-off-high", bank: "cg150", load: false },

  { name: "xt-on", bank: "xt660r", load: true },
  { name: "xt-off", bank: "xt660r", load: false },
  { name: "saveiro-on", bank: "saveiro", load: true },
  { name: "saveiro-off", bank: "saveiro", load: false },
  { name: "tiger660-on", bank: "tiger660", load: true },
  { name: "tiger-on", bank: "tiger800", load: true },
  { name: "tiger660-off", bank: "tiger660", load: false },
  { name: "tiger-off", bank: "tiger800", load: false },
  { name: "ktm450-on-high", bank: "ktm450", load: true },
  { name: "ktm450-off-high", bank: "ktm450", load: false },
  { name: "sahara-on-high", bank: "sahara", load: true },
  { name: "sahara-off-high", bank: "sahara", load: false },
  { name: "twister-on", bank: "twister", load: true },
  { name: "twister-off", bank: "twister", load: false },
  { name: "gs-on", bank: "r1200gs", load: true },
  { name: "gs-off", bank: "r1200gs", load: false },
  { name: "r15-on", bank: "r15", load: true, optional: true },
  { name: "r15-off", bank: "r15", load: false, optional: true },
  { name: "xj6-on", bank: "xj6", load: true },
  { name: "xj6-off", bank: "xj6", load: false },
  { name: "harley-on-high", bank: "harley", load: true },
  { name: "harley-off-high", bank: "harley", load: false },
  { name: "africa-on-high", bank: "africaTwin", load: true },
  { name: "africa-off-high", bank: "africaTwin", load: false },
] as const;

type AudioBank =
  | "engine"
  | "moped"
  | "wind"
  | "cg150"
  | "xt660r"
  | "saveiro"
  | "tiger660"
  | "tiger800"
  | "ktm450"
  | "sahara"
  | "twister"
  | "r1200gs"
  | "gsx750"
  | "r15"
  | "xj6"
  | "harley"
  | "africaTwin";
type IdleSoundName =
  | "pop-idle"
  | "cg150-idle"
  | "caloi-idle"
  | "xt-idle"
  | "saveiro-idle"
  | "tiger660-idle"
  | "tiger-idle"
  | "ktm450-idle"
  | "sahara-idle"
  | "twister-idle"
  | "gs-idle"
  | "gsx-idle"
  | "r15-idle"
  | "xj6-idle"
  | "harley-idle"
  | "africa-idle";
type Layer = {
  inactive?: boolean;
  source: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  bank: AudioBank;
  load: boolean;
  idle: boolean;
  idleSound?: IdleSoundName;
  band?: GsxBand;
};

// Os bancos existentes continuam iguais: nenhuma moto ou arquivo de aceleracao e alterado.
// Associacao por banco para aproveitar gravacoes compartilhadas.
const IDLE_SOUND_BY_BANK: Partial<Record<AudioBank, IdleSoundName>> = {
  engine: "pop-idle",
  moped: "caloi-idle",
  cg150: "cg150-idle",
  xt660r: "xt-idle",
  saveiro: "saveiro-idle",
  tiger660: "tiger660-idle",
  tiger800: "tiger-idle",
  ktm450: "ktm450-idle",
  sahara: "sahara-idle",
  twister: "twister-idle",
  r1200gs: "gs-idle",
  gsx750: "gsx-idle",
  r15: "r15-idle",
  xj6: "xj6-idle",
  harley: "harley-idle",
  africaTwin: "africa-idle",
};

type Position = { x: number; y: number; z: number };

type RemoteVoice = {
  motor?: { vehicle: VehicleId; layers: Layer[]; gain: GainNode; pan: StereoPannerNode };
  gain: GainNode;
  pan: StereoPannerNode;
  horns: Set<AudioBufferSourceNode>;
  stopHorn?: () => void;
  starter?:AudioBufferSourceNode;
  lastMisfire?:number;
};

export function parkedEngineGain(distance: number) {
  const beyond = Math.max(0, distance - 2);
  return 1 / (1 + (beyond * beyond) / 64);
}
export class Sound {
  private gearboxBuffer?:AudioBuffer;
  gearShift(){
    if(this.vehicle==="saveiro")return;
    const ctx=this.ctx;
    if(ctx?.state!=='running'||!this.effectsOutput||!this.effects||!this.gearboxBuffer)return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=this.gearboxBuffer;
    source.playbackRate.value=.82;
    gain.gain.value=.35;
    source.connect(gain);
    gain.connect(this.effectsOutput);
    source.start();
  }
  private sizzle?:{source:AudioBufferSourceNode;gain:GainNode};
  private grillBuffer?:AudioBuffer;
  grill(level:number){
    const ctx=this.ctx;
    if(!ctx||!this.effectsOutput)return;
    if(!this.effects||level<=0){
      if(this.sizzle){
        this.sizzle.gain.gain.setTargetAtTime(0,ctx.currentTime,.025);
        this.sizzle.source.stop(ctx.currentTime+.12);this.sizzle=undefined;
      }
      return;
    }
    if(!this.sizzle){
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      if(!this.grillBuffer){
        this.grillBuffer=ctx.createBuffer(1,32000,16000);
        const samples=this.grillBuffer.getChannelData(0);
        let prev=0,pop=0;
        for(let i=0;i<samples.length;i++){
          const noise=Math.random()-.5;
          pop=Math.random()<.0015?.44:pop*.952;
          samples[i]=(noise-prev)*(.086+pop);prev=noise;
        }
      }
      source.buffer=this.grillBuffer;source.loop=true;gain.gain.value=0;
      source.connect(gain);gain.connect(this.effectsOutput);source.start();
      this.sizzle={source,gain};
    }
    this.sizzle.gain.gain.setTargetAtTime(level*.47,ctx.currentTime,.08);
  }
  private stepBuffer?:AudioBuffer;
  private trafficBuffer?:AudioBuffer;
  private trafficVoices:ReturnType<typeof trafficVoice>[]=[];
  playStep(){
    const ctx=this.ctx;
    if(!ctx||ctx.state!=='running'||!this.effectsOutput||!this.effects)return;
    const source=ctx.createBufferSource();
    source.buffer=this.stepBuffer??=stepSample(ctx);
    source.connect(this.effectsOutput);
    source.onended=()=>source.disconnect();
    source.start();
  }
  updateTraffic(cars:TrafficSound[],listener:Position,right:ArrayLike<number>){
    if(!this.ctx||!this.output||!this.trafficBuffer)return;
    const voices=this.trafficVoices;
    while(voices.length<cars.length)voices.push(trafficVoice(this.ctx,this.trafficBuffer,this.output));
    for(let i=0;i<voices.length;i++)voices[i](this.ambience,cars[i]?trafficMix(cars[i],listener,right):undefined);
  }
  private weatherAudio?:WeatherAudio;
  updateWeather(weather?:Weather,sheltered=false,washing=false){
    if(!this.ctx||!this.output)return;
    if(weather && (weather.rain>.001||washing) && this.ambience>0)
      this.weatherAudio??=new WeatherAudio(this.ctx,this.output);
    this.weatherAudio?.update(weather,this.ambience,sheltered,washing);
  }
  private enginePan?: StereoPannerNode;
  private engineVolume?: GainNode;
  positionEngine(
    dx: number,
    dy: number,
    dz: number,
    rightX: number,
    rightZ: number,
  ) {
    if (!this.ctx || !this.enginePan || !this.engineVolume) return;
    const distance = Math.hypot(dx, dy, dz),
      now = this.ctx.currentTime;
    this.enginePan.pan.setTargetAtTime(
      Math.max(
        -1,
        Math.min(1, (dx * rightX + dz * rightZ) / Math.max(2, distance)),
      ),
      now,
      0.09,
    );
    this.engineVolume.gain.setTargetAtTime(
      parkedEngineGain(distance),
      now,
      0.09,
    );
  }
  private output?: DynamicsCompressorNode;
  private tyres?: TyreAudio;
  private effectsOutput?: GainNode;
  private effectVolume = 0.5;

  policeSiren() {
    const ctx=this.ctx;
    if(!ctx||!this.effectsOutput||ctx.state!=='running')return;
    const tone=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime;
    tone.type='triangle';
    tone.frequency.setValueAtTime(590,at);
    for(let i=1;i<=6;i++)tone.frequency.linearRampToValueAtTime(i%2?1070:590,at+i*.24);
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(.16,at+.04);
    gain.gain.setTargetAtTime(0,at+1.32,.055);
    tone.connect(gain);gain.connect(this.effectsOutput);
    tone.onended=()=>{tone.disconnect();gain.disconnect()};
    tone.start(at);tone.stop(at+1.65);
  }

  get effects() {
    return this.effectVolume;
  }

  set effects(value: number) {
    this.effectVolume = Math.max(0, Math.min(1, value));
    if (this.effectsOutput && this.ctx)
      this.effectsOutput.gain.setTargetAtTime(
        this.effectVolume,
        this.ctx.currentTime,
        0.025,
      );
  }

  private players: RemotePlayer[] = [];
  private voices = new Map<string, RemoteVoice>();
  private connectedIds=new Set<string>();
  private gsxOn:GsxBand[]=[];
  private gsxOff:GsxBand[]=[];
  private revMatchSequences = new Map<string, number>();
  // Uma carga por arquivo de audio, mesmo que duas motos usem o mesmo WAV.
  private idleAudioRequests = new Map<IdleSoundName, Promise<void>>();
  private idleFailures = new Set<IdleSoundName>();

  setRemotePlayers(players: RemotePlayer[]) {
    this.players = players;
    const live=this.connectedIds;
    live.clear();
    for(const player of players)if(player.connected)live.add(player.id);

    for (const [id, v] of this.voices)
      if (!live.has(id)) {
        this.stopRemoteStarter(v);
        this.stopRemoteMotor(v);
        v.stopHorn?.();
        for (const h of v.horns) h.stop();
        v.gain.disconnect();
        v.pan.disconnect();
        this.voices.delete(id);
      }

    for (const id of this.revMatchSequences.keys())
      if (!players.some((p) => p.id === id)) this.revMatchSequences.delete(id);

    for (const player of players) {
      if (player.connected && this.ready) {
        const v = this.voice(player.id);
        if (player.state.hornHeld && !v.stopHorn)
          v.stopHorn = this.startHorn(v.gain, 1, player.state.vehicleId);
        else if (!player.state.hornHeld && v.stopHorn) {
          v.stopHorn();
          v.stopHorn = undefined;
        }
      }

      const sequence = player.state.revMatchSequence ?? 0,
        previous = this.revMatchSequences.get(player.id);
      if (player.connected && previous !== undefined && sequence > previous)
        this.remoteRevMatch(player.id);
      this.revMatchSequences.set(player.id, sequence);
    }
  }

  private voice(id: string) {
    let v = this.voices.get(id);
    if (v) return v;
    const c = this.ctx!,
      gain = c.createGain(),
      pan = c.createStereoPanner();
    gain.gain.value = 0;
    gain.connect(pan);
    pan.connect(this.effectsOutput!);
    v = { gain, pan, horns: new Set() };

    this.voices.set(id, v);
    return v;
  }

  private stopRemoteMotor(v: RemoteVoice) {
    if (!v.motor) return;
    for (const layer of v.motor.layers) {
      layer.source.stop();
      layer.source.disconnect();
      layer.filter.disconnect();
      layer.gain.disconnect();
    }
    v.motor.gain.disconnect();
    v.motor.pan.disconnect();
    v.motor = undefined;
  }

  private stopRemoteStarter(v:RemoteVoice){
    if(!v.starter)return;
    v.starter.stop();v.starter.disconnect();v.starter=undefined;
  }

  private remoteStarter(v:RemoteVoice,rate:number,vehicle:VehicleId,running:boolean){
    if(!rate&&running&&v.starter&&v.starter.buffer===this.saveiroStarter?.buffer){
      v.starter.loop=false;
      v.starter=undefined;
      return;
    }
    if(!rate||!this.ctx||!this.starterBuffer||!this.starterLoop){this.stopRemoteStarter(v);return}
    if(!v.starter){
      const source=this.ctx.createBufferSource();
      this.configureStarter(source,vehicle);
      source.onended=()=>source.disconnect();
      source.connect(v.gain);source.start();v.starter=source;
    }
    v.starter.playbackRate.setTargetAtTime(rate,this.ctx.currentTime,.03);
  }

  private remoteMisfire(v:RemoteVoice,intensity:number){
    const c=this.ctx;
    if(!c||intensity<.25||c.currentTime-(v.lastMisfire??-Infinity)<.25)return;
    const t=c.currentTime,pop=c.createOscillator(),gain=c.createGain();
    v.lastMisfire=t;
    pop.type='triangle';pop.frequency.setValueAtTime(360,t);pop.frequency.exponentialRampToValueAtTime(62,t+.065);
    gain.gain.setValueAtTime(.42*intensity,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.085);
    pop.connect(gain);gain.connect(v.gain);pop.onended=()=>{pop.disconnect();gain.disconnect()};
    pop.start(t);pop.stop(t+.09);
  }

  private remoteMotor(v: RemoteVoice, vehicle: VehicleId) {
    const ctx = this.ctx!;
    if (v.motor?.vehicle !== vehicle) {
      this.stopRemoteMotor(v);
      const gain = ctx.createGain(), pan = ctx.createStereoPanner();
      gain.gain.value = 0;
      gain.connect(pan);
      pan.connect(this.output!);
      v.motor = { vehicle, layers: [], gain, pan };
    }
    const motor = v.motor;
    const bank = getVehicle(vehicle).audio;
    // Share decoded recordings, but give each bike independent playback and gain.
    for (const layer of this.layers) {
      if (layer.bank !== bank || !layer.source.buffer ||
          motor.layers.some(l => l.source.buffer === layer.source.buffer)) continue;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      source.buffer = layer.source.buffer;
      source.loop = true;
      gain.gain.value = 0;
      filter.frequency.value = layer.filter.frequency.value;
      if (bank === 'engine') source.connect(gain);
      else if (bank === 'r15') {
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass'; highpass.frequency.value = 150; highpass.Q.value = 0.7;
        const whoosh = ctx.createBiquadFilter();
        whoosh.type = 'peaking'; whoosh.frequency.value = 600; whoosh.Q.value = 0.8; whoosh.gain.value = -4;
        const brightness = ctx.createBiquadFilter();
        brightness.type = 'highshelf'; brightness.frequency.value = 3500; brightness.gain.value = 4.5;
        source.connect(highpass); highpass.connect(whoosh); whoosh.connect(brightness);
        brightness.connect(filter); filter.connect(gain);
      } else { source.connect(filter); filter.connect(gain) }
      gain.connect(motor.gain);
      motor.layers.push({ ...layer, source, gain, filter });
      source.start();
    }
    return motor;
  }

  updateRemotes(
    listener: Position,
    matrix: ArrayLike<number>,
    audible: boolean,
    peers: Map<string, { bike: { root: { position: Position } } }>,
  ) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;

    for (const p of this.players) {
      if (!p.connected) {
        const voice=this.voices.get(p.id);
        if(voice){this.stopRemoteStarter(voice);this.stopRemoteMotor(voice)}
        continue;
      }
      const v = this.voice(p.id),
        s = p.state,
        pos = peers.get(p.id)?.bike.root.position || s,
        dx = pos.x - listener.x,
        dy = pos.y - listener.y,
        dz = pos.z - listener.z,
        d = Math.hypot(dx, dy, dz);

      const attenuation = d >= 90 ? 0 : Math.pow(1 - d / 90, 2) / (1 + d / 12);
      v.gain.gain.setTargetAtTime(audible ? attenuation : 0, t, 0.12);
      const pan = Math.max(-1, Math.min(1,
        (dx * matrix[0] + dy * matrix[1] + dz * matrix[2]) / Math.max(d, 1)));
      v.pan.pan.setTargetAtTime(pan, t, 0.12);
      const near=audible&&!s.stored&&d<90;
      this.remoteStarter(v,near?s.mechanical?.crank??0:0,s.vehicleId,near&&!!s.rpm&&s.vehicleId==="saveiro");
      if(near&&s.rpm&&s.mechanical?.misfire)this.remoteMisfire(v,s.mechanical.misfire);
      if (!audible || !s.rpm || s.stored || d >= 90 || !this.output) {
        this.stopRemoteMotor(v);
        continue;
      }
      const motor = this.remoteMotor(v, s.vehicleId);
      motor.pan.pan.setTargetAtTime(pan, t, 0.1);
      motor.gain.gain.setTargetAtTime(attenuation * 0.95, t, 0.1);
      const spec = getVehicle(s.vehicleId);
      const load = Math.max(0, Math.min(1, (s.rpm - spec.idleRpm) / (spec.redlineRpm - spec.idleRpm) * 1.6));
      const rough=s.mechanical?.roughness??0;
      const rpm=s.rpm*(1+rough*(.045*Math.sin(t*13)+.035*Math.sin(t*27)));
      this.update(s.speed, s.gear ?? 1, load, false, s.braking ? 1 : 0,
        { rpm }, 0, undefined, undefined, 'riding', undefined, motor);
    }
  }

  courierHorn(){
    if(!this.ready||!this.hornBuffer||!this.effectsOutput||document.hidden)return;
    const stop=this.startHorn(this.effectsOutput,.18);
    setTimeout(stop,145);
  }
  remoteHorn(id: string) {
    if (!this.ready || !this.ctx || !this.hornBuffer) return;
    const v = this.voices.get(id);
    if (!v || v.horns.size >= 2) return;
    const source = this.ctx.createBufferSource();
    const vehicle=this.players.find(p=>p.id===id)?.state.vehicleId;
    source.buffer = this.hornFor(vehicle)?.buffer??this.hornBuffer;
    source.connect(v.gain);
    v.horns.add(source);
    source.onended = () => {
      source.disconnect();
      v.horns.delete(source);
    };
    source.start();
  }

  private remoteRevMatch(id: string) {
    if (!this.ready || !this.ctx) return;

    const voice = this.voice(id),
      oscillator = this.ctx.createOscillator(),
      gain = this.ctx.createGain(),
      at = this.ctx.currentTime;

    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(190, at);
    oscillator.frequency.exponentialRampToValueAtTime(620, at + 0.075);
    oscillator.frequency.exponentialRampToValueAtTime(260, at + 0.28);

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(
      ENGINE_TUNING.revMatchVolume * 0.16,
      at + 0.018,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);

    oscillator.connect(gain);
    gain.connect(voice.gain);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + 0.31);
  }

  ctx?: AudioContext;
  plugWear=0;
  plugMiss=0;
  private previousGear=0;
  private lastBike?:VehicleId;
  oilLow=false;
  oilRoughness=0;
  private nextTap=0;
  volume = 0.5;
  ambience = 0.35;
  vehicle: VehicleId = "pop";
  layers: Layer[] = [];
  ready = false;
  private loading?: Promise<void>;
  private saveiroStarter?: {buffer:AudioBuffer;start:number;end:number};
  private saveiroHorn?: {buffer:AudioBuffer;start:number;end:number};
  private hornFor(vehicle?:VehicleId){
    return vehicle==='saveiro'?this.saveiroHorn:undefined;
  }
  private configureStarter(source:AudioBufferSourceNode,vehicle:VehicleId){
    const custom=vehicle==='saveiro'?this.saveiroStarter:undefined;
    const loop=custom??this.starterLoop!;
    source.buffer=custom?.buffer??this.starterBuffer!;
    source.loop=true;
    source.loopStart=loop.start;
    source.loopEnd=loop.end;
  }
  private starterBuffer?: AudioBuffer;
  private starterLoop?: { start: number; end: number };
  private starterVoice?: {
    source: AudioBufferSourceNode;
    gain: GainNode;
    began: number;
  };
  private starterTail = 0;
  async startFirmino() {
    const c=this.ctx, output=this.engineVolume;
    if(!c||!output)return;
    const play=(buffer:AudioBuffer|undefined,duration:number)=>{
      if(!buffer)return;
      const source=c.createBufferSource(),gain=c.createGain();
      source.buffer=buffer;source.loop=true;
      source.connect(gain);gain.connect(output);
      gain.gain.value=.42;
      gain.gain.setTargetAtTime(0,c.currentTime+duration-.15,.04);
      source.start();source.stop(c.currentTime+duration);
    };
    play(this.starterBuffer,.85);
    await new Promise(resolve=>setTimeout(resolve,760));
    play(this.layers.find(l=>l.idleSound==='pop-idle')?.source.buffer??undefined,3);
  }
  ignitionSound(kind:'relay'|'kick'|'bump'){
    const c=this.ctx,output=this.enginePan;
    if(!c||!output||!this.volume)return;
    const clicks=kind==='relay'?[0,.095,.19]:kind==='kick'?[0,.21]:[0,.09,.23];
    for(const offset of clicks){
      const osc=c.createOscillator(),env=c.createGain(),t=c.currentTime+offset;
      const tone=kind==='relay'?1850:kind==='kick'?460:210;
      const duration=kind==='relay'?.024:kind==='kick'?.08:.13;
      osc.type=kind==='bump'?'sawtooth':'triangle';
      osc.frequency.setValueAtTime(tone,t);osc.frequency.exponentialRampToValueAtTime(tone*.24,t+duration);
      env.gain.setValueAtTime(.32*this.volume,t);env.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(env);env.connect(output);osc.start(t);osc.stop(t+duration+.005);
    }
  }
  setStarting(active: boolean,rate=1,running=false) {
    const c = this.ctx;
    if (!c || !this.starterBuffer || !this.starterLoop || !this.output) return;
    const t = c.currentTime,
      fade = STARTER.fade;
    if (active && !this.starterVoice) {
      const source = c.createBufferSource(),
        gain = c.createGain(),
        began = Math.max(t, this.starterTail);
      this.configureStarter(source,this.vehicle);
      if(rate!==1)source.playbackRate.value=rate;
      source.connect(gain);
      gain.connect(this.output);
      gain.gain.setValueAtTime(0, began);
      gain.gain.linearRampToValueAtTime(
        this.volume * STARTER.gain,
        began + fade,
      );
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(began);
      this.starterVoice = { source, gain, began };
    } else if (!active && this.starterVoice) {
      const { source, gain, began } = this.starterVoice;
      // Only a successful start should play the recording of the engine catching.
      if(running&&source.buffer===this.saveiroStarter?.buffer){
        source.loop=false;
        this.starterVoice=undefined;
        return;
      }
      const level =
        this.volume *
        STARTER.gain *
        Math.min(1, Math.max(0, (t - began) / fade));
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(level, t);
      gain.gain.linearRampToValueAtTime(0, t + fade);
      source.stop(t + fade);
      this.starterTail = t + fade;
      this.starterVoice = undefined;
    }
  }
  private hornBuffer?: AudioBuffer;
  private hornHeld = false;
  private stopLocalHorn?: () => void;
  private queuedDiscoveries = 0;
  private discoveryQueueUntil = 0;
  private crashQueued = false;

  async start() {
    if (!this.ctx) this.ctx = new AudioContext();
    await this.ctx.resume();
    await this.prepare();
  }
  // A restored room may have no user gesture yet. Decode even while suspended.
  async prepare() {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ready) return;

    if (!this.loading)
      this.loading = this.load();

    await this.loading;
  }

  private async load() {
    this.trace?.('audio-load');
    const c = this.ctx!,
      names = [...AUDIO_ASSETS.map((a) => a.name), "horn", "starter", "gearbox", "saveiro-start", "saveiro-horn"];

    const buffers = await Promise.all(
      names.map(async (name, index) => {
        const asset=AUDIO_ASSETS[index];
        const optional=name==="gearbox" || name==="saveiro-start" || name==="saveiro-horn" || (asset && "optional" in asset && asset.optional);
        try {
        const response = await fetch(
          name === "starter" ? STARTER.audio : sampleUrl(name),
          name.startsWith("sahara-") ? { cache: "reload" } : undefined,
        );
        if (!response.ok) throw new Error(`Não foi possível carregar ${name}`);
        return await c.decodeAudioData(await response.arrayBuffer());
        } catch(error) {
          if(!optional)throw error;
          return undefined;
        }
      }),
    );

    const limiter = c.createDynamicsCompressor();
    this.output = limiter;
    limiter.threshold.value = -10;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.008;
    limiter.release.value = 0.2;
    limiter.connect(c.destination);
    this.effectsOutput = c.createGain();
    this.effectsOutput.gain.value = this.effects;
    this.effectsOutput.connect(limiter);

    this.enginePan = c.createStereoPanner();
    this.engineVolume = c.createGain();
    this.enginePan.connect(this.engineVolume);
    this.engineVolume.connect(limiter);
    buffers.slice(0, AUDIO_ASSETS.length).forEach((buffer, i) => {
      if(!buffer)return;
      const asset = AUDIO_ASSETS[i];
      const source = c.createBufferSource(),
        gain = c.createGain(),
        filter = c.createBiquadFilter();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      filter.type = "lowpass";
      filter.frequency.value =
        asset.bank === "saveiro" ? SAVEIRO_AUDIO_TUNING.filter :
        asset.bank === "r15" ? R15_AUDIO_TUNING.filter :
        asset.bank === "xj6" ? XJ6_AUDIO_TUNING.filter :
        asset.bank === "harley" || asset.bank === "tiger660" || asset.bank === "tiger800" || asset.bank === "africaTwin"
          ? AFRICA_AUDIO_TUNING.filter
          : asset.bank === "wind"
          ? 700
          : asset.bank === "cg150" || asset.bank === "twister"
            ? CG_AUDIO_TUNING.filter
            : asset.bank === "gsx750"
          ? GSX_AUDIO_TUNING.filter
          : asset.bank === "sahara" || asset.bank === "xt660r" || asset.bank === "ktm450" || asset.bank === "r1200gs"
            ? SAHARA_AUDIO_TUNING.filter
              : 1800;
      // Todos os arquivos da Sahara passam pelo mesmo filtro; ajuste se o seu projeto usa equalização própria.
      // Pop e Cub: áudio sem filtro passa-baixas
      if (asset.bank === "engine") {
        source.connect(gain);
      } else {
        if (asset.bank === "r15") {
          // The recording carries wind: high-pass the rumble, dip the whoosh
          // band, then lift the top end for the exhaust bite.
          const highpass = c.createBiquadFilter();
          highpass.type = "highpass"; highpass.frequency.value = 150; highpass.Q.value = 0.7;
          const whoosh = c.createBiquadFilter();
          whoosh.type = "peaking"; whoosh.frequency.value = 600; whoosh.Q.value = 0.8; whoosh.gain.value = -4;
          const brightness = c.createBiquadFilter();
          brightness.type = "highshelf"; brightness.frequency.value = 3500; brightness.gain.value = 4.5;
          source.connect(highpass); highpass.connect(whoosh); whoosh.connect(brightness);
          brightness.connect(filter);
          filter.Q.value = 0.5;
        } else if (asset.bank === "gsx750") {
          // Compensa o low abafado e o high brilhante sem alterar o pitch.
          const brightness = c.createBiquadFilter();
          brightness.type = "highshelf";
          brightness.frequency.value = 1800;
          brightness.gain.value = GSX_RPM_BANDS[asset.band].brightnessDb;
          source.connect(brightness);
          brightness.connect(filter);
          filter.Q.value = 0.5;
        } else {
          source.connect(filter);
        }
        filter.connect(gain);
      }

      gain.connect(asset.bank === "wind" ? limiter : this.enginePan!);
      source.start();
      this.layers.push({
        source,
        gain,
        filter,
        bank: asset.bank,
        load: asset.load,
        idle: false,
        band: "band" in asset ? asset.band : undefined,
      });
    });

    this.trafficBuffer = buffers[AUDIO_ASSETS.findIndex(a=>a.name==='engine-load')];
    this.hornBuffer = buffers[AUDIO_ASSETS.length];
    this.starterBuffer = buffers[AUDIO_ASSETS.length + 1];
    this.gearboxBuffer = buffers[AUDIO_ASSETS.length + 2];
    this.starterLoop = prepareStarter(this.starterBuffer!);
    const start=buffers[AUDIO_ASSETS.length+3],horn=buffers[AUDIO_ASSETS.length+4];
    if(start)this.saveiroStarter={buffer:start,...prepareStarter(start,{loopStart:.12,loopEnd:.42918,overlap:.03})};
    if(horn)this.saveiroHorn={buffer:horn,...prepareStarter(horn,{loopStart:.08,loopEnd:.5142,overlap:.03})};
    this.stepBuffer=stepSample(c);
    this.weatherAudio=new WeatherAudio(c,limiter);
    this.tyres=new TyreAudio(c,this.effectsOutput);
    await Promise.all([this.prepareIdleAudio(),this.tyres.load()]);
    this.ready = true;
    this.setHorn(this.hornHeld);
    this.setRemotePlayers(this.players);

    while (this.queuedDiscoveries > 0) {
      this.queuedDiscoveries--;
      this.scheduleDiscovery();
    }

    if (this.crashQueued) {
      this.crashQueued = false;
      this.playCrash();
    }
  }

  // Retry optional recordings once during loading. Base loops cover missing assets.
  private async prepareIdleAudio(){
    const banks=Object.keys(IDLE_SOUND_BY_BANK) as AudioBank[];
    await Promise.all(banks.map(bank=>this.requestIdleAudio(bank)));
    if(this.idleFailures.size)await Promise.all(banks.map(bank=>this.requestIdleAudio(bank)));
  }
  trace?:(event:string)=>void;
  private requestIdleAudio(bank: AudioBank) {
    const soundName = IDLE_SOUND_BY_BANK[bank];
    if (!soundName || !this.ctx || !this.output) return;
    const existing = this.idleAudioRequests.get(soundName);
    if (existing) return existing;
    const retry = this.idleFailures.has(soundName);
    const ctx = this.ctx,
      output = this.output;
    const url = sampleUrl(soundName);
    const request = (async () => {
      const response = await fetch(url, retry ? {cache:"reload"} : undefined);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      this.trace?.('idle='+bank);
      const source = ctx.createBufferSource(),
        gain = ctx.createGain(),
        filter = ctx.createBiquadFilter();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      filter.type = "lowpass";
      filter.frequency.value =
        bank === "saveiro" ? SAVEIRO_AUDIO_TUNING.filter :
        bank === "r15" ? R15_AUDIO_TUNING.filter :
        bank === "xj6" ? XJ6_AUDIO_TUNING.filter :
        bank === "harley" || bank === "tiger660" || bank === "tiger800" || bank === "africaTwin"
          ? AFRICA_AUDIO_TUNING.filter
          : bank === "gsx750"
          ? GSX_AUDIO_TUNING.filter
          : bank === "sahara" || bank === "xt660r" || bank === "ktm450" || bank === "r1200gs"
            ? SAHARA_AUDIO_TUNING.filter
          : bank === "cg150" || bank === "twister"
            ? CG_AUDIO_TUNING.filter
            : 1800;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.enginePan ?? output);
      source.start();
      this.layers.push({
        source,
        gain,
        filter,
        bank,
        load: false,
        idle: true,
        idleSound: soundName,
      });
      this.idleFailures.delete(soundName);
    })().catch((error) => {
      this.idleAudioRequests.delete(soundName);
      this.idleFailures.add(soundName);
      console.warn(
        `[Moto Trail] Nao foi possivel carregar o audio opcional ${url}:`,
        error,
      );
    });
    this.idleAudioRequests.set(soundName, request);
    return request;
  }

  playDiscovery() {
    if (this.effects <= 0) return;

    if (!this.ready || !this.ctx || !this.output) {
      this.queuedDiscoveries = Math.min(this.queuedDiscoveries + 1, 32);
      return;
    }

    this.scheduleDiscovery();
  }

  playCrash() {
    if (this.effects <= 0) return;

    if (!this.ready || !this.ctx || !this.output) {
      this.crashQueued = true;
      return;
    }

    const c = this.ctx,
      at = c.currentTime,
      osc = c.createOscillator(),
      tone = c.createGain(),
      noise = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      noiseGain = c.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(115, at);
    osc.frequency.exponentialRampToValueAtTime(38, at + 0.24);

    tone.gain.setValueAtTime(0.0001, at);
    tone.gain.exponentialRampToValueAtTime(0.42, at + 0.012);
    tone.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);

    const buffer = c.createBuffer(
        1,
        Math.ceil(c.sampleRate * 0.18),
        c.sampleRate,
      ),
      samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);

    noise.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = 750;
    noiseGain.gain.setValueAtTime(0.22, at);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);

    osc.connect(tone);
    tone.connect(this.effectsOutput!);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.effectsOutput!);

    osc.onended = () => {
      osc.disconnect();
      tone.disconnect();
    };
    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      noiseGain.disconnect();
    };

    osc.start(at);
    osc.stop(at + 0.33);
    noise.start(at);
    noise.stop(at + 0.19);
  }

  private scheduleDiscovery() {
    if (this.effects <= 0) return;

    const c = this.ctx!,
      output = this.effectsOutput!,
      start = Math.max(c.currentTime, this.discoveryQueueUntil);

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];

    for (let i = 0; i < notes.length; i++) {
      const at = start + i * 0.55,
        duration = i === notes.length - 1 ? 0.8 : 0.58;

      const oscillator = c.createOscillator(),
        gain = c.createGain();

      oscillator.type = i === notes.length - 1 ? "sine" : "triangle";

      oscillator.frequency.setValueAtTime(notes[i], at);

      gain.gain.setValueAtTime(0.0001, at);

      gain.gain.exponentialRampToValueAtTime(0.11, at + 0.045);

      gain.gain.setValueAtTime(0.044, at + 0.28);

      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

      oscillator.connect(gain);
      gain.connect(output);

      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };

      oscillator.start(at);
      oscillator.stop(at + duration + 0.01);
    }

    this.discoveryQueueUntil = start + DISCOVERY_SOUND_DURATION;
  }

  update(
    speed: number,
    gear: number,
    throttle: number,
    paused: boolean,
    brake = 0,
    engine?: Partial<
      Pick<
        Powertrain,
        | "rpm"
        | "indicatedRpm"
        | "shiftActive"
        | "ratio"
        | "limiting"
        | "cutting"
        | "running"
        | "lugging"
        | "engineBrakeStrength"
        | "revMatchTime"
        | "revMatchPeak"
        | "revMatchEnvelope"
      >
    >,
    longitudinalAcceleration = 0,
    frontContact?: import("./traction").WheelContact,
    rearContact?: import("./traction").WheelContact,
    listener: 'walking'|'riding'|'muted' = paused?'muted':'riding',
    ride?: TyreState,
    mix: {vehicle: VehicleId; layers: Layer[]} = this,
  ) {
    if (!this.ready || !this.ctx) return;
    if(mix===this)this.tyres?.update(listener==='riding'?ride:undefined);
    if(listener==='muted')for(const voice of this.trafficVoices)voice(0);
    const c = this.ctx,
      t = c.currentTime,
      spec = getVehicle(mix.vehicle),
      v = Math.max(0, speed),
      ratio = v / spec.maxSpeed;
    const rpm = engine?.indicatedRpm ?? engine?.rpm;
    const rev =
      rpm !== undefined
        ? Math.max(
            0,
            Math.min(
              1,
              (rpm - spec.idleRpm) / (spec.redlineRpm - spec.idleRpm),
            ),
          )
        : (engine?.ratio ??
          (spec.gears === 1
            ? ratio
            : Math.max(0, Math.min(1, (v - (gear - 1) * 5) / 7))));
    if(mix===this){
      const audible=!paused&&listener!=='muted'&&engine?.running;
      if(audible&&this.lastBike===this.vehicle&&this.plugWear>=70&&gear>0&&gear<this.previousGear&&this.enginePan){
        const pop=c.createOscillator(),env=c.createGain();
        pop.type='triangle';pop.frequency.setValueAtTime(360,t);pop.frequency.exponentialRampToValueAtTime(62,t+.065);
        env.gain.setValueAtTime(this.volume*.5,t);env.gain.exponentialRampToValueAtTime(.0001,t+.085);
        pop.connect(env);env.connect(this.enginePan);pop.start(t);pop.stop(t+.09);
      }
      this.previousGear=audible?gear:0;this.lastBike=this.vehicle;
    }
    const rough=mix===this?this.oilRoughness:0;
    if(mix===this&&this.oilLow&&!paused&&listener!=='muted'&&engine?.running&&
       rpm!==undefined&&rpm<spec.idleRpm*1.25&&this.enginePan&&t>=this.nextTap){
      this.nextTap=t+120/Math.max(600,rpm);
      const tap=c.createOscillator(),envelope=c.createGain();
      tap.type='triangle';tap.frequency.setValueAtTime(2250,t);tap.frequency.exponentialRampToValueAtTime(840,t+.022);
      envelope.gain.setValueAtTime(this.volume*.14,t);
      envelope.gain.exponentialRampToValueAtTime(.00001,t+.035);
      tap.connect(envelope);envelope.connect(this.enginePan);tap.start(t);tap.stop(t+.04);
    }
    const revBlip =
      engine?.revMatchEnvelope ??
      (engine && engine.revMatchTime && engine.revMatchTime > 0
        ? Math.sin(
            Math.PI *
              (1 - engine.revMatchTime / ENGINE_TUNING.revMatchDuration),
          )
        : 0);

    // Pop/Cub usam a mesma gravacao. A marcha lenta e identificada pelo WAV compartilhado.
    const idleSound = IDLE_SOUND_BY_BANK[spec.audio];
    const idleLayer = mix.layers.find(
      (layer) => layer.idle && layer.idleSound === idleSound,
    );
    const vehicleTuning =
      spec.audio === "saveiro" ? SAVEIRO_AUDIO_TUNING :
      spec.audio === "r15" ? R15_AUDIO_TUNING :
      spec.audio === "xj6" ? XJ6_AUDIO_TUNING :
      spec.audio === "harley" || spec.audio === "tiger660" || spec.audio === "tiger800" || spec.audio === "africaTwin"
        ? AFRICA_AUDIO_TUNING
        : spec.audio === "gsx750"
          ? GSX_AUDIO_TUNING
          : spec.audio === "sahara" || spec.audio === "xt660r" || spec.audio === "ktm450" || spec.audio === "r1200gs"
            ? SAHARA_AUDIO_TUNING
        : spec.audio === "cg150" || spec.audio === "twister"
          ? CG_AUDIO_TUNING
          : undefined;
    const tuning = vehicleTuning ?? GENERIC_IDLE_AUDIO_TUNING;
    const gas =
      Math.max(0, Math.min(1, throttle)) *
      (1 - Math.max(0, Math.min(1, brake)));
    const decel = Math.min(1, Math.max(0, -longitudinalAcceleration) / 4);
    const looseSlip =
      rearContact && rearContact.surface !== "asfalto" && rearContact.surface !== "paralelepipedo"
        ? Math.max(
            Math.abs(spec.id==='saveiro'?frontContact?.slipRatio??0:rearContact.slipRatio),
            Math.abs(frontContact?.lateralSlip ?? 0),
          )
        : 0;
    const coastGain =
      1 +
      0.04 * looseSlip +
      (0.14 + 0.04 * decel) * (engine?.engineBrakeStrength ?? 0);
    const fadeStart = tuning.idleFadeStart;
    const fadeEnd = Math.max(fadeStart + 0.001, tuning.idleFadeEnd);
    const u = Math.max(
      0,
      Math.min(1, (rev - fadeStart) / (fadeEnd - fadeStart)),
    );
    const smooth = u * u * (3 - 2 * u);
    // Sem WAV exclusivo, mantem o ronco antigo ao inves de criar silencio.
    const idleMix = idleLayer ? (1 - smooth) * (1 - Math.min(1, gas * 3)) : 0;
    const idleFactor = Math.sin((idleMix * Math.PI) / 2);
    // cos(π/2) leaves a tiny residual gain even at full idle.
    const runningFactor = idleMix === 1 ? 0 : Math.cos((idleMix * Math.PI) / 2);

    const {gsxOn,gsxOff}=this;
    if(spec.audio==="gsx750"){
      gsxOn.length=gsxOff.length=0;
      for(const layer of mix.layers)if(layer.bank==="gsx750"&&!layer.idle)
        (layer.load?gsxOn:gsxOff).push(layer.band??"mid");
    }
    for (const layer of mix.layers) {
      // Fade the old engine once on a bike change instead of scheduling
      // automation for every silent recording on every frame.
      const inactive = layer.bank !== "wind" && layer.bank !== spec.audio;
      if (inactive && layer.inactive) continue;
      layer.inactive = inactive;
      let gain = 0,
        rate = 1;
      if (layer.bank === "wind") {
        gain = listener==='muted'?0:this.ambience*(listener==='walking'?.13:.06+ratio*.16);
      } else if (layer.idle) {
        // O WAV compartilhado so toca quando a moto atual o utiliza.
        if (layer.idleSound === idleSound && !paused) {
          gain = this.volume * tuning.idleGain * idleFactor;
          rate = tuning.idlePlaybackRate;
          const cutoff = vehicleTuning?.filter ?? spec.filter;
          layer.filter.frequency.setTargetAtTime(cutoff, t, 0.25);
        }
      } else if (
        vehicleTuning &&
        layer.bank === spec.audio &&
        !paused
      ) {
        // Revving while stopped still needs the off-throttle layer as revs fall.
        const moving = Math.min(1, Math.max(v / 5, rev * 1.2));
        gain =
          this.volume *
          (layer.load
            ? vehicleTuning.accelerationGain * Math.sqrt(gas)
            : (vehicleTuning.coastIdleGain +
                (vehicleTuning.coastGain - vehicleTuning.coastIdleGain) *
                  moving) *
              Math.sqrt(1 - gas) *
              coastGain) *
          runningFactor;
        // Rates = RPM da moto / RPM da gravação (lenta: 1300; corte: 14500).
        // Low: 5000 RPM; mid: 8000 RPM; high: 13000 RPM.
        const rateTuning =
          layer.bank === "gsx750" &&
          layer.load &&
          (layer.band ?? "mid") === "mid"
            ? { minRate: 1300 / 8000, maxRate: 14500 / 8000 }
            : layer.bank === "gsx750" && !layer.load && (layer.band ?? "mid") === "mid"
              ? { minRate: 1300 / 8000, maxRate: 14500 / 8000 } // Somente gsx-off-mid.
            : layer.bank === "gsx750" && layer.load && layer.band === "high"
              ? { minRate: 1300 / 13000, maxRate: 14500 / 13000 } // Somente gsx-on-high.
            : layer.bank === "gsx750" && !layer.load && layer.band === "high"
              ? { minRate: 1300 / 13000, maxRate: 14500 / 13000 } // Somente gsx-off-high.
            : layer.bank === "gsx750" && layer.band === "low"
              ? { minRate: 1300 / 5000, maxRate: 14500 / 5000 } // gsx-on-low e gsx-off-low.
            : vehicleTuning;
        rate =
          rateTuning.minRate +
          (rateTuning.maxRate - rateTuning.minRate) *
            Math.max(rev, gas * 0.3);
        layer.filter.frequency.setTargetAtTime(vehicleTuning.filter, t, 0.25);
      } else if (layer.bank === spec.audio && !paused) {
        const load = Math.min(1, throttle * 0.8 + ratio * 0.2);
        gain =
          this.volume *
          (layer.load ? 0.55 * load : 0.42 * (1 - load * 0.7) * coastGain) *
          runningFactor;
        rate = spec.pitch * (layer.load ? 0.95 + rev * 0.5 : 0.85 + rev * 0.25);
        layer.filter.frequency.setTargetAtTime(spec.filter, t, 0.25);
      }

      if (
        engine?.lugging &&
        !layer.idle &&
        layer.bank === spec.audio &&
        !paused
      ) {
        gain *= 1.08;
        rate *= 0.94;
      }
      if (revBlip > 0 && !layer.idle && layer.bank === spec.audio && !paused) {
        gain *= 1 + revBlip * ENGINE_TUNING.revMatchVolume;
        rate *= 1 + revBlip * 0.18;
      }
      const cutting =
        !!engine?.limiting &&
        !!engine.cutting &&
        !paused &&
        throttle > 0.25 &&
        brake < 0.05;
      if (layer.bank !== "wind" && !layer.idle && cutting)
        gain *= ENGINE_TUNING.cutGain;
      if (layer.bank === "harley" && layer.bank === spec.audio) rate *= spec.pitch;
      if (layer.bank === "twister")
        gain *= layer.idle ? 1.55 * 0.82 : 1.55 * 1.12;
      if (
        !layer.idle &&
        (layer.bank === "gsx750" ||
          layer.bank === "r1200gs" ||
          layer.bank === "twister") &&
        layer.bank === spec.audio
      ) {
        rate *= spec.pitch;
      }
      if (layer.bank === "saveiro") gain *= SAVEIRO_AUDIO_TUNING.outputGain;
      if (layer.bank === "gsx750") gain *= GSX_AUDIO_TUNING.outputGain;
      if (layer.bank === "gsx750" && !layer.idle) {
        const band=layer.band??"mid",bandTuning=GSX_RPM_BANDS[band];
        gain *= gsxBandGain(spec.idleRpm+rev*(spec.redlineRpm-spec.idleRpm),band,layer.load?gsxOn:gsxOff)*bandTuning.gain;
        rate *= bandTuning.pitch*(layer.load ? GSX_AUDIO_TUNING.accelerationPitch : GSX_AUDIO_TUNING.coastPitch);
      }
      if(mix===this&&this.plugWear>=50&&layer.bank!=='wind'){
        gain*=1-.8*this.plugMiss;
        if(layer.idle&&rpm!==undefined)rate*=Math.min(1.14,Math.max(.82,rpm/spec.idleRpm));
      }
      if(rough&&layer.bank!=='wind'){
        rate*=1+rough*(.035*Math.sin(t*83)-.025);
        gain*=1+rough*.16*Math.sin(t*71);
      }
      if (engine?.running === false && layer.bank !== "wind") gain = 0;
      const response = layer.bank === "wind" ? 0.16 : layer.bank === "gsx750" ? 0.18 : tuning.response;
      layer.gain.gain.setTargetAtTime(
        gain,
        t,
        layer.bank !== "wind" && ((engine?.limiting && !layer.idle)||(mix===this&&this.plugMiss>0))
          ? 0.008
          : response,
      );
      // Keep the brief rebound audible even on banks with slow pitch smoothing.
      const shifting = engine?.shiftActive && !layer.idle && layer.bank === spec.audio;
      layer.source.playbackRate.setTargetAtTime(
        rate,
        t,
        shifting ? 0.009 : layer.bank === "wind" ? 0.2 : layer.bank === "gsx750" ? 0.06 : 0.03,
      );
    }
  }

  setHorn(held: boolean) {
    this.hornHeld = held;

    if (!held) {
      this.stopLocalHorn?.();
      this.stopLocalHorn = undefined;
    } else if (this.ready && !this.stopLocalHorn)
      this.stopLocalHorn = this.startHorn(this.effectsOutput!, 0.7,this.vehicle);
  }

  private startHorn(output: AudioNode, volume: number, vehicle?:VehicleId) {
    const c = this.ctx!,
      source = c.createBufferSource(),
      gain = c.createGain();

    const horn=this.hornFor(vehicle);
    source.buffer = horn?.buffer??this.hornBuffer!;
    if(horn){source.loopStart=horn.start;source.loopEnd=horn.end}
    source.loop = true;

    gain.gain.setValueAtTime(0, c.currentTime);
    gain.gain.linearRampToValueAtTime(volume, c.currentTime + 0.006);

    source.connect(gain);
    gain.connect(output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start();

    return () => {
      const now = c.currentTime;

      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.008);

      source.stop(now + 0.008);
    };
  }
}
