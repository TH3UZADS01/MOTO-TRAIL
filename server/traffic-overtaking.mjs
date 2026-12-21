import {TRUCK_TYPE,trafficShape} from './traffic-vehicles.mjs';

// Distances in metres, speeds in m/s, durations in seconds (decision timers in ms).
export const overtaking={
  nearRadius:850, thinkMs:420, farThinkMs:1850, activeThinkMs:220,
  carCruise:[80/3.6,130/3.6], truckCruise:[60/3.6,80/3.6],
  carTownSpeed:60/3.6, truckTownSpeed:50/3.6, townRadius:230, townBraking:1.45,
  dirtRoadSpeed:72/3.6,
  patience:1.2, patienceSpread:1.8, truckPatience:2, cooldown:6,
  minCruiseGain:1, minGain:1.65, truckMinGain:2.6, passBoost:9, followRange:65,
  approachGap:2, truckApproachGap:5, approachTolerance:.45, approachBoost:6,
  carPassAcceleration:1.85, truckPassAcceleration:1.45,
  followGap:5.25, followHeadwayScale:.55, standstillGapBonus:4.25,
  minRollingSpeed:.8, minWidth:6.8, passingSideBuffer:.85,
  junctionMargin:22, rollingJunctionMargin:38, maxBend:.014, maxTurn:.85,
  visibleReturnMargin:120,
  stoppedPassSpeed:10,
  eyeHeight:1.25, maxPassTime:18, changeTime:2.4, rollingChangeTime:1.75,
  minChangeLength:10, mergeBuffer:2.5, mergeHeadway:.27, oncomingMargin:1.65, retreatSpeedGap:4,
};

export function cruisePreference(id){
  return ((id*43)%101)/100;
}

export function trafficSpeeds(sim,c,lookahead=0){
  const {path,townZones}=sim.route,cfg=overtaking;
  const truck=c.type===TRUCK_TYPE;
  const [min,max]=truck?cfg.truckCruise:cfg.carCruise;
  const cruiseMax=Math.min(max,sim.maxSpeed);
  const cruiseMin=Math.min(cruiseMax,Math.max(min,sim.minSpeed));
  const preference=c.preference??cruisePreference(c.id);
  const townMax=Math.min(cruiseMax,truck?cfg.truckTownSpeed:cfg.carTownSpeed);
  const at=position(sim.route,c);
  const townCruise=townMax*(.82+.18*preference);
  let limit=cruiseMax,desired=cruiseMin+(cruiseMax-cruiseMin)*preference;
  for(const [start,end] of townZones){
    const gap=at>=start&&at<end?0:Math.max(0,wrapped(start-at,path.total)-lookahead);
    limit=Math.min(limit,Math.sqrt(townMax**2+2*cfg.townBraking*gap));
    desired=Math.min(desired,Math.sqrt(townCruise**2+2*cfg.townBraking*gap));
  }
  return {limit,desired};
}

// Intersect the exported lane edges with the village footprint once at load.
export function townIntervals(route,towns){
  const ranges=[];
  route.lane.forEach(([x,,z],i)=>{
    const [nx,,nz]=route.lane[(i+1)%route.lane.length];
    const dx=nx-x,dz=nz-z,lengthSquared=dx*dx+dz*dz;
    if(lengthSquared===0)return;
    for(const town of towns){
      const tx=town.x-x,tz=town.z-z;
      const center=(tx*dx+tz*dz)/lengthSquared;
      const reach=(town.radius??overtaking.townRadius)**2-(tx*dz-tz*dx)**2/lengthSquared;
      if(reach<=0)continue;
      const span=Math.sqrt(reach/lengthSquared);
      const lo=Math.max(0,center-span),hi=Math.min(1,center+span);
      if(lo<hi)ranges.push([route.path.starts[i]+lo*route.lengths[i],route.path.starts[i]+hi*route.lengths[i]]);
    }
  });
  const merged=[];
  for(const range of ranges.sort((a,b)=>a[0]-b[0])){
    const last=merged.at(-1);
    if(last&&range[0]<=last[1]+.001)last[1]=Math.max(last[1],range[1]);
    else merged.push(range);
  }
  return merged;
}

