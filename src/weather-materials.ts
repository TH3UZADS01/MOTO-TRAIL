import * as T from 'three';
import type { Weather } from './weather';
import {surfaceRain,rainShader,groundImpacts} from './surface-rain';

// Tileable value noise, shared by the moving cloud bank and stationary puddles.
function makeNoise() {
  const size = 128;
  const data = new Uint8Array(size * size);
  let seed = 2173;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const map = new T.DataTexture(data, size, size, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const noise = {value: makeNoise()};
// Bike footprint in metres. An empty contact vector disables it in flight.
export const puddleOrigin={value:new T.Vector2()};
export const bikeContact={value:new T.Vector4()};
const wetness = {value: 0};

// Trees and boulders use the same rain state as the road, without puddles.
export function wetScenery(material:T.MeshStandardMaterial,moss:boolean,leaves:boolean){
 material.customProgramCacheKey=()=>moss?'mossy-rock':leaves?'wet-leaves':'wet-scenery';
 material.onBeforeCompile=shader=>{
  if(leaves)shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
   #include <aomap_fragment>
   // The lower faces inside each crown see less sky.
   reflectedLight.indirectDiffuse*=.82+.18*dot(normal,viewMatrix[1].xyz);
  `);
  shader.uniforms.sceneryWet=wetness;
  shader.fragmentShader='uniform float sceneryWet;\n'+shader.fragmentShader.replace(
   '#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    ${moss?`
     float mossCoverage=texelRoughness.b;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.082,.153,.029)*(.65+texelRoughness.r*.45),mossCoverage*.87);
     roughnessFactor=mix(roughnessFactor,.97,mossCoverage);
    `:''}
    diffuseColor.rgb*=1.-sceneryWet*${leaves?'.12':'.32'};
    roughnessFactor*=1.-sceneryWet*${leaves?'.32':'.55'};
   `);
 };
}
const skyColor = {value: new T.Color()};
const cloudCover = {value: 0};
const fairSky = {value: 0};
const drift = {value: 0};
export const cloudUniforms={weatherNoise:noise,cloudCover,drift,fairSky};
// Sky shading and the light mask must agree on the moving gaps in the clouds.
export const cloudShader=`
 uniform sampler2D weatherNoise;
 uniform float cloudCover,drift,fairSky;
 vec2 cloudField(vec3 ray){
  if(ray.y<=0.)return vec2(0.);
  vec2 uv=ray.xz/(ray.y+.12)*.055+vec2(drift,0.);
  vec2 clouds=vec2(0.);
  if(fairSky>.001){
   vec2 streak=uv*vec2(.65,1.35);
   float haze=.68*texture2D(weatherNoise,streak).r+.32*texture2D(weatherNoise,streak*3.).r;
   clouds.x=smoothstep(.56,.85,haze)*smoothstep(.0,.18,ray.y);
  }
  if(cloudCover>.001){
   float n=texture2D(weatherNoise,uv).r*.55+texture2D(weatherNoise,uv*2.).r*.28
          +texture2D(weatherNoise,uv*5.).r*.12+texture2D(weatherNoise,uv*12.).r*.05;
   clouds.y=smoothstep(.23,.81,n);
  }
  return clouds;
 }`;

export function updateWeatherMaterials(w: Weather, timeMs: number, horizon: T.Color,clearDay=0) {
  fairSky.value = clearDay;
  wetness.value = w.wet;
  skyColor.value.copy(horizon);
  cloudCover.value = w.clouds * (1 - w.mist);
  drift.value = (timeMs / 480000) % 1;
}

// Share the PNG between cameras. Decode at the size needed by the sky,
// keeping the full-resolution source off the GPU.
const moonMap={value:null as T.Texture|null};
function loadMoon(){
  if(moonMap.value || typeof document==='undefined')return;
  const url='/moon.png';
  if(typeof createImageBitmap==='function'){
    const texture=moonMap.value=new T.Texture();
    new T.ImageBitmapLoader().setOptions({
      resizeWidth:256,resizeHeight:256,resizeQuality:'high',imageOrientation:'flipY',premultiplyAlpha:'none'
    }).load(url,bitmap=>{
      texture.image=bitmap;
      texture.needsUpdate=true;
    });
  }else moonMap.value=new T.TextureLoader().load(url);
  moonMap.value.colorSpace=T.SRGBColorSpace;
}

