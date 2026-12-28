import * as T from 'three';
import type { Weather } from './weather';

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

export function updateWeatherMaterials(w: Weather, timeMs: number, horizon: T.Color,clearDay=0) {
  fairSky.value = clearDay;
  wetness.value = w.wet;
  skyColor.value.copy(horizon);
  cloudCover.value = w.clouds * (1 - w.mist);
  drift.value = (timeMs / 480000) % 1;
}

export function weatherSky(material: T.MeshBasicMaterial,solar:T.Vector4) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {weatherNoise:noise, cloudCover, drift, fairSky,solar:{value:solar}});
    shader.vertexShader = 'varying vec3 skyRay;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nskyRay = (modelMatrix*vec4(position,1.)).xyz-cameraPosition;')
      // Draw the sky last at the far plane. Opaque scenery can now reject
      // cloud fragments before shading, even beyond the sky sphere radius.
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z=gl_Position.w;');
    shader.fragmentShader = `
      varying vec3 skyRay;
      uniform sampler2D weatherNoise;
      uniform float cloudCover, drift, fairSky;
      uniform vec4 solar;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 ray = normalize(skyRay);
      float transmission=solar.w;
      if (ray.y > 0.) {
        vec2 uv = ray.xz / (ray.y + .12) * .055 + vec2(drift, 0.);
        if (fairSky > .001) {
          vec2 streak = uv * vec2(.65, 1.35);
          float haze = .68 * texture2D(weatherNoise, streak).r + .32 * texture2D(weatherNoise, streak * 3.).r;
          float wisps = smoothstep(.56, .85, haze) * smoothstep(.0, .18, ray.y);
          transmission*=1.-.55*wisps;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.91, .95, 1.), .65 * fairSky * wisps);
        }
        if (cloudCover > .001) {
        float n = texture2D(weatherNoise, uv).r * .55
                + texture2D(weatherNoise, uv * 2.).r * .28
                + texture2D(weatherNoise, uv * 5.).r * .12
                + texture2D(weatherNoise, uv * 12.).r * .05;
        float coverage = smoothstep(.23, .81, n);
        transmission*=1.-coverage*cloudCover;
        diffuseColor.rgb *= mix(1., 1.32 - .85 * coverage, cloudCover * smoothstep(0., .22, ray.y));
        }
      }
      // Angular distance keeps the solar disc fixed across cameras and view distances.
      vec3 offsetRay=ray-solar.xyz;
      float radius=length(offsetRay);
      float edge=max(.001,fwidth(radius));
      if(transmission>.001 && radius<.65){
        float noon=smoothstep(.02,.5,solar.y);
        vec3 gold=mix(vec3(1.,.39,.105),vec3(1.,.83,.55),noon);
        float core=1.-smoothstep(.014-edge,.016+edge,radius);
        float glow=2.1*exp(-radius*46.)+.52*exp(-radius*9.);
        // Sample the drifting cloud field along each angular sector of the corona.
        vec3 spoke=offsetRay/max(.002,radius);
        vec3 tangent=normalize(cross(solar.xyz,vec3(0.,0.,1.)));
        vec2 sector=vec2(dot(spoke,tangent),dot(spoke,cross(solar.xyz,tangent)));
        float scatter=texture2D(weatherNoise,sector*.092+vec2(drift,.37)).r;
        float rays=smoothstep(.36,.89,scatter)*.44*exp(-radius*6.)*smoothstep(.012,.055,radius);
        float fade=transmission*(1.-smoothstep(.42,.65,radius));
        diffuseColor.rgb+=gold*(glow+rays)*fade;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.3,1.16,1.02),core*transmission);
      }
    `);
  };
}

export function wetRoad(material: T.MeshStandardMaterial, dirt: boolean) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {bikeContact, weatherNoise:noise, wetness, skyColor, earth:{value:Number(dirt)}});
    shader.vertexShader = 'varying vec2 roadPosition;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nroadPosition = (modelMatrix * vec4(transformed, 1.)).xz;');
    shader.fragmentShader = `
      varying vec2 roadPosition;
      uniform sampler2D weatherNoise;
      uniform vec4 bikeContact;\n      uniform float wetness, earth;
      uniform vec3 skyColor;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float puddle = 0.;
      if (wetness > .001) {
        vec2 uv = roadPosition / 270.;
        float n = texture2D(weatherNoise, uv).r * .67
                + texture2D(weatherNoise, uv * 3.).r * .24
                + texture2D(weatherNoise, uv * 11.).r * .09;
        puddle = smoothstep(.83, .92, n + .26 * wetness) * wetness;
        diffuseColor.rgb *= 1. - wetness * (.34 + .21 * earth) - .18 * puddle;
      }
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
      outgoingLight += skyColor * sheen * (puddle * .58 + wetness * .075);
      #include <opaque_fragment>
    `);
  };
}
