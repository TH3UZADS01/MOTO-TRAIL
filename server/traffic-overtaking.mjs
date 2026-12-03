import {TRUCK_TYPE,trafficShape} from './traffic-vehicles.mjs';

// Distances in metres, speeds in m/s, durations in seconds (decision timers in ms).
export const overtaking={
  nearRadius:850, thinkMs:420, farThinkMs:1850, activeThinkMs:220,
  carCruise:[.77,1], truckCruise:[.60,.78],
  patience:3.2, patienceSpread:4.8, truckPatience:2.4, cooldown:12,
  minGain:1.65, truckMinGain:2.6, passBoost:2.8, followRange:52,
  minRollingSpeed:.8, minWidth:7.8, junctionMargin:22, maxBend:.014, maxTurn:.52,
  eyeHeight:1.25, maxPassTime:18, changeTime:2.4,
  minChangeLength:16, mergeBuffer:5, mergeHeadway:.65, oncomingMargin:2.1, retreatSpeedGap:4,
};

export function cruisePreference(id,type){
  const [lo,hi]=type===TRUCK_TYPE?overtaking.truckCruise:overtaking.carCruise;
  return lo+(hi-lo)*((id*43)%101)/100;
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

function visibleRoad(route,c,edges,sight){
  const section=passingSection(route,c),cfg=overtaking;
  if(!section||section.width<cfg.minWidth||section.road==='viaduto-da-brisa')return false;
  const at=position(route,c),{starts}=route.path;
  if(at-starts[section.start]<cfg.junctionMargin||
    starts[section.end]-at<sight+cfg.junctionMargin)return false;
  let first,skyline=-Infinity;
  for(const edge of edges){
    const end=Math.min(sight,edge.start+edge.len);
    if(end<=0)continue;
    const direction=Math.atan2(edge.dx,edge.dz);
    first??=direction;
    if(Math.abs(angle(first,direction))>cfg.maxTurn||
      (edge.start>=0&&route.path.bends[edge.i]>cfg.maxBend))return false;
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

function inspect(sim,c,bikes,events,lead){
  const cfg=overtaking,route=sim.route;
  const passSpeed=Math.min(sim.maxSpeed,c.desiredSpeed+cfg.passBoost);
  const relative=passSpeed-lead.speed;
  const gapNeeded=clearance(c,lead.half,lead.speed);
  const gain=Math.max(0,lead.gap+gapNeeded);
  const accelerationTime=Math.max(0,passSpeed-c.speed)/c.acceleration;
  const seconds=cfg.changeTime+gain/Math.max(.5,relative)+accelerationTime*.5;
  const feasible=relative>=cfg.minGain&&seconds<=cfg.maxPassTime;
  if(!c.pass&&!feasible)return {feasible};
  const distance=Math.min(seconds,cfg.maxPassTime)*passSpeed,opposingTime=seconds+cfg.oncomingMargin;
  const sight=distance+sim.maxSpeed*opposingTime;
  const width=route.roadWidths[c.segment]*.49;
  // Fast riders may already be approaching from beyond the normal NPC horizon.
  const fastest=Math.max(sim.maxSpeed,...bikes.map(b=>Math.abs(b.speed)||0));
  const reach=Math.min(3500,distance+fastest*opposingTime+20);
  const edges=corridor(route,c,Math.max(60,c.speed*3),reach);
  let clear=true,merge=true;
  const roadClear=visibleRoad(route,c,edges,sight)&&
    !route.humpStops.some(stop=>wrapped(stop-position(route,c),route.path.total)<distance+cfg.junctionMargin);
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
    if(Math.abs(side)<2.5&&alignment>.65){
      const space=clearance(c,half,Math.max(0,gap<0?speed:c.speed));
      const drift=(speed-c.speed)*cfg.changeTime;
      if(Math.min(Math.abs(gap),Math.abs(gap+drift))<space||gap*(gap+drift)<0)merge=false;
      // Reserve a slot ahead of the leader, accounting for the next car's motion.
      if(gap>0&&gap+speed*seconds-distance<space)clear=false;
    }else if(gap>=-half&&gap<reach){
      const t=(gap-half-trafficShape(c.type).l)/Math.max(1,passSpeed-speed*alignment);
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
  return {clear,merge,roadClear,seconds,distance,gapNeeded,feasible};
}

// Distance-based cubic Hermite lane change with matching position and tangent,
// including when an outward movement is interrupted before reaching the lane.
function changeLane(c,to){
  const p=c.pass;
  p.motion={from:c.laneOffset??0,slope:p.slope??0,to,at:0,
    length:Math.max(overtaking.minChangeLength,c.speed*overtaking.changeTime)};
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
  if(m.to!==0){
    if(c.state==='CHANGING_LANE')c.state='OVERTAKING';
  }else{
    c.pass=undefined;c.state='CRUISING';c.followKey=undefined;
    c.nextDecision=now+1000*overtaking.cooldown;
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
      return {key,gap,speed:other.speed,half:trafficShape(other.type).l};
    }
  }else{
    const bike=bikes.find((b,i)=>bikeKey(b,i)===key&&!b.passengerOf);
    if(bike){
      const p=project(corridor(sim.route,c,100,140),bike);
      if(p&&Math.abs(p.side)<2.3&&p.alignment>.65)return {key,gap:p.gap,speed:bike.speed*p.alignment,half:1.05};
    }
  }
}

export function decidePass(sim,c,leader,bikeLead,players,bikes,events,now){
  const cfg=overtaking;
  if(c.nextDecision===undefined)c.nextDecision=now+(c.id*137)%cfg.thinkMs;
  if(now<c.nextDecision)return;
  const near=players.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<cfg.nearRadius);
  c.nextDecision=now+(c.pass?cfg.activeThinkMs:near?cfg.thinkMs:cfg.farThinkMs)+(c.id*43)%91;
  if(c.pass){
    const p=c.pass,lead=trackedLead(sim,c,bikes);
    const subject=lead??{gap:-100,speed:0,half:1,key:undefined};
    const scan=inspect(sim,c,bikes,events,subject);
    const ahead=!lead||lead.gap<=-scan.gapNeeded;
    const behind=!lead||lead.gap>=clearance(c,lead.half,c.speed);
    const laneWidth=sim.route.roadWidths[c.segment]*.49;
    if(p.motion?.to===0){
      // Recheck a merge if a player cuts into its slot after it was reserved.
      // Once mostly back in lane, normal longitudinal braking takes priority.
      if((!scan.merge||(!ahead&&!behind))&&c.laneOffset>laneWidth*.5){
        changeLane(c,laneWidth);
        c.state='ABORTING_OVERTAKE';
      }else{
        if(c.state==='ABORTING_OVERTAKE'&&lead){
          const spare=lead.gap-clearance(c,lead.half,c.speed);
          p.speed=Math.min(c.desiredSpeed,Math.max(0,lead.speed+spare/cfg.changeTime));
        }
        return;
      }
    }
    const danger=!scan.clear||!scan.roadClear||!scan.feasible;
    // When already alongside, compare the time to clear the nose with the
    // time to brake and fall behind the tail; never merge across the leader.
    const retreatTime=lead?Math.max(0,c.speed-lead.speed)/c.braking+
      Math.sqrt(2*Math.max(0,clearance(c,lead.half,c.speed)-lead.gap)/c.braking):0;
    if(c.state!=='ABORTING_OVERTAKE'&&danger&&!ahead&&lead.speed>cfg.minRollingSpeed&&
      (behind||retreatTime<scan.seconds||lead.speed>=c.desiredSpeed+cfg.passBoost)){
      c.state='ABORTING_OVERTAKE';
    }
    if(c.state==='ABORTING_OVERTAKE'&&!behind&&lead.speed<=cfg.minRollingSpeed)c.state='OVERTAKING';
    if(scan.merge&&(ahead||(c.state==='ABORTING_OVERTAKE'&&behind))){
      if(!p.motion||p.motion.to!==0)changeLane(c,0);
      if(ahead)c.state='RETURNING_TO_LANE';
    }
    p.speed=c.state==='ABORTING_OVERTAKE'&&lead?Math.max(0,lead.speed-(behind?0:cfg.retreatSpeedGap)):Math.min(sim.maxSpeed,c.desiredSpeed+cfg.passBoost);
    return;
  }
  let lead=leader&&{key:leader.car.id,gap:leader.gap,speed:leader.speed,half:trafficShape(leader.car.type).l};
  if(bikeLead&&(!lead||bikeLead.gap<lead.gap))lead=bikeLead;
  const truck=c.type===TRUCK_TYPE;
  if(!lead||leader?.car.pass||lead.speed<cfg.minRollingSpeed||lead.gap>cfg.followRange||
    c.desiredSpeed-lead.speed<(truck?cfg.truckMinGain:cfg.minGain)){
    c.state=leader||bikeLead?'FOLLOWING':'CRUISING';c.followKey=undefined;return;
  }
  if(c.followKey!==lead.key){c.followKey=lead.key;c.followSince=now;c.state='FOLLOWING';return;}
  const patience=(cfg.patience+cfg.patienceSpread*((c.id*41)%101)/100)*(truck?cfg.truckPatience:1);
  if(!near||now-c.followSince<patience*1000)return;
  c.state='CHECKING_OVERTAKE';
  const section=passingSection(sim.route,c);
  if(!section||section.width<cfg.minWidth)return;
  const scan=inspect(sim,c,bikes,events,lead);
  if(!scan.feasible||!scan.roadClear||!scan.clear)return;
  const opposite=findOpposite(sim.route,c,section);
  if(!opposite)return;
  c.state='CHANGING_LANE';
  c.pass={key:lead.key,remaining:scan.distance,speed:Math.min(sim.maxSpeed,c.desiredSpeed+cfg.passBoost),
    opposite,width:section.width*.49,slope:0};
  changeLane(c,c.pass.width);
}
