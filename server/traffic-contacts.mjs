import {TRAFFIC_CAR,trafficShape} from './traffic-vehicles.mjs';

const CELL = 40;
const CRASH_SPEED = 35 / 3.6;
const key = (x,z) => x + ',' + z;
const lerp = (a,b,t) => a + (b-a)*t;
const axes = h => [[Math.cos(h),-Math.sin(h)], [Math.sin(h),Math.cos(h)]];
const dot = (x,z,axis) => x*axis[0]+z*axis[1];
// Half-width, half-length and corner cutbacks (metres). The wheels of a
// motorcycle are much narrower than its bars. Keep the nose and tail tapered.
const BIKE={w:.32,l:1.02,bw:.23,bl:.54};
function extent(basis,shape,axis){
  const r=Math.abs(dot(...basis[0],axis)),f=Math.abs(dot(...basis[1],axis));
  return shape.w*r+shape.l*f-Math.min(shape.bw*r,shape.bl*f);
}
function faceAxes(basis,shape){
  const n=Math.hypot(shape.bl,shape.bw);
  return [...basis,...[-1,1].map(sign=>basis[0].map((v,k)=>(v*shape.bl+sign*basis[1][k]*shape.bw)/n))];
}
function sweep(start,end,from,car,dt,shape) {
  const bikeAxes=axes(end.heading), carAxes=axes(car.heading);
  const x=start.x-from.x, z=start.z-from.z;
  const dx=end.x-car.x-x, dz=end.z-car.z-z;
  let enter=0, exit=1, face, nearest, clearance=Infinity;
  for(const axis of [...faceAxes(carAxes,shape),...faceAxes(bikeAxes,BIKE)]){
    const radius=extent(carAxes,shape,axis)+extent(bikeAxes,BIKE,axis);
    const initial=dot(x,z,axis), delta=dot(dx,dz,axis);
    const depth=radius-Math.abs(initial);
    if(depth<clearance){clearance=depth;nearest={axis,radius,sign:Math.sign(initial)||1};}
    if(Math.abs(delta)<1e-8){if(depth<0)return;continue;}
    const a=(-radius-initial)/delta,b=(radius-initial)/delta;
    const first=Math.min(a,b);
    if(first>enter){enter=first;face={axis,radius,sign:-Math.sign(delta)};}
    exit=Math.min(exit,Math.max(a,b));
    if(enter>exit)return;
  }
  // Heights are relative to the pavement; allow a bike to jump over the roof.
  const height=start.y-from.y, lift=end.y-car.y-height;
  if(Math.abs(lift)<1e-8){
    if(height>shape.height || height < -1.35)return;
  }else{
    const bottom=(-1.35-height)/lift,top=(shape.height-height)/lift;
    enter=Math.max(enter,Math.min(bottom,top));
    if(enter>Math.min(exit,Math.max(bottom,top)))return;
  }
  const {axis,radius,sign}=face??nearest;
  const nx=axis[0]*sign,nz=axis[1]*sign;
  const correction=radius+.025-((end.x-car.x)*nx+(end.z-car.z)*nz);
  if(correction<=0)return;
  const carVx=(car.x-from.x)/dt,carVz=(car.z-from.z)/dt;
  const travelX=end.x-start.x,travelZ=end.z-start.z;
  const travel=Math.hypot(travelX,travelZ);
  const scale=travel ? Math.min(1/dt,Math.max(Math.abs(start.speed),Math.abs(end.speed))/travel) : 0;
  const vx=travelX*scale,vz=travelZ*scale;
  // Packet jitter must not turn a slow brush into a high-speed crash.
  const closing=Math.min(Math.max(0,-((vx-carVx)*nx+(vz-carVz)*nz)),
    Math.abs(end.speed)+Math.hypot(carVx,carVz));
  const relativeSpeed=Math.hypot(vx-carVx,vz-carVz);
  const directness=closing/Math.max(1,relativeSpeed);
  const unstable=Math.abs(end.lean??0)>.42 || (end.wheelie??0)>.35;
  const threshold=CRASH_SPEED*(unstable ? .85 : 1)+(1-directness)*4;
  // A pre-existing overlap needs separation; it is not evidence of a fresh blow.
  const fallen=clearance<=.01 && closing>=threshold;
  const front=dot(nx,nz,carAxes[1]);
  return {enter,x:end.x+nx*correction,z:end.z+nz*correction,nx,nz,
    vx:vx+nx*closing,vz:vz+nz*closing,intensity:closing,fallen,
    kind:Math.abs(front)<.65?'side':front>0?'front':'rear'};
}