const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const position=(route,c)=>route.path.starts[c.segment]+c.offset;
const wrapped=(n,total)=>((n%total)+total)%total;

function passingSection(route,c){
  return route.sections[route.sectionIndex[c.segment]];
}

// The two directed lanes already carry their own surveyed pavement heights.
// Find the reverse lane once, then walk its adjacent segments as the car moves.
function pavement(route,i,x,z){
  const a=route.lane[i],b=route.lane[(i+1)%route.lane.length];
  const dx=b[0]-a[0],dz=b[2]-a[2];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
  return {i,y:a[1]+t*(b[1]-a[1]),dist:(a[0]+t*dx-x)**2+(a[2]+t*dz-z)**2};
}

function findOpposite(route,c,section){
  const x=c.x+Math.cos(c.heading)*section.width*.49,z=c.z-Math.sin(c.heading)*section.width*.49;
  let best;
  for(let gx=-1;gx<=1;gx++)for(let gz=-1;gz<=1;gz++){
    const anchors=route.cells.get(route.key(x+gx*400,z+gz*400))??[];
    for(const anchor of anchors){
      for(let i=anchor;i<Math.min(anchor+8,route.lane.length);i++){
        const a=route.sections[route.sectionIndex[i]];
        if(a?.road!==section.road||a.dir!==-section.dir||i===a.end)continue;
        const p=pavement(route,i,x,z);
        if(p.dist<(best?.dist??4)&&Math.abs(p.y-c.y)<2)best={...p,section:a};
      }
    }
  }
  return best;
}

export function passingHeight(route,c,homeY){
  const p=c.pass,reverse=p.opposite;
  let best=pavement(route,reverse.i,c.x,c.z);
  for(const direction of [-1,1]){
    for(let i=reverse.i+direction;i>=reverse.section.start&&i<reverse.section.end;i+=direction){
      const candidate=pavement(route,i,c.x,c.z);
      if(candidate.dist>=best.dist)break;
      best=candidate;
    }
  }
  reverse.i=best.i;
  return homeY+(best.y-homeY)*Math.min(1,c.laneOffset/p.width);
}

// Clip the existing directed polyline to the observation interval. This also
// works on long straight segments without assuming a fixed sample spacing.
function corridor(route,c,behind,ahead){
  const {lane,lengths}=route,edges=[];
  let i=c.segment,start=-c.offset;
  while(start> -behind){
    i=(i+lane.length-1)%lane.length;
    start-=lengths[i];
  }
  for(let count=0;count<=lane.length&&start<ahead;count++){
    const a=lane[i],b=lane[(i+1)%lane.length],len=lengths[i];
    const dx=b[0]-a[0],dz=b[2]-a[2],horizontal=Math.hypot(dx,dz);
    if(horizontal>.01){
      edges.push({i,a,start,len,dx,dz,dy:b[1]-a[1],horizontal,
        lo:Math.max(0,(-behind-start)/len),hi:Math.min(1,(ahead-start)/len)});
    }
    start+=len;i=(i+1)%lane.length;
  }
  return edges;
}

function canPassOn(route,section,c,leadWidth){
  const width=trafficShape(c.type).w+leadWidth+overtaking.passingSideBuffer;
  return section&&section.width>=overtaking.minWidth&&section.width*.49>=width&&
    section.road!=='viaduto-da-brisa'&&!route.dirtSections.has(section.road);
}

