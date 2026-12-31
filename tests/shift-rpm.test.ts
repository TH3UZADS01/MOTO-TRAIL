import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Powertrain} from '../src/powertrain';
import {AUDIO_ASSETS, Sound} from '../src/audio';
import {getVehicle} from '../src/vehicles';

const spec = getVehicle('africaTwin');
test('gearbox clicks once per engaged gear, including neutral, engine off and automatic changes',()=>{
  const e=new Powertrain(),heard:number[]=[];
  e.onGearShift=()=>heard.push(e.gear);
  const shift=(direction:1|-1)=>e.requestShift(direction,0,spec,spec.maxSpeed);
  assert.ok(shift(-1));
  assert.equal(shift(1),false);
  e.pushShiftTick(1);
  assert.equal(shift(-1),false);
  assert.ok(shift(1));
  e.pushShiftTick(1);
  const tick=(speed:number)=>e.update(1/60,speed,spec,spec.maxSpeed,1,0,false,true);
  tick(e.speedAtRpm(spec.redlineRpm-100,spec));
  e.pushShiftTick(1);
  tick(0);
  e.stop();
  e.pushShiftTick(1);
  assert.ok(shift(1));
  assert.deepEqual(heard,[0,1,2,1,2]);
});
// Three swings and the end of the pulse at 700 ms, in 30 Hz frames.
const sampleFrames = [5, 11, 17, 21];

test('upshift dips, rebounds and settles at the new RPM without moving the torque curve', () => {
  for (const automatic of [false, true]) {
    for (const hz of [30, 60, 120]) {
      const e = new Powertrain();
      const speed = e.speedAtRpm(spec.redlineRpm - 100, spec);
      const tick = () => e.update(1/hz, speed, spec, spec.maxSpeed, 1, 0, false, automatic);
      if (!automatic) assert.ok(e.requestShift(1, speed, spec, spec.maxSpeed));
      let ticks = 0;
      do { tick(); } while (e.gear === 1 && ++ticks < hz);
      assert.equal(e.gear, 2);
      const target = e.estimatedRpm(spec, speed);
      const samples: number[] = [];
      const endFrame = 7*hz/10;
      for (let i = 1; i <= endFrame; i++) {
        if (i > 1) tick();
        assert.equal(e.rpm, target);
        assert.equal(e.torqueRpm, target);
        assert.ok(!e.cutting && !e.limiting);
        assert.equal(e.shiftActive, i < endFrame);
        if (sampleFrames.includes(i*30/hz)) samples.push(e.indicatedRpm - target);
      }
      const [dip, rebound, settle, end] = samples;
      assert.ok(dip < -800 && rebound > 580 && rebound < -dip);
      assert.ok(settle < -200 && -settle < rebound);
      assert.equal(end, 0);
      assert.equal(e.shiftActive, false);
    }
  }
});

test('another gear can engage during the longer rebound and starts its own pulse', () => {
  const e = new Powertrain();
  const speed = e.speedAtRpm(8100, spec);
  const tick = () => e.update(1/60, speed, spec, spec.maxSpeed, 1, 0, false, false);
  assert.ok(e.requestShift(1, speed, spec, spec.maxSpeed));
  for (let i = 0; i < 14; i++) tick();
  assert.ok(e.shiftActive && e.indicatedRpm < e.rpm);
  assert.ok(e.requestShift(1, speed, spec, spec.maxSpeed));
  for (let i = 0; i < 12; i++) tick();
  assert.equal(e.gear, 3);
  assert.ok(e.indicatedRpm < e.rpm);
  for (let i = 0; i < 30; i++) tick();
  assert.equal(e.indicatedRpm, e.rpm);
  assert.equal(e.shiftActive, false);
});

test('manual downshift waits for clutch engagement, respects auto-blip and stops with the engine', () => {
  for (const blip of [true, false]) {
    const e = new Powertrain();
    e.autoBlip = blip;
    e.gear = 2;
    const speed = e.speedAtRpm(6500, spec, 1);
    const tick = (lever: number) => e.update(1/60, speed, spec, spec.maxSpeed, 0, 0, false, false, lever);
    assert.ok(e.requestShift(-1, speed, spec, spec.maxSpeed));
    assert.equal(e.revMatchSequence, Number(blip));
    for (let i = 0; i < 20; i++) {
      tick(1);
      assert.equal(e.indicatedRpm, e.rpm);
    }
    for (let i = 0; i < 12; i++) tick(0);
    assert.ok(e.indicatedRpm > e.rpm && e.indicatedRpm <= spec.redlineRpm);
    e.stop();
    assert.equal(e.indicatedRpm, 0);
    assert.equal(e.shiftActive, false);
  }
});

test('neutral, stationary changes and refused shifts leave the tach steady', () => {
  const e = new Powertrain();
  for (const direction of [-1, 1, 1] as const) {
    assert.ok(e.requestShift(direction, 0, spec, spec.maxSpeed));
    for (let i = 0; i < 20; i++) {
      e.update(1/60, 0, spec, spec.maxSpeed, 0, 0, false, false);
      assert.equal(e.shiftActive, false);
    }
  }
  const speed = e.speedAtRedline(spec, 1) * 1.1;
  assert.equal(e.requestShift(-1, speed, spec, spec.maxSpeed), false);
  e.update(1/60, speed, spec, spec.maxSpeed, 1, 0, false, false);
  assert.equal(e.indicatedRpm, e.rpm);
});

test('engine pitch follows the indicated RPM through the bounce without modulating wind', () => {
  const sound = new Sound();
  sound.vehicle = spec.id;
  sound.ctx = {currentTime: 1} as AudioContext;
  sound.ready = true;
  const param = () => ({value: 0, setTargetAtTime(v: number) { this.value = v; }});
  const layers = AUDIO_ASSETS.filter(a => a.bank === spec.audio || a.bank === 'wind')
    .map(a => ({...a, gain: {gain: param()}, filter: {frequency: param()}, source: {playbackRate: param()}}));
  sound.layers = layers as unknown as Sound['layers'];
  const e = new Powertrain();
  const speed = e.speedAtRpm(8100, spec);
  e.requestShift(1, speed, spec, spec.maxSpeed);
  const rates: number[] = [];
  for (let i = 1; i <= 42; i++) {
    e.update(1/60, speed, spec, spec.maxSpeed, 1, 0, false, false);
    sound.update(speed, e.gear, 1, false, 0, e);
    if (sampleFrames.includes(i/2)) rates.push(layers.find(l => l.bank === spec.audio && l.load)!.source.playbackRate.value);
    assert.equal(layers.find(l => l.bank === 'wind')!.source.playbackRate.value, 1);
  }
  assert.ok(rates[0] < rates[3] && rates[1] > rates[3] && rates[2] < rates[3]);
});
