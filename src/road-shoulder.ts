import type {Track} from './map-layout';
import {roadBed} from './terrain';

export const hasGuardrail=(track:Track)=>track.id==='serra-cobre'||track.id==='aguias-serra';

// Each two-segment rail is placed on the downhill side. Road events can
// be proposed before the chunk containing the physical rail is loaded.
export function guardrailSide(track:Track,i:number){
 const {points,width}=track;
 const p=points[i],a=points[Math.max(0,i-1)],b=points[i+1];
 const scale=(width/2+22)/Math.hypot(b.x-a.x,b.z-a.z);
 const x=(b.z-a.z)*scale,z=(a.x-b.x)*scale;
 return roadBed(p.x+x,p.z+z)<roadBed(p.x-x,p.z-z)?1:-1;
}
