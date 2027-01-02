import {overlapsHeight,type Obstacle} from './obstacle';
import type {VehicleId,VehicleSpec} from './vehicles';

export const BIG_ROCK_SPEED=35/3.6;
// Radius and tread half-width (metres), measured on the outer 10% of
// each rolling mesh. Hubs, sprockets and gearing radii are not tyre bounds.
const tyres:Record<VehicleId,[number,number,number,number]>={
 // rear radius, rear half-width, front radius, front half-width
 sahara:[.326,.062,.363,.052],cg150:[.310,.061,.307,.058],
 pop:[.257,.030,.275,.030],cub:[.320,.039,.320,.029],
 urban:[.304,.045,.304,.039],caloi:[.221,.043,.221,.043],
 gsx750:[.311,.088,.291,.051],twister:[.314,.082,.290,.050],
 r1200gs:[.327,.068,.319,.068],africaTwin:[.330,.056,.340,.046],
 xt660r:[.318,.080,.347,.060],saveiro:[.298,.099,.298,.099],tiger660:[.315,.09,.300,.06],tiger800:[.320,.067,.350,.049],
 yz450f:[.335,.069,.35,.051],crf450r:[.335,.069,.35,.051],ktm450:[.341,.061,.344,.059],harley:[.296,.046,.312,.046],
 xj6:[.307,.071,.292,.053],r15:[.296,.066,.285,.047],biz:[.252,.041,.270,.035]
};
const clamp=(n:number,r:number)=>Math.max(-r,Math.min(r,n));

// A single sweep across the whole frame, including rounded box corners.
// The returned normal points away from the obstacle in world coordinates.
function sweep(o:Obstacle,x:number,z:number,dx:number,dz:number,r:number){
 const c=Math.cos(o.angle??0),s=Math.sin(o.angle??0);
 const a=(x-o.x)*c-(z-o.z)*s,b=(x-o.x)*s+(z-o.z)*c;
 const u=dx*c-dz*s,v=dx*s+dz*c;
 const hx=o.halfX??0,hz=o.halfZ??0;
 let time=Infinity,nx=0,nz=0;
 function contact(t:number,i:number,j:number){
  if(t<0||t>1||t>=time||i*u+j*v>=-1e-10)return;
  time=t;nx=i*c+j*s;nz=j*c-i*s;
 }
 function round(i:number,j:number,radius:number){
  const px=a-i,pz=b-j,len=u*u+v*v,dot=px*u+pz*v;
  if(dot>=0)return;
  const det=dot*dot-len*(px*px+pz*pz-radius*radius);
  if(det<=0)return;
  const t=Math.max(0,(-dot-Math.sqrt(det))/len);
  const xx=px+t*u,zz=pz+t*v,d=Math.hypot(xx,zz);
  if(d>0)contact(t,xx/d,zz/d);
 }
 if(o.trail){
  // Sweep in the same elliptical footprint used by the rolling surface.
  const rx=hx*.94+r,rz=hz*.94+r;
  const du=u/rx,dv=v/rz,px=a/rx,pz=b/rz;
  const dot=px*du+pz*dv,len=du*du+dv*dv;
  const det=dot*dot-len*(px*px+pz*pz-1);
  if(dot<0&&det>0){
   const t=Math.max(0,(-dot-Math.sqrt(det))/len);
   const xx=(px+t*du)/rx,zz=(pz+t*dv)/rz,d=Math.hypot(xx,zz);
   if(d>0)contact(t,xx/d,zz/d);
  }
 }else if(o.halfX===undefined)round(0,0,o.r+r);
 else{
  const px=a-clamp(a,hx),pz=b-clamp(b,hz),distance=Math.hypot(px,pz);
  if(distance<=r){
   if(distance>0)contact(0,px/distance,pz/distance);
   else if(Math.abs(a)-hx>Math.abs(b)-hz)contact(0,Math.sign(a),0);
   else contact(0,0,Math.sign(b));
  }else{
   if(u){
    const t=(-Math.sign(u)*(hx+r)-a)/u;
    if(Math.abs(b+t*v)<=hz)contact(t,-Math.sign(u),0);
   }
   if(v){
    const t=(-Math.sign(v)*(hz+r)-b)/v;
    if(Math.abs(a+t*u)<=hx)contact(t,0,-Math.sign(v));
   }
   for(const i of [-hx,hx])for(const j of [-hz,hz])round(i,j,r);
  }
 }
 if(time<=1)return {time,nx,nz};
}