function visibleRoad(route,c,edges,distance,sight,stopped,leadWidth,vehiclePass){
  const section=passingSection(route,c),cfg=overtaking;
  if(!canPassOn(route,section,c,leadWidth))return false;
  const at=position(route,c),{starts}=route.path;
  const junction=starts[section.turn??section.end]-at;
  const endMargin=stopped?cfg.junctionMargin:cfg.rollingJunctionMargin;
  if(at-starts[section.start]<cfg.junctionMargin||junction<distance+endMargin)return false;
  sight=Math.min(sight,junction);
  // Beyond the return point use the full corridor to check actual opposing
  // traffic, without requiring the road to stay straight all the way there.
  if(vehiclePass&&!stopped)sight=Math.min(sight,distance+cfg.visibleReturnMargin);
  let first,skyline=-Infinity;
  for(const edge of edges){
    const end=Math.min(sight,edge.start+edge.len);
    if(end<=0)continue;
    const direction=Math.atan2(edge.dx,edge.dz);
    first??=direction;
    if(Math.abs(angle(first,direction))>cfg.maxTurn||
      (edge.start>=0&&edge.start<distance&&route.path.bends[edge.i]>cfg.maxBend))return false;
    // A crest that hides the roof of an approaching car blocks the sight line.
    const y=edge.a[1]+edge.dy*(end-edge.start)/edge.len;
    if((y-c.y)/end<skyline)return false;
    skyline=Math.max(skyline,(y-c.y-cfg.eyeHeight)/end);
    if(end>=sight)break;
  }
  return true;
}

function project(edges,actor){
  let closest=Infinity,match;
  const fx=Math.sin(actor.heading??0),fz=Math.cos(actor.heading??0);
  for(const e of edges){
    const x=actor.x-e.a[0],z=actor.z-e.a[2];
    const along=(x*e.dx+z*e.dz)/(e.horizontal**2);
    const t=Math.max(e.lo,Math.min(e.hi,along));
    // At a bend an object can project just outside both adjacent segments.
    if(Math.abs(along-t)*e.horizontal>2)continue;
    const distSq=(x-t*e.dx)**2+(z-t*e.dz)**2;
    const side=(x*e.dz-z*e.dx)/e.horizontal;
    if(distSq>=closest||(actor.y!==undefined&&Math.abs(actor.y-e.a[1]-e.dy*t)>3))continue;
    closest=distSq;
    match={gap:e.start+e.len*t,side,alignment:(fx*e.dx+fz*e.dz)/e.horizontal};
  }
  return match;
}

export const bikeKey=(bike,index)=>'bike/'+(bike.trafficPlayerId??index);
const clearance=(c,half,speed)=>trafficShape(c.type).l+half+overtaking.mergeBuffer+overtaking.mergeHeadway*speed;
export const leavingLane=(c,key)=>key===c.pass?.key&&c.pass?.motion?.to>0&&c.state==='OVERTAKING';
export const passAcceleration=c=>c.acceleration*(c.type===TRUCK_TYPE?overtaking.truckPassAcceleration:overtaking.carPassAcceleration);
export const passApproachGap=type=>type===TRUCK_TYPE?overtaking.truckApproachGap:overtaking.approachGap;