const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function poseAt(a,b,t){
  return {...b,x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t),
    heading:a.heading+angleDelta(a.heading,b.heading)*t};
}
export function trafficContact(start,end,from,car,dt){
  // Most indexed candidates are on a different part of the road.
  const x=start.x-from.x,z=start.z-from.z,ex=end.x-car.x,ez=end.z-car.z;
  const shape=trafficShape(car.type);
  const range=shape===TRAFFIC_CAR?3.3:Math.hypot(shape.w,shape.l)+1.2;
  if(Math.min(x,ex)>range||Math.max(x,ex)<-range||Math.min(z,ez)>range||Math.max(z,ez)<-range)return;
  const turn=Math.max(Math.abs(angleDelta(start.heading,end.heading)),Math.abs(angleDelta(from.heading,car.heading)));
  const steps=Math.max(1,Math.ceil(turn/.09));
  if(steps===1)return sweep(start,end,from,car,dt,shape);
  for(let i=0;i<steps;i++){
    const t=i/steps,u=(i+1)/steps;
    const a=poseAt(start,end,t),b=poseAt(start,end,u),c=poseAt(from,car,t),d=poseAt(from,car,u);
    const hit=sweep(a,b,c,d,dt/steps,shape);
    if(!hit)continue;
    const normal=[hit.nx,hit.nz];
    const radius=extent(axes(end.heading),BIKE,normal)+extent(axes(car.heading),shape,normal);
    const correction=Math.max(0,radius+.025-dot(end.x-car.x,end.z-car.z,normal));
    return {...hit,enter:t+hit.enter/steps,x:end.x+hit.nx*correction,z:end.z+hit.nz*correction};
  }
}

// Index recent server frames, using the same interpolation delay as the renderer.
export class TrafficContacts {
  frames=[];
  cells=new Map();
  sequence=0;
  record(cars,now){
    const carsById=new Map(cars.map(c=>[c.id,{id:c.id,type:c.type,x:c.x,y:c.y,z:c.z,heading:c.heading}]));
    this.frames.push({now,cars:carsById});
    while(this.frames.length>2 && this.frames[1].now<now-650)this.frames.shift();
    this.cells.clear();
    for(const car of cars){
      for(const frame of this.frames){
        const p=frame.cars.get(car.id);
        if(!p)continue;
        // A one-second traffic update moves less than one cell at normal traffic speeds.
        const k=key(Math.floor(p.x/CELL),Math.floor(p.z/CELL));
        if(!this.cells.has(k))this.cells.set(k,new Set());
        this.cells.get(k).add(car.id);
      }
    }
  }
  sample(id,time){
    let a=this.frames[0],b=a;
    for(const frame of this.frames){b=frame;if(frame.now>=time)break;a=frame;}
    const end=b?.cars.get(id),start=a?.cars.get(id);
    if(!end || !start)return;
    const t=Math.max(0,Math.min(1,(time-a.now)/Math.max(1,b.now-a.now)));
    const angle=end.heading-start.heading;
    return {type:end.type,x:lerp(start.x,end.x,t),y:lerp(start.y,end.y,t),z:lerp(start.z,end.z,t),
      heading:start.heading+Math.atan2(Math.sin(angle),Math.cos(angle))*t};
  }
  detect(start,end,then,now){
    const dt=(now-then)/1000;
    if(!start || !this.frames.length || dt<=0 || dt>.5 || start.vehicleId!==end.vehicleId ||
       start.walker || end.walker || start.fallen || end.fallen ||
       Math.hypot(end.x-start.x,end.z-start.z)>3+dt*(8+Math.max(Math.abs(start.speed),Math.abs(end.speed))))return;
    const ids=new Set();
    for(let x=Math.floor((Math.min(start.x,end.x)-5)/CELL)-1;x<=Math.floor((Math.max(start.x,end.x)+5)/CELL)+1;x++)
      for(let z=Math.floor((Math.min(start.z,end.z)-5)/CELL)-1;z<=Math.floor((Math.max(start.z,end.z)+5)/CELL)+1;z++)
        for(const id of this.cells.get(key(x,z))??[])ids.add(id);
    let earliest;
    for(const id of ids){
      const from=this.sample(id,then-120),car=this.sample(id,now-120);
      if(!from || !car)continue;
      const hit=trafficContact(start,end,from,car,dt);
      if(hit && (!earliest || hit.enter<earliest.enter))earliest={...hit,carId:id};
    }
    return earliest;
  }
}