export class BikeContact {
 readonly ramps:Obstacle[]=[];
 time=Infinity;nx=0;nz=0;closing=0;
 private sx=0;private sz=1;private fx=0;private fz=1;
 private fit=tyres.pop;
 reset(heading:number,spec:VehicleSpec,steering:number){
  this.ramps.length=0;this.time=Infinity;this.closing=0;
  this.sx=Math.sin(heading);this.sz=Math.cos(heading);this.fit=tyres[spec.id];
  this.fx=Math.sin(heading+steering);this.fz=Math.cos(heading+steering);
 }
 check(o:Obstacle,x:number,y:number,z:number,dx:number,dz:number,speed:number,spec:VehicleSpec,pitch:number,lift:number){
  const half=spec.wheelbase/2;
  const reach=o.r+half+(spec.id==='saveiro'?.94:Math.max(this.fit[0],this.fit[2]));
  if(Math.abs(o.x-x)>reach+Math.abs(dx)||Math.abs(o.z-z)>reach+Math.abs(dz))return;
  const trail=o.trail,fast=speed>=BIG_ROCK_SPEED;
  if(trail){
   this.ramps.push(o);
   if(trail.kind==='log'||trail.radius<.41)return;
  }
  const length=Math.hypot(dx,dz);
  if(!length)return;
  const test=(px:number,pz:number,width:number)=>{
   const hit=sweep(o,px,pz,dx,dz,width);
   if(!hit)return;
   const closing=-speed*(hit.nx*dx+hit.nz*dz)/length;
   if(hit.time<this.time||hit.time===this.time&&closing>this.closing){
    this.time=hit.time;this.nx=hit.nx;this.nz=hit.nz;this.closing=closing;
   }
  };
  if(spec.id==='saveiro'&&overlapsHeight(o,y+.13,y+1.53)){
   for(const zOffset of [-1.43,-.72,0,.72,1.36])test(x+zOffset*this.sx,z+zOffset*this.sz,.84);
   return;
  }
  // Handlebars can contact tall objects, but their width must not be
  // projected down to tyre height against a rock or low kerb.
  if(!trail&&overlapsHeight(o,y+.23,y+1.6))test(x,z,(o.roof??Infinity)>y+.85?.35:.14);
  const rear=-half*Math.cos(pitch),rearY=y-half*Math.sin(pitch);
  for(const front of [true,false]){
   if(trail&&!front&&!fast)continue;
   const R=this.fit[front?2:0],width=this.fit[front?3:1];
   const axle=front?rear+spec.wheelbase*Math.cos(pitch+lift):rear;
   const bottom=front?rearY+spec.wheelbase*Math.sin(pitch+lift):rearY;
   if(!overlapsHeight(o,bottom,bottom+2*R))continue;
   // Sample the circular tyre profile as narrow strips along the wheel plane.
   const extent=R-width,steps=Math.ceil(extent/width);
   for(let i=-steps;i<=steps;i++){
    const offset=extent*i/steps;
    const rise=R-Math.sqrt(R*R-offset*offset);
    if(!overlapsHeight(o,bottom+rise,bottom+2*R-rise))continue;
    test(x+axle*this.sx+offset*(front?this.fx:this.sx),z+axle*this.sz+offset*(front?this.fz:this.sz),width);
   }
  }
 }
 // Roll a circular tyre over the visible upper surface. Sample along the
 // wheel plane only, so its radius cannot extend sideways into a near miss.
 surface(x:number,z:number,base:number,front:boolean){
  const radius=this.fit[front?2:0];
  let level=base;
  for(const o of this.ramps){
   const t=o.trail!,r=t.radius,hx=o.halfX!,hz=o.halfZ!;
   const c=Math.cos(o.angle??0),s=Math.sin(o.angle??0);
   for(let i=-4;i<=4;i++){
    const offset=radius*i/4;
    const px=x-o.x+offset*(front?this.fx:this.sx),pz=z-o.z+offset*(front?this.fz:this.sz);
    const a=px*c-pz*s,b=px*s+pz*c;
    if(Math.abs(a)>hx||Math.abs(b)>hz)continue;
    const shape=t.kind==='log'?1-(b/r)**2:1-(a/(hx*.94))**2-(b/(hz*.94))**2;
    if(shape<=0)continue;
    const top=t.y+a*(t.slope??0)+r*(t.kind==='log'?1:.80)*Math.sqrt(shape);
    level=Math.max(level,top+Math.sqrt(radius**2-offset**2)-radius);
   }
  }
  return level;
 }
}
