import { MathUtils } from 'three';

const { smoothstep, lerp } = MathUtils;
export const frontSeconds = 19 * 60;

// Broken cloud cover lets sunlight through showers. Only storm fronts
// build a continuous cloud deck that hides the sun and its shafts.
function rainClouds(peak:number) {
  return .28 + .18 * peak + .54 * smoothstep(peak, .7, .97);
}

// A front is a pure function of the shared clock. Joining mid-storm also
// restores the wet road and the delay between lightning and thunder.
function random(seed: number) {
  let a = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

export type WeatherPreview = 'clear' | 'rain' | 'storm' | 'fog' | 'drying';

export function sampleWeather(timeMs: number, hour: number, elevation: number, preview?: WeatherPreview) {
  const seconds = timeMs / 1000;
  const index = Math.floor(seconds / frontSeconds);
  const seed = index * 13;
  const start = 120 + 185 * random(seed + 1);
  const duration = 155 + 135 * random(seed + 2);
  const t = seconds - index * frontSeconds - start;
  const peak = .32 + .68 * random(seed + 3);
  const bank = smoothstep(t, -110, 12) * (1 - smoothstep(t, duration - 12, duration + 95));
  let clouds = bank * rainClouds(peak);
  let rain = peak * smoothstep(t, 0, 44) * (1 - smoothstep(t, duration - 48, duration))
    * (.94 + .06 * Math.sin(t * .089));
  let wet = Math.min(1, peak * 1.35) * smoothstep(t, 0, 85)
    * (1 - smoothstep(t, duration - 18, duration + 130 + peak * 80));
  const dawn = smoothstep(hour, 1.5, 4.8) * (1 - smoothstep(hour, 6, 8.5));
  let mist = dawn * smoothstep(elevation, 65, 175);

  if (preview) {
    rain = preview === 'storm' ? 1 : preview === 'rain' ? .48 : 0;
    wet = preview === 'drying' ? .64 : rain > 0 ? 1 : 0;
    clouds = rain > 0 ? rainClouds(rain) : preview === 'drying' ? .26 : 0;
    mist = preview === 'fog' ? 1 : 0;
  }

  // A single soft pulse per strike. Its timestamp stays fixed across frames.
  const slot = Math.floor(seconds / 29);
  const strike = slot * 29 + 3 + 16 * random(slot);
  const age = seconds - strike;
  const strength = preview ? (preview === 'storm' ? 1 : 0)
    : smoothstep(peak, .69, .84) * smoothstep(t - age, 38, 60)
      * (1 - smoothstep(t - age, duration - 60, duration - 30));
  const flash = age >= 0 ? strength * Math.exp(-age * 4) : 0;
  const delay = lerp(1.1, 4.5, random(slot + 277));
  const thunderAge = age - delay;
  const thunder = thunderAge >= 0 ? strength * Math.exp(-thunderAge * .78)
    * (.8 + .2 * Math.cos(thunderAge * 6)) : 0;
  // Rain haze builds early. Local mountain fog can still be denser.
  const visibility = Math.max(mist, rain * (1.7 - .7 * rain));
  const label = rain > .68 ? 'Temporal' : rain > .03 ? 'Chuva' : mist > .3 ? 'Neblina'
    : wet > .12 ? 'Pista molhada' : clouds > .45 ? 'Nublado' : 'Céu limpo';
  const windDirection=seconds/1700+.4*Math.sin(seconds/350);
  const wind=(preview==='clear'?0:.65+bank*(.9+2.5*rain))*(.8+.2*Math.sin(seconds*.073));
  return {rain, wet, clouds, mist, visibility, flash, thunder, label,
    windX:Math.sin(windDirection)*wind,windZ:Math.cos(windDirection)*wind};
}

export type Weather = ReturnType<typeof sampleWeather>;
