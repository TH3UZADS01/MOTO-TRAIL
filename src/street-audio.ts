type Point={x:number;y:number;z:number};
export type TrafficSound={position:Point;speed:number;truck:boolean};

// Each foot lands when its positive half of cos(phase) ends.
export function footLanded(before:number,after:number){
 return Math.floor(before/Math.PI+.5)!==Math.floor(after/Math.PI+.5);
}

// One short shoe contact, shared by both feet. No loop or cadence timer.
export function stepSample(ctx:AudioContext){
 const rate=ctx.sampleRate,buffer=ctx.createBuffer(1,Math.ceil(rate*.18),rate);
 const samples=buffer.getChannelData(0);
 let seed=37,grain=0;
 for(let i=0;i<samples.length;i++){
  const t=i/rate;
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  grain+=.32*(seed/2147483648-1-grain);
  const heel=Math.sin(2*Math.PI*(90*t+1.8*(1-Math.exp(-42*t))))*.46*Math.exp(-32*t);
  const sole=grain*(.42*Math.exp(-65*t)+.22*Math.exp(-((t-.047)**2)/.00055));
  samples[i]=Math.min(1,t/.003)*(heel+sole);
 }
 return buffer;
}

export function trafficMix(car:TrafficSound,listener:Point,right:ArrayLike<number>){
 const dx=car.position.x-listener.x,dy=car.position.y-listener.y,dz=car.position.z-listener.z;
 const distance=Math.hypot(dx,dy,dz),speed=Math.min(1,Math.abs(car.speed)/30);
 return {
  gain:Math.max(0,1-distance/60)**2/(1+distance/12)*(.28+.49*speed)*(car.truck?1.25:1),
  pan:Math.max(-1,Math.min(1,(dx*right[0]+dz*right[2])/Math.max(2,distance))),
  rate:(car.truck?.38:.55)+speed*.43,
 };
}

export function trafficVoice(ctx:AudioContext,buffer:AudioBuffer,out:AudioNode){
 const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
 const filter=ctx.createBiquadFilter();
 filter.frequency.value=1050;
 source.buffer=buffer;source.loop=true;gain.gain.value=0;
 source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(out);
 source.start(0,Math.random()*buffer.duration);
 return (volume:number,mix?:ReturnType<typeof trafficMix>)=>{
  const t=ctx.currentTime;
  gain.gain.setTargetAtTime(mix?volume*mix.gain:0,t,.08);
  if(!mix)return;
  pan.pan.setTargetAtTime(mix.pan,t,.055);
  source.playbackRate.setTargetAtTime(mix.rate,t,.12);
 };
}
