import {trafficShape,TRAFFIC_TRUCK} from './traffic-vehicles.mjs';

const wrap=(value,total)=>(value%total+total)%total;
const relative=(position,origin,total)=>wrap(position-origin+total/2,total)-total/2;

function segmentAt(path,d){
  let lo=0,hi=path.starts.length;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(path.starts[mid]<=d)lo=mid;else hi=mid;}
  return lo;
}
function sample(route,d){
  const {path,lane,lengths}=route;
  d=wrap(d,path.total);
  const lo=segmentAt(path,d);
  const a=lane[lo],b=lane[(lo+1)%lane.length],t=(d-path.starts[lo])/lengths[lo];
  return a.map((v,k)=>v+t*(b[k]-v));
}

// The exporter supplies a surveyed node and the start of its turn for every
// approach. Compare paths once, including shallow merges past the central node.
export function buildJunctions(route){
  const {sections,path}=route,nodes=new Map();
  sections.forEach((s,i)=>{
    if(s.node===undefined)return;
    const exit=sections[(i+1)%sections.length],origin=path.starts[s.turn];
    const turnLength=wrap(path.starts[exit.start]-origin,path.total);
    const m={section:s,origin,exit,conflicts:new Set(),begin:Infinity,end:-Infinity,
      rank:(s.road==='main'?100:0)+s.width+(s.road===exit.road ? .25 : 0)};
    if(!nodes.has(s.node))nodes.set(s.node,[]);
    nodes.get(s.node).push(m);
    m.points=[];
    // On short blocks the 120 m search can include the next intersection,
    // giving two different nodes priority over the very same crossing.
    // Split each straight halfway between consecutive turns.
    const approach=Math.min(120,(origin-path.starts[s.start])/2);
    const departure=Math.min(120,(path.starts[exit.turn]-path.starts[exit.start])/2);
    for(let d=-1.5*Math.floor(approach/1.5);d<turnLength+departure;d+=1.5)
      m.points.push({d,p:sample(route,origin+d)});
    m.turnLength=turnLength;
  });
  const zones=[];
  for(const movements of nodes.values()){
    for(let i=0;i<movements.length;i++)for(const b of movements.slice(i+1)){
      const a=movements[i];
      // Identical approaches follow bumper-to-bumper until they diverge.
      if(a.section.road===b.section.road&&a.section.dir===b.section.dir)continue;
      const sameExit=a.exit.road===b.exit.road&&a.exit.dir===b.exit.dir;
      for(const u of a.points){
        if(sameExit&&u.d>a.turnLength+4)break;
        for(const v of b.points){
          if(sameExit&&v.d>b.turnLength+4)break;
          const dx=u.p[0]-v.p[0],dz=u.p[2]-v.p[2];
          if(dx*dx+dz*dz>(2*TRAFFIC_TRUCK.w+.4)**2||Math.abs(u.p[1]-v.p[1])>2)continue;
          a.conflicts.add(b);b.conflicts.add(a);
          a.begin=Math.min(a.begin,u.d);a.end=Math.max(a.end,u.d);
          b.begin=Math.min(b.begin,v.d);b.end=Math.max(b.end,v.d);
        }
      }
    }
    const active=movements.filter(m=>m.conflicts.size);
    if(!active.length)continue;
    for(const m of active){
      delete m.points;
      m.throughSpeed=12;
      for(let offset=m.begin;offset<=m.end;offset+=4){
        const index=segmentAt(path,wrap(m.origin+offset,path.total));
        m.throughSpeed=Math.min(m.throughSpeed,path.limits[index]);
      }
      m.approach=[];
      if([...m.conflicts].some(other=>m.rank>other.rank)){
        for(let d=m.begin-380;d<m.end+12;d+=6)m.approach.push({p:sample(route,m.origin+d),d});
      }
    }
    zones.push(active);
  }
  return zones;
}

function riderArrival(m,bike){
  if(!bike.vehicleId||bike.walker||bike.fallen||bike.passengerOf||bike.speed<.5)return Infinity;
  const points=m.approach;
  for(let i=1;i<points.length;i++){
    const {p,d}=points[i-1],q=points[i].p,dx=q[0]-p[0],dz=q[2]-p[2],len=Math.hypot(dx,dz);
    if(!len)continue;
    const px=bike.x-p[0],pz=bike.z-p[2],along=(px*dx+pz*dz)/len;
    if(along<0||along>len||Math.abs(px*dz-pz*dx)>2.2*len||
      Math.abs(bike.y-p[1]-(q[1]-p[1])*along/len)>2)continue;
    const speed=bike.speed*(Math.sin(bike.heading)*dx+Math.cos(bike.heading)*dz)/len;
    if(speed>.5)return Math.max(0,(m.begin-d-along)/speed);
  }
  return Infinity;
}

// Single authoritative decision per tick. Hold a granted movement until the
// rear axle and body have cleared it, even if the driver brakes mid-turn.
export function junctionStops(sim,bikes,dt){
  const {path,junctions}=sim.route,stops=new Map();
  if(!junctions.length||sim.cars.length===0||
    (sim.cars.length===1&&!sim.cars[0].junctionGrant&&!bikes.some(b=>b.vehicleId)))return stops;
  const positions=sim.cars.map(c=>path.starts[c.segment]+c.offset);
  for(const movements of junctions){
    const approaches=[];
    for(const m of movements){
      for(let i=0;i<sim.cars.length;i++){
        const car=sim.cars[i],d=relative(positions[i],m.origin,path.total),half=trafficShape(car.type).l;
        const gap=m.begin-d-half-2.5,remaining=m.end-d+half+2;
        if(remaining<0||gap>Math.max(100,car.speed**2/(2*car.braking)+20))continue;
        const entered=car.junctionGrant===m||gap<-.05;
        const eta=Math.max(0,gap)/Math.max(1,car.speed);
        const clear=eta+(remaining-Math.max(0,gap))/Math.max(2,Math.min(m.throughSpeed,car.speed+2));
        approaches.push({car,m,gap,entered,eta,clear});
      }
    }
    if(!approaches.length)continue;
    const arrivals=new Map();
    if(bikes.length&&approaches.some(a=>!a.entered)){
      for(const m of movements)if(m.approach.length){
        arrivals.set(m,Math.min(Infinity,...bikes.map(b=>riderArrival(m,b))));
      }
    }
    approaches.sort((a,b)=>Number(b.entered)-Number(a.entered)||b.m.rank-a.m.rank||
      a.eta-b.eta||a.car.id-b.car.id);
    const allowed=[];
    for(const a of approaches){
      const {car,m,gap,entered,eta,clear}=a;
      const blocked=!entered&&(allowed.some(b=>m.conflicts.has(b.m)&&
        (b.entered||(b.eta<clear+1.5&&eta<b.clear+1.5)))||
        [...arrivals].some(([other,time])=>m.rank<other.rank&&m.conflicts.has(other)&&time<clear+1.5));
      if(blocked){
        stops.set(car.id,Math.min(stops.get(car.id)??Infinity,Math.max(0,gap)));
      }else{
        allowed.push(a);
        if(entered||gap<=Math.max(.5,car.speed*dt))car.junctionGrant=m;
      }
    }
  }
  // Grants belong to a particular visit, not every subsequent lap of the road.
  for(let i=0;i<sim.cars.length;i++){
    const c=sim.cars[i],m=c.junctionGrant;
    if(m&&relative(positions[i],m.origin,path.total)>m.end+trafficShape(c.type).l+2)c.junctionGrant=undefined;
  }
  return stops;
}
