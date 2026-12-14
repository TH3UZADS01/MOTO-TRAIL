import type { Weather } from './weather';

// Generate the stereo rain bed and low rumble once, only on the first shower.
// Playback follows the shared storm envelope, with no timers surviving a pause.
export class WeatherAudio {
  private rain: GainNode;
  private thunder: GainNode;
  constructor(private ctx:AudioContext, output:AudioNode) {
    const loop=(rumble:boolean)=>{
      const rate=24000, buffer=ctx.createBuffer(2,rate*5,rate);
      for(let channel=0;channel<2;channel++){
        const data=buffer.getChannelData(channel);
        let low=0,mid=0,hit=0;
        for(let i=0;i<data.length;i++){
          const noise=Math.random()*2-1;
          low+=.032*(noise-low);
          mid+=.55*(noise-mid);
          hit=Math.random()<.002 ? .7 : hit*.987;
          const fade=Math.min(1,i/240,(data.length-i)/240);
          data[i]=fade*(rumble ? Math.tanh(low*4) : (mid-low)*(.46+hit)+low*.52);
        }
      }
      const gain=ctx.createGain(), source=ctx.createBufferSource();
      gain.gain.value=0;
      source.buffer=buffer;
      source.loop=true;
      source.connect(gain);
      gain.connect(output);
      source.start();
      return gain;
    };
    this.rain=loop(false);
    this.thunder=loop(true);
  }

  update(w:Weather|undefined,volume:number,sheltered:boolean,washing=false) {
    const now=this.ctx.currentTime;
    this.rain.gain.setTargetAtTime(((w?.rain??0)*(sheltered ? .21 : .52)+(w&&washing?.72:0))*volume,now,.12);
    this.thunder.gain.setTargetAtTime((w?.thunder??0)*volume*.94,now,.055);
  }
}
