import * as T from 'three';
import {HEADLIGHT_TUNING} from './headlight';

// Bind the actual lamp transforms. Three updates these matrices after steering
// and suspension, immediately before drawing the frame.
const optics={
 signNight:{value:0},
 lampMatrix:{value:new T.Matrix4()},
 aimMatrix:{value:new T.Matrix4()},
 lampTint:{value:new T.Color(0)},
 beamLimits:{value:new T.Vector3()},
};

export function updateSignLight(light:T.SpotLight|undefined,night:number){
 optics.signNight.value=night;
 if(!light){optics.lampTint.value.setHex(0);return}
 optics.lampMatrix.value=light.matrixWorld;
 optics.aimMatrix.value=light.target.matrixWorld;
 optics.lampTint.value.copy(light.color).multiplyScalar(light.visible?light.intensity/HEADLIGHT_TUNING.intensity:0);
 optics.beamLimits.value.set(Math.cos(light.angle),Math.cos(light.angle*(1-light.penumbra)),light.distance);
}

export function reflectiveSign(map:T.Texture){
 const material=new T.MeshBasicMaterial({map});
 material.customProgramCacheKey=()=>'reflective-road-sign';
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,optics);
  const varyings='varying vec3 sheetPoint, sheetNormal, lampPoint, lampAim;\n';
  shader.vertexShader=varyings+'uniform mat4 lampMatrix, aimMatrix;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>',`#include <begin_vertex>
    sheetPoint=(modelMatrix*vec4(position,1.)).xyz;
    sheetNormal=normalize(mat3(modelMatrix)*normal);
    lampPoint=lampMatrix[3].xyz;
    lampAim=normalize(aimMatrix[3].xyz-lampPoint);`);
  shader.fragmentShader=varyings+'uniform float signNight; uniform vec3 lampTint, beamLimits;\n'+shader.fragmentShader.replace(
   '#include <map_fragment>',`#include <map_fragment>
    if(signNight>0.){
     vec3 ray=sheetPoint-lampPoint;
     float metres=max(.01,length(ray));
     ray/=metres;
     float cone=smoothstep(beamLimits.x,beamLimits.y,dot(ray,lampAim));
     float range=max(0.,1.-pow(metres/beamLimits.z,4.));
     float incidence=smoothstep(.15,.85,dot(-ray,sheetNormal));
     // The strongest return goes back towards the source, not a side camera.
     float alignment=1.-smoothstep(.004,.055,1.-dot(ray,normalize(sheetPoint-cameraPosition)));
     float gain=cone*range*range*incidence*alignment*2.4/(1.+metres*metres*.0008);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.042,.054,.078)+lampTint*gain,signNight);
    }`);
 };
 return material;
}
