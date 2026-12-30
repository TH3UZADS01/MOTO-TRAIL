import * as T from 'three';
import {sampleWeather, type WeatherPreview} from './weather';
import {weatherSky, updateWeatherMaterials} from './weather-materials';
import {dayMs,hourOfDay,startHour,startTime} from './world-clock';
export const DAY_TUNING={cycleSeconds:dayMs/1000,startHour,sunIntensity:2.6,moonIntensity:.35,nightAmbient:.34,dayAmbient:.95};
export function sampleDay(timeMs:number){const hour=hourOfDay(timeMs+startTime),angle=(hour-6)/24*Math.PI*2,elevation=Math.sin(angle),daylight=T.MathUtils.smoothstep(elevation,-.12,.22),night=1-T.MathUtils.smoothstep(elevation,-.08,.12);return {hour,angle,elevation,daylight,night}}
const colors={
 dayFog:new T.Color(0xb5d3fa),seaFog:new T.Color(0xabe2f6),nightFog:new T.Color(0x111e32),
 solarGlow:new T.Color(0xff921f),twilight:new T.Color(0x492c67),
 lowSun:new T.Color(1.35,.34,.085),warmSky:new T.Color(1.25,.48,.19),warmBounce:new T.Color(.54,.19,.075),
 gold:new T.Color(0xffc078),dusk:new T.Color(0xe8a47b),daySky:new T.Color(0x246ec5),nightSky:new T.Color(0x071327),
 sun:new T.Color(0xffebce),duskSun:new T.Color(0xffa367),moon:new T.Color(0x91b6ed),
 skyLight:new T.Color(0xc6dfff),bounce:new T.Color(0x969080),
};
export function skyGradient(g:T.BufferGeometry,horizon=colors.dayFog,zenith=colors.daySky,clearDay=1){
 const {position,color}=g.attributes,col=new T.Color();
 for(let i=0;i<position.count;i++){
  const h=Math.max(0,position.getY(i)/440);
  const blend=T.MathUtils.lerp(T.MathUtils.smoothstep(h,0,.85),1-(1-h)**5,clearDay);
  col.copy(horizon).lerp(zenith,blend);
  color.setXYZ(i,col.r,col.g,col.b);
 }
 color.needsUpdate=true;
}
type TerrainHeight=(x:number,z:number)=>number;