export function weatherSky(material: T.MeshBasicMaterial,solar:T.Vector4,lunar:{value:number},solarGlow:{value:number}) {
  loadMoon();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {...cloudUniforms,solar:{value:solar},lunar,moonMap,solarGlow});
    shader.vertexShader = 'varying vec3 skyRay;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nskyRay = (modelMatrix*vec4(position,1.)).xyz-cameraPosition;')
      // Draw the sky last at the far plane. Opaque scenery can now reject
      // cloud fragments before shading, even beyond the sky sphere radius.
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z=gl_Position.w;');
    shader.fragmentShader = `
      varying vec3 skyRay;
      uniform sampler2D moonMap;
      uniform float lunar,solarGlow;
      ${cloudShader}
      uniform vec4 solar;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 ray = normalize(skyRay);
      vec2 clouds=cloudField(ray);
      float transmission=(1.-.55*clouds.x*fairSky)*(1.-clouds.y*cloudCover);
      vec3 cloudTint=vec3(.91,.95,1.);
      if(solarGlow>.001){
        float sunward=smoothstep(-.25,.96,dot(ray.xz,solar.xz));
        float band=smoothstep(0.,.16,ray.y)*(1.-smoothstep(.21,.72,ray.y));
        vec3 ember=mix(vec3(.81,.075,.055),vec3(1.,.205,.012),sunward);
        diffuseColor.rgb=mix(diffuseColor.rgb,ember,solarGlow*band*(.62+.38*sunward));
        cloudTint=mix(cloudTint,vec3(1.,.47,.12),solarGlow);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,cloudTint,.65*fairSky*clouds.x);
      diffuseColor.rgb*=mix(1.,1.32-.85*clouds.y,cloudCover*smoothstep(0.,.22,ray.y));
      // Angular distance keeps the solar disc fixed across cameras and view distances.
      vec3 offsetRay=ray-solar.xyz;
      float radius=length(offsetRay);
      float edge=max(.001,fwidth(radius));
      if(solar.w>.001 && radius<.65){
        float noon=smoothstep(.02,.5,solar.y);
        vec3 gold=mix(vec3(1.,.39,.105),vec3(1.,.83,.55),noon);
        float core=1.-smoothstep(.014-edge,.016+edge,radius);
        float glow=1.65*exp(-radius*55.)+.27*exp(-radius*10.);
        float fade=solar.w*transmission*(1.-smoothstep(.42,.65,radius));
        diffuseColor.rgb+=gold*glow*fade;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.3,1.16,1.02),core*solar.w*transmission);
      }
      if(lunar>.001){
        // The moon follows the night light, opposite the sun. A fixed axis
        // perpendicular to its orbit keeps the texture upright at the zenith.
        vec3 moon=-solar.xyz;
        float distanceToMoon=length(ray-moon);
        if(distanceToMoon<.36){
          float visibility=lunar*transmission*smoothstep(-.01,.035,ray.y);
          float rim=max(0.,distanceToMoon-.036);
          float halo=.23*exp(-rim*105.)+.085*exp(-rim*18.);
          diffuseColor.rgb+=vec3(.50,.72,1.)*halo*visibility*(1.-smoothstep(.24,.36,distanceToMoon));
          if(distanceToMoon<.040){
            vec3 right=normalize(vec3(.45,0.,-.85));
            vec3 up=cross(right,moon);
            vec2 uv=.5+vec2(dot(ray,right),dot(ray,up))/.080;
            vec4 disk=texture2D(moonMap,uv);
            vec3 silver=vec3(.13,.16,.21)+disk.rgb*vec3(1.25,1.32,1.42);
            float limb=1.-smoothstep(.035,.037,distanceToMoon);
            diffuseColor.rgb=mix(diffuseColor.rgb,silver,disk.a*visibility*limb);
          }
        }
      }
    `);
  };
}