function passEstimate(c,lead,passSpeed,width){
  const cfg=overtaking;
  const acceleration=Math.max(.1,c.acceleration);
  if(lead.speed<cfg.minRollingSpeed&&lead.key!==undefined){
    // The approach and the outward lane change happen together. From rest,
    // estimate when the rear bumper actually clears the stopped vehicle.
    const lateralDistance=cfg.minChangeLength*Math.max(0,1-(c.laneOffset??0)/width);
    const distance=Math.max(lateralDistance,lead.gap+clearance(c,lead.half,lead.speed));
    const speed=Math.min(passSpeed,Math.sqrt(c.speed**2+2*acceleration*distance));
    const accelerating=Math.max(0,speed-c.speed)/acceleration;
    const rampDistance=(c.speed+speed)*.5*accelerating;
    const seconds=accelerating+Math.max(0,distance-rampDistance)/Math.max(.1,speed);
    const mergeDistance=Math.max(cfg.minChangeLength,speed*cfg.changeTime);
    return {seconds:seconds+mergeDistance/Math.max(.1,speed),distance:distance+mergeDistance};
  }
  const passingAcceleration=typeof lead.key==='number'?Math.max(.1,passAcceleration(c)):acceleration;
  const gain=Math.max(0,lead.gap+clearance(c,lead.half,lead.speed));
  const closing=Math.max(.1,passSpeed-lead.speed);
  const exit=c.pass?Math.max(0,1-(c.laneOffset??0)/width):1;
  // While the front of the car is still in the original lane, it can close
  // the gap but may need to match the leader before opening the throttle.
  const changeTime=typeof lead.key==='number'?cfg.rollingChangeTime:cfg.changeTime;
  const departure=exit*changeTime*.5;
  const initialSpeed=Math.min(passSpeed,c.speed);
  const initialClosing=initialSpeed-lead.speed;
  const gainAfterDeparture=Math.max(0,gain-initialClosing*departure);
  const accelerating=Math.max(0,passSpeed-initialSpeed)/passingAcceleration;
  const rampGain=(initialClosing+closing)*.5*accelerating;
  const rampTime=gainAfterDeparture<rampGain
    ?Math.max(0,(Math.sqrt(initialClosing**2+2*passingAcceleration*gainAfterDeparture)-initialClosing)/passingAcceleration)
    :accelerating;
  const cruiseTime=Math.max(0,gainAfterDeparture-rampGain)/closing;
  const speedAtMerge=initialSpeed+passingAcceleration*rampTime;
  const mergeTime=c.pass?.motion?.to===0
    ?Math.max(0,c.pass.motion.length-c.pass.motion.at)/Math.max(1,c.speed)
    :changeTime;
  const mergeSpeed=typeof lead.key==='number'
    ?Math.max(speedAtMerge-c.braking*mergeTime,Math.min(speedAtMerge,Math.max(c.desiredSpeed,lead.speed)))
    :speedAtMerge;
  const distance=initialSpeed*departure+(initialSpeed+speedAtMerge)*.5*rampTime+
    passSpeed*cruiseTime+(speedAtMerge+mergeSpeed)*.5*mergeTime;
  return {seconds:departure+rampTime+cruiseTime+mergeTime,distance,mergeSpeed};
}

