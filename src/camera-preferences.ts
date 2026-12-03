export const cameraControls = {
 firstPersonFov: {label:'FOV', min:55, max:90, step:1, initial:70, unit:'°'},
 thirdPersonFov: {label:'FOV', min:40, max:75, step:1, initial:52, unit:'°'},
 firstPersonDistance: {label:'Frente / trás', min:-.08, max:.25, step:.01, initial:0, unit:' m'},
 firstPersonHeight: {label:'Altura', min:-.08, max:.25, step:.01, initial:0, unit:' m'},
 firstPersonTilt: {label:'Ângulo vertical', min:-12, max:12, step:1, initial:0, unit:'°'},
 cameraDistance: {label:'Frente / trás', min:-1, max:1, step:.05, initial:0, unit:' m'},
 cameraHeight: {label:'Altura', min:-.5, max:.8, step:.05, initial:0, unit:' m'},
 cameraTilt: {label:'Ângulo vertical', min:-12, max:12, step:1, initial:0, unit:'°'},
} as const;

export type CameraControl = keyof typeof cameraControls;
export type CameraPreferences = Record<CameraControl, number>;
export const cameraControlNames = Object.keys(cameraControls) as CameraControl[];

export function cameraValue(name:CameraControl,value:unknown){
 const {min,max,initial}=cameraControls[name];
 return typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):initial;
}