// Trace the actual solar direction, independently of the local shadow camera.
// Sample nearby banks at half a terrain cell and distant ridges more sparsely.
export function terrainSunlight(height:TerrainHeight,x:number,y:number,z:number,sun:T.Vector3){
 const horizontal=Math.hypot(sun.x,sun.z);
 if(sun.y<=0||horizontal<.0001)return 1;
 const dx=sun.x/horizontal,dz=sun.z/horizontal,slope=sun.y/horizontal;
 let visibility=1;
 for(let d=4;d<=6144;d+=Math.max(4,d*.035)){
  const ray=y+.6+slope*d;
  if(ray>1500)break; // Above the highest terrain in the Vale.
  const clearance=ray-height(x+dx*d,z+dz*d);
  // A soft edge keeps a moving rider from snapping between light and shade.
  const edge=.45+d*.006;
  visibility=Math.min(visibility,T.MathUtils.smoothstep(clearance,-edge,edge));
  if(visibility===0)break;
 }
 return visibility;
}
export class DayCycle {
 private solarGlow={value:0};
 sunlight=1;
 weather=sampleWeather(0,startHour,0);
 private readonly overcast=new T.Color();
  private readonly daytimeCloud=new T.Color(0x9babb6);
 private focus=new T.Vector3();private solar=new T.Vector4();private lunar={value:0};private stars:T.Points;private direction=new T.Vector3();private horizon=new T.Color();private zenith=new T.Color();
 state=sampleDay(0);private lastSky=-Infinity;
 constructor(private scene:T.Scene,private key:T.DirectionalLight,private ambient:T.HemisphereLight,private sky:T.Mesh,private terrain?:TerrainHeight){
  weatherSky(sky.material as T.MeshBasicMaterial,this.solar,this.lunar,this.solarGlow);
  const positions:number[]=[];let seed=724;for(let i=0;i<180;i++){seed=(seed*1664525+1013904223)>>>0;const a=seed/4294967296*Math.PI*2;seed=(seed*1664525+1013904223)>>>0;const y=.12+seed/4294967296*.88,r=Math.sqrt(1-y*y);positions.push(Math.cos(a)*r*400,y*400,Math.sin(a)*r*400)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));this.stars=new T.Points(g,new T.PointsMaterial({color:0xdce8ff,size:1.3,transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false}));this.stars.userData.noShadow=true;scene.add(this.stars);
 }
 update(timeMs:number,x:number,y:number,z:number,coast:number,fogFar:number,weatherTime=timeMs,preview?:WeatherPreview,reducedMotion=false){
  const s=this.state=sampleDay(timeMs),t=DAY_TUNING;this.direction.set(Math.cos(s.angle)*.85,s.elevation,Math.cos(s.angle)*.45).normalize();
  this.focus.set(x,y,z);this.stars.position.set(x,y,z);(this.stars.material as T.PointsMaterial).opacity=(1-s.daylight)*.7;
  // Reuse the existing shadow-casting directional light for sun OR moon.
  this.key.position.copy(this.direction).multiplyScalar(s.elevation>=0?140:-140);this.key.position.y=Math.max(12,this.key.position.y);this.key.position.add(this.focus);this.key.target.position.set(x,y,z);
  const sunPower=T.MathUtils.smoothstep(s.elevation,0,.3),moonPower=T.MathUtils.smoothstep(-s.elevation,0,.25);
  this.sunlight=this.terrain&&sunPower>0?terrainSunlight(this.terrain,x,y,z,this.direction):1;
  this.key.intensity=t.sunIntensity*sunPower*this.sunlight+t.moonIntensity*moonPower;
  this.key.color.copy(s.elevation>=0?colors.duskSun:colors.moon);if(s.elevation>=0)this.key.color.lerp(colors.sun,sunPower);
  this.ambient.intensity=T.MathUtils.lerp(t.nightAmbient,t.dayAmbient,s.daylight);
  this.ambient.color.setHex(0x9cb8df).lerp(colors.skyLight,s.daylight);
  this.ambient.groundColor.setHex(0x233047).lerp(colors.bounce,s.daylight);
  this.horizon.copy(colors.dayFog).lerp(colors.seaFog,coast*.6).lerp(colors.dusk,(1-Math.abs(s.elevation))*s.daylight*.35).lerp(colors.nightFog,1-s.daylight);this.zenith.copy(colors.nightSky).lerp(colors.daySky,s.daylight);
  const golden=s.daylight*(1-T.MathUtils.smoothstep(s.elevation,.08,.47));
  this.horizon.lerp(colors.gold,.84*golden);
  const w=this.weather=sampleWeather(weatherTime,s.hour,y,preview);
  const flash=reducedMotion?0:w.flash;
  const obscured=Math.max(w.clouds,w.mist*.85);
  // Match dawn and dusk by solar elevation, even when a ridge hides the disc.
  const glow=(1-T.MathUtils.smoothstep(s.elevation,.115,.5))
    *T.MathUtils.smoothstep(s.elevation,-.115,.035);
  this.solarGlow.value=glow*(1-obscured);
  this.horizon.lerp(colors.solarGlow,glow);
  this.zenith.lerp(colors.twilight,glow*.83);
  this.key.intensity*=1-.87*obscured;
  this.ambient.intensity+=.16*obscured*s.daylight+.85*flash;
  const diskScale=1-T.MathUtils.smoothstep(obscured,.15,.65);
  this.solar.set(this.direction.x,this.direction.y,this.direction.z,this.sunlight*diskScale*T.MathUtils.smoothstep(s.elevation,-.04,.05));
  this.lunar.value=diskScale*T.MathUtils.smoothstep(-s.elevation,0,.12);
  (this.stars.material as T.PointsMaterial).opacity*=1-obscured;
  this.overcast.setHex(0x192538).lerp(this.daytimeCloud,s.daylight);
  this.horizon.lerp(this.overcast,obscured).addScalar(flash*.24);
  this.zenith.lerp(this.overcast.multiplyScalar(.43),w.clouds).lerp(this.horizon,w.mist*.88).addScalar(flash*.4);
  // Mix the actual sky after cloud, mist and coastal tinting. Retain cool
  // diffuse light under the canopy even when the sun is below the horizon.
  this.ambient.color.lerp(this.zenith,.23*s.daylight).lerp(this.horizon,.22*s.daylight);
  this.ambient.groundColor.lerp(this.horizon,.18*s.daylight+.06);
  // The sun, skylight and ground bounce share the sky's timing. Keep some
  // cool fill in shade, and leave moonlight and the night palette alone.
  const warmth=.32*this.solarGlow.value*s.daylight;
  if(s.elevation>0)this.key.color.lerp(colors.lowSun,warmth);
  this.ambient.color.lerp(colors.warmSky,.84*warmth);
  this.ambient.groundColor.lerp(colors.warmBounce,.8*warmth);
  this.ambient.intensity*=1.32+.12*(1-s.daylight);
  this.key.intensity*=1-.08*sunPower;
  const fog=this.scene.fog as T.Fog;
  fog.color.copy(this.horizon);
  fog.near=T.MathUtils.lerp(T.MathUtils.lerp(65,150,s.daylight),9,w.visibility);
  // Interpolate extinction so even a long mountain view closes in smoothly.
  const clearFar=fogFar*T.MathUtils.lerp(.72,1,s.daylight);
  fog.far=1/T.MathUtils.lerp(1/clearFar,1/115,w.visibility*w.visibility);
  (this.scene.background as T.Color).copy(this.horizon);
  const clearDay=sunPower*(1-obscured);
  updateWeatherMaterials(w,weatherTime,this.horizon,clearDay);
  // Sky has only ~560 vertices; recolor at 5 Hz, not every frame.
  if(Math.abs(weatherTime-this.lastSky)>200||flash>.015){
   this.lastSky=weatherTime;
   skyGradient(this.sky.geometry,this.horizon,this.zenith,clearDay);
  }
  const skyScale=Math.min(1,fogFar/445);
  this.sky.scale.setScalar(skyScale);
  this.stars.scale.setScalar(skyScale);
  this.sky.position.set(x,y,z);return s;
 }
}