function inspect(sim,c,bikes,events,lead){
  const cfg=overtaking,route=sim.route;
  const truck=c.type===TRUCK_TYPE;
  const stopped=lead.key!==undefined&&lead.speed<cfg.minRollingSpeed;
  const vehiclePass=typeof lead.key==='number';
  const obstacleLimit=stopped?cfg.stoppedPassSpeed:Infinity;
  const passSpeed=Math.min(obstacleLimit,c.speedLimit,c.desiredSpeed+cfg.passBoost*(truck ? .68 : 1));
  const gapNeeded=clearance(c,lead.half,lead.speed);
  const width=route.roadWidths[c.segment]*.49;
  const plan=passEstimate(c,lead,passSpeed,width);
  const feasible=passSpeed-lead.speed>=(truck?cfg.truckMinGain:cfg.minGain)&&plan.seconds<=cfg.maxPassTime;
  if(!c.pass&&!feasible)return {feasible};
  const seconds=Math.min(plan.seconds,cfg.maxPassTime);
  const distance=Math.min(plan.distance,passSpeed*seconds),opposingTime=seconds+cfg.oncomingMargin;
  const sight=distance+Math.min(sim.maxSpeed,c.speedLimit)*opposingTime;
  // Fast riders may already be approaching from beyond the normal NPC horizon.
  const fastest=Math.max(sim.maxSpeed,...bikes.map(b=>Math.abs(b.speed)||0));
  const reach=Math.min(3500,distance+fastest*opposingTime+20);
  const edges=corridor(route,c,Math.max(60,c.speed*3),reach);
  let clear=true,merge=true,oncomingTime=Infinity;
  const at=position(route,c);
  const roadClear=visibleRoad(route,c,edges,distance,sight,stopped||c.pass?.stopped===true,lead.width,vehiclePass)&&
    !route.humpStops.some(stop=>wrapped(stop-at,route.path.total)<distance+cfg.junctionMargin)&&
    !route.townZones.some(([start])=>wrapped(start-at,route.path.total)<distance+cfg.junctionMargin);
  function actor(other,key,half,movingPass){
    if(other===c||key===lead.key)return;
    const p=project(edges,other);
    if(!p)return;
    const {gap,side,alignment}=p,speed=other.speed??0;
    if(movingPass&&Math.abs(side)<width+3){
      const end=gap+Math.sign(alignment)*movingPass.remaining;
      if(Math.max(gap,end)>-cfg.junctionMargin&&Math.min(gap,end)<distance+cfg.junctionMargin)clear=false;
    }
    if(side< -2.5||side>width+2.5){
      // A crossing rider can enter the passing corridor before the NPC arrives.
      if(other.vehicleId&&Math.abs(alignment)<.8&&gap>0&&gap<distance){
        const time=gap/Math.max(2,c.speed);
        const future=project(edges,{...other,x:other.x+Math.sin(other.heading)*speed*time,z:other.z+Math.cos(other.heading)*speed*time});
        if(future&&future.side>=-2&&future.side<=width+2&&Math.abs(future.gap-gap)<15)clear=false;
      }
      return;
    }
    if(Math.abs(side)<2&&((alignment>.65&&speed>=0)||Math.abs(speed)<cfg.minRollingSpeed)){
      const closingSpeed=Math.max(0,gap<0?speed-c.speed:c.speed-speed);
      const space=vehiclePass?trafficShape(c.type).l+half+cfg.approachGap+closingSpeed*.55
        :clearance(c,half,Math.max(0,gap<0?speed:c.speed));
      const drift=(speed-c.speed)*cfg.changeTime;
      if(Math.min(Math.abs(gap),Math.abs(gap+drift))<space||gap*(gap+drift)<0)merge=false;
      // Reserve a slot ahead of the leader, accounting for the next car's motion.
      const returnClosing=Math.max(0,(plan.mergeSpeed??passSpeed)-speed);
      const returnSpace=vehiclePass?trafficShape(c.type).l+half+cfg.approachGap+returnClosing*.55:space;
      if(gap>0&&gap+speed*seconds-distance<returnSpace)clear=false;
    }else if(gap>=-half&&gap<reach){
      const t=(gap-half-trafficShape(c.type).l)/Math.max(1,passSpeed-speed*alignment);
      oncomingTime=Math.min(oncomingTime,t);
      if(t<opposingTime)clear=false;
      if(Math.abs(side)<2.5&&t<cfg.changeTime+.5)merge=false;
    }
  }
  for(const other of sim.cars)actor(other,other.id,trafficShape(other.type).l,other.pass);
  bikes.forEach((b,i)=>{
    if(b.vehicleId&&!b.passengerOf)actor(b,bikeKey(b,i),1.05);
    if(b.walker)actor(b.walker,null,.4);
  });
  for(const obstacle of events){
    const p=project(edges,obstacle);
    if(p&&p.gap>=-3&&p.gap<distance+cfg.junctionMargin&&Math.abs(p.side)<width+5)clear=false;
  }
  return {clear,merge,roadClear,seconds,distance,gapNeeded,feasible,passSpeed,oncomingTime};
}

// Distance-based cubic Hermite lane change with matching position and tangent,
// including when an outward movement is interrupted before reaching the lane.
function changeLane(c,to){
  const p=c.pass;
  const minLength=to>0&&p.stopped?(c.type===TRUCK_TYPE?9:7.5):overtaking.minChangeLength;
  const duration=!p.stopped&&typeof p.key==='number'?overtaking.rollingChangeTime:overtaking.changeTime;
  p.motion={from:c.laneOffset??0,slope:p.slope??0,to,at:0,
    length:Math.max(minLength,c.speed*duration)};
}

export function advancePass(c,travel,now){
  const p=c.pass;
  if(!p)return;
  p.remaining=Math.max(0,p.remaining-travel);
  const m=p.motion;
  if(!m)return;
  m.at=Math.min(m.length,m.at+travel);
  const t=m.at/m.length,u=1-t,d=m.to-m.from;
  c.laneOffset=m.from+d*t*t*(3-2*t)+m.slope*m.length*t*u*u;
  p.slope=6*t*u*d/m.length+m.slope*u*(1-3*t);
  if(t<1)return;
  p.motion=undefined;
  if(m.to===0){
    c.pass=undefined;c.state='RECOVERING_SPEED';c.followKey=undefined;
    c.nextPassAt=now+1000*overtaking.cooldown;
  }
}