export function wetRoad(material: T.MeshStandardMaterial, dirt: boolean, impactsOnly=false, rutted=false) {
  material.customProgramCacheKey=()=>rutted?'rain-ruts':impactsOnly?'rain-terrain':'rain-road';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {...surfaceRain,bikeContact,puddleOrigin, weatherNoise:noise, wetness, skyColor, earth:{value:Number(dirt)}});
    shader.vertexShader = 'varying vec2 roadPosition;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nroadPosition = (modelMatrix * vec4(transformed, 1.)).xz;');
    if(rutted){
      shader.vertexShader='attribute vec3 profile; varying vec3 pathProfile;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npathProfile=profile;');
      shader.fragmentShader='uniform vec2 puddleOrigin; varying vec3 pathProfile;\n'+shader.fragmentShader;
    }
    if(impactsOnly){
      // Absorbent ground gets a brief impact without the road's reflective film.
      shader.fragmentShader=rainShader+'varying vec2 roadPosition;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          const float earth=1.,puddle=0.;
          ${groundImpacts}
          #include <opaque_fragment>
        `);
      return;
    }
    shader.fragmentShader = `
      ${rainShader}
      varying vec2 roadPosition;
      uniform sampler2D weatherNoise;
      uniform vec4 bikeContact;\n      uniform float wetness, earth;
      uniform vec3 skyColor;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float puddle = 0.;
      ${rutted?`
      float lateral=abs(pathProfile.x);
      float groove=lateral-.41-.034*sin(pathProfile.y*.93+sign(pathProfile.x));
      float lane=1.-smoothstep(.058,.18,abs(groove));
      float edge=smoothstep(.65,.94,lateral);
      float distanceFade=1.-smoothstep(32.,68.,distance(roadPosition,puddleOrigin));
      float grain=texture2D(weatherNoise,roadPosition*.38).r;
      float rutDepth=pathProfile.z+.23*(grain-.5);
      float tread=abs(fract(pathProfile.y*4.5+abs(groove)*3.)-.5);
      float stamp=(1.-smoothstep(.065,.16,tread))*lane*(1.-smoothstep(7.,19.,length(vViewPosition)));
      float stone=smoothstep(.53,.65,texture2D(weatherNoise,roadPosition*1.6).r);
      diffuseColor.rgb*=1.12-.32*lane-.16*stamp-.19*pathProfile.z+.14*(grain-.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.23,.155)*(.54+stone),edge*.64);
      if(wetness>.001){
        diffuseColor.rgb*=1.-.48*wetness;
        if(distanceFade>0.){
          float fill=rutDepth+.55*wetness;
          float mud=smoothstep(.77,1.08,fill)*wetness*distanceFade;
          diffuseColor.rgb*=1.-.59*mud;
          puddle=smoothstep(1.01,1.16,fill)*distanceFade*smoothstep(.15,.55,wetness);
        }
      }
      `:`
      if (wetness > .001) {
        vec2 uv = roadPosition / 270.;
        float n = texture2D(weatherNoise, uv).r * .67
                + texture2D(weatherNoise, uv * 3.).r * .24
                + texture2D(weatherNoise, uv * 11.).r * .09;
        puddle = smoothstep(.83, .92, n + .26 * wetness) * wetness;
        diffuseColor.rgb *= 1. - wetness * (.34 + .21 * earth) - .18 * puddle;
      }
      `}
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor *= mix(1., .52 + earth * .2, wetness);
      roughnessFactor = mix(roughnessFactor, .17, puddle);
    `).replace('#include <normal_fragment_maps>', `
      vec3 dryPlaneNormal = normal;
      #include <normal_fragment_maps>
      normal = normalize(mix(normal, dryPlaneNormal, puddle * .9));
    `).replace('#include <opaque_fragment>', `
      vec2 offset=roadPosition-bikeContact.xy;
      if(dot(offset,offset)<2.56 && dot(bikeContact.zw,bikeContact.zw)>.5){
        float along=dot(offset,bikeContact.zw);
        float across=dot(offset,vec2(bikeContact.w,-bikeContact.z));
        vec2 body=vec2(across*1.65,along*.78);
        vec2 tyre=vec2(across*5.,(abs(along)-.66)*3.4);
        outgoingLight*=1.-.36*max(0.,1.-dot(body,body))-.48*max(0.,1.-dot(tyre,tyre));
      }
      // Schlick approximation for reflected skylight. Three's specular
      // lighting above also responds to real headlamps at the new roughness.
      float grazing = 1. - saturate(dot(normalize(vViewPosition), normal));
      float sheen = .028 + .74 * pow(grazing, 5.);
      ${rutted?`
      if(puddle>0.){
        vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float cloud=texture2D(weatherNoise,reflected.xz*.58+roadPosition*.003).r;
        vec3 sky=skyColor*(.52+.48*cloud+.14*reflected.y);
        outgoingLight=mix(outgoingLight,sky,puddle*(.32+.28*grazing));
      }`:''}
      outgoingLight += skyColor * sheen * (puddle * .58 + wetness * .075);
      ${groundImpacts}
      #include <opaque_fragment>
    `);
  };
}
