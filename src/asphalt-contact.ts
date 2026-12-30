import {distances,stripeStyle} from './asphalt';
import {nearestTravelRoute,onCreekDeck} from './terrain';
import {junctions} from './road-junctions';
import {crossings,reservoirBridge} from './reservoir-bridge';

const fract=(v:number)=>v-Math.floor(v);
// Rounded tyre footprint. Ignore loose chips and hairline cracks in the shader.
function dip(x:number,z:number,radius:number,aspect:number){
 const f=Math.max(0,1-(x*x+(z*aspect)**2)/(radius*radius));
 return f*f*(3-2*f);
}

export function asphaltContact(x:number,z:number,y:number,moveX:number,moveZ:number){
 const n=nearestTravelRoute(x,z,y,12),{track,index}=n,half=track.width/2;
 if(n.distance>=half||track.surface==='terra'||track.cobbles)return 0;
 const a=track.points[index],b=track.points[index+1];
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
 if(!len)return 0;
 // Match the asphalt shader's survey coordinates and placement. Round the
 // seed to shader precision so the satellite doesn't change at a threshold.
 const s=distances(track)[index]+Math.hypot(n.x-a.x,n.z-a.z);
 const block=Math.floor(s/540),seed=fract(Math.fround(block*Math.fround(.618034)));
 const ds=s%540-180-170*seed-(block===0?23*(half-3):0);
 const travel=Math.hypot(moveX,moveZ);
 if(Math.abs(ds)>3+travel||stripeStyle(track,index)===4)return 0;
 const joins=junctions.get(track);
 if(joins&&(joins.has(index)||onCreekDeck(a.x,a.z)||
    (track===reservoirBridge.track&&crossings.some(c=>index>=c.first&&index<c.last))))return 0;
 const side=seed<.5?1:-1,variant=fract(Math.fround(seed*Math.fround(9.3)));
 const radius=.35+.24*fract(Math.fround(seed*Math.fround(4.7)));
 const lateral=((x-a.x)*dz-(z-a.z)*dx)/len-side*half*(.31+.36*seed);
 const across=(moveX*dz-moveZ*dx)/len,along=(moveX*dx+moveZ*dz)/len;
 // Integrate the tyre path so a fast wheel cannot skip the depression.
 const count=Math.min(24,Math.max(1,Math.ceil(travel/.16)));
 let depth=0;
 for(let i=0;i<count;i++){
  const t=(i+.5)/count,u=lateral-across*t,v=ds-along*t;
  const q=u+.17*Math.sin(v*7+block)*radius+.24*v*(variant-.5);
  const main=.024*dip(q,v,radius,.6+.42*variant);
  const small=variant>.38?.013*dip(u+(.32+.57*variant)*side,v+1.05+variant,radius*(.34+.32*variant),.74):0;
  depth+=Math.max(main,small);
 }
 return -depth/count;
}