function trackedLead(sim,c,bikes){
  const key=c.pass.key;
  if(typeof key==='number'){
    const other=sim.cars.find(o=>o.id===key);
    if(other){
      const total=sim.route.path.total;
      let gap=wrapped(position(sim.route,other)-position(sim.route,c)+total/2,total)-total/2;
      const alias=sim.route.otherStation[sim.route.sectionIndex[other.segment]];
      if(alias!==undefined){
        const alternate=wrapped(gap+alias+total/2,total)-total/2;
        if(Math.abs(alternate)<Math.abs(gap))gap=alternate;
      }
      const shape=trafficShape(other.type);
      return {key,gap,speed:other.speed,half:shape.l,width:shape.w,type:other.type};
    }
  }else{
    const bike=bikes.find((b,i)=>bikeKey(b,i)===key&&!b.passengerOf);
    if(bike&&!bike.walker&&!bike.fallen){
      const p=project(corridor(sim.route,c,100,140),bike);
      if(p&&Math.abs(p.side)<2.3&&(p.alignment>.65||Math.abs(bike.speed)<overtaking.minRollingSpeed))
        return {key,gap:p.gap,speed:Math.max(0,bike.speed*p.alignment),half:1.05,width:.45};
    }
  }
}

export function decidePass(sim,c,leader,bikeLead,players,bikes,events,now){
  const cfg=overtaking;
  if(c.nextDecision===undefined)c.nextDecision=now+(c.id*137)%cfg.thinkMs;
  if(now<c.nextDecision)return;
  const near=players.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<cfg.nearRadius);
  c.nextDecision=now+(c.pass?cfg.activeThinkMs:near?cfg.thinkMs:cfg.farThinkMs)+(c.id*43)%91;
  c.approachKey=undefined;
  if(c.pass){
    const p=c.pass,lead=trackedLead(sim,c,bikes);
    const subject=lead??{gap:-100,speed:0,half:1,width:c.pass.leadWidth,key:undefined};
    const scan=inspect(sim,c,bikes,events,subject);
    p.escapeSeconds=scan.roadClear&&scan.feasible&&scan.merge?scan.seconds:Infinity;
    const ahead=!lead||lead.gap<=-scan.gapNeeded;
    const behindGap=lead&&trafficShape(c.type).l+lead.half+passApproachGap(lead.type)+Math.max(0,c.speed-lead.speed)*1.1;
    const behind=!lead||lead.gap>=behindGap;
    const laneWidth=sim.route.roadWidths[c.segment]*.49;
    if(p.motion?.to===0){
      // Recheck a merge if a player cuts into its slot after it was reserved.
      // Once mostly back in lane, normal longitudinal braking takes priority.
      if((!scan.merge||(!ahead&&!behind))&&c.laneOffset>laneWidth*.5){
        changeLane(c,laneWidth);
        c.state='ABORTING_OVERTAKE';
      }else{
        p.escapeSeconds=(p.motion.length-p.motion.at)/Math.max(1,c.speed);
        if(c.state==='ABORTING_OVERTAKE'&&lead){
          p.speed=Math.min(c.desiredSpeed,Math.max(2,lead.speed+(lead.gap-behindGap)/cfg.changeTime));
        }
        return;
      }
    }
    const danger=!scan.clear||!scan.roadClear||!scan.feasible;
    // When already alongside, compare the time to clear the nose with the
    // time to brake and fall behind the tail; never merge across the leader.
    const retreatTime=lead?Math.max(0,c.speed-lead.speed)/c.braking+
      Math.sqrt(2*Math.max(0,clearance(c,lead.half,c.speed)-lead.gap)/c.braking):0;
    if(c.state!=='ABORTING_OVERTAKE'&&danger&&!ahead&&
      (behind||(lead.speed>cfg.minRollingSpeed&&retreatTime+cfg.changeTime<Math.min(scan.seconds,scan.oncomingTime)))){
      c.state='ABORTING_OVERTAKE';
    }
    if(c.state==='ABORTING_OVERTAKE'&&!behind&&lead.speed<=cfg.minRollingSpeed)c.state='OVERTAKING';
    if(scan.merge&&(ahead||(c.state==='ABORTING_OVERTAKE'&&behind))){
      if(!p.motion||p.motion.to!==0)changeLane(c,0);
      p.escapeSeconds=p.motion.length/Math.max(1,c.speed);
      if(ahead)c.state='RETURNING';
    }
    if(c.state==='ABORTING_OVERTAKE'&&lead){
      p.speed=Math.max(behind?2:0,lead.speed-(behind?0:cfg.retreatSpeedGap));
    }else{
      p.speed=c.state==='RETURNING'&&typeof p.key==='number'&&!p.stopped
        ?Math.min(scan.passSpeed,Math.max(c.desiredSpeed,lead?.speed??0))
        :scan.passSpeed;
    }
    return;
  }
  const leaderShape=leader&&trafficShape(leader.car.type);
  let lead=leader&&{key:leader.car.id,gap:leader.gap,speed:leader.speed,half:leaderShape.l,width:leaderShape.w,type:leader.car.type};
  if(bikeLead&&(!lead||bikeLead.gap<lead.gap))lead=bikeLead;
  const truck=c.type===TRUCK_TYPE;
  if(!lead||leader?.car.pass||lead.gap>cfg.followRange||
    c.desiredSpeed-lead.speed<(truck?cfg.truckMinGain:cfg.minCruiseGain)){
    const recovering=c.state==='RECOVERING_SPEED'&&Math.abs(c.speed-c.desiredSpeed)>.3;
    c.state=leader||bikeLead?'FOLLOWING':recovering?'RECOVERING_SPEED':'CRUISING';c.followKey=undefined;return;
  }
  if(c.followKey!==lead.key){c.followKey=lead.key;c.followSince=now;c.state='FOLLOWING';return;}
  const patience=(cfg.patience+cfg.patienceSpread*((c.id*41)%101)/100)*(truck?cfg.truckPatience:1);
  if(!near||now-c.followSince<patience*1000)return;
  c.state='WAITING_TO_OVERTAKE';
  if(now<(c.nextPassAt??0))return;
  const section=passingSection(sim.route,c);
  const stopped=lead.speed<cfg.minRollingSpeed;
  if(!canPassOn(sim.route,section,c,lead.width))return;
  // If the rider stopped directly on our bumper, there may be no room to
  // pull out safely. Keep braking until the space in front opens again.
  if(stopped&&lead.gap<trafficShape(c.type).l+lead.half+(truck?5:4.3))return;
  const vehicleLength=trafficShape(c.type).l+lead.half;
  const departureGap=vehicleLength+passApproachGap(lead.type)+cfg.approachTolerance;
  const approaching=!stopped&&typeof lead.key==='number'&&lead.gap>departureGap;
  if(approaching){
    // Check the pass from its intended departure gap. The car stays in its
    // own lane during this approach and checks the actual traffic again there.
    const preview=inspect(sim,c,bikes,events,{...lead,gap:departureGap});
    if(!preview.feasible||!preview.roadClear||!preview.clear)return;
    c.state='APPROACHING_PASS';
    c.approachKey=lead.key;
    return;
  }
  const scan=inspect(sim,c,bikes,events,lead);
  if(!scan.feasible||!scan.roadClear||!scan.clear)return;
  const opposite=findOpposite(sim.route,c,section);
  if(!opposite)return;
  c.state='OVERTAKING';
  c.pass={key:lead.key,leadWidth:lead.width,stopped,remaining:scan.distance,speed:scan.passSpeed,escapeSeconds:scan.seconds,
    opposite,width:section.width*.49,slope:0};
  changeLane(c,c.pass.width);
}
