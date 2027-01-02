import roadConfig from "../src/road-event-config.json" with { type: "json" };
import {bypassOffset,mergeEnd} from '../src/work-zone.mjs';

import {HUMP_HALF_LENGTH,HUMP_PASS_SPEED,humpProfile} from "../src/speed-hump-profile.mjs";
import {TRAFFIC_CAR,TRUCK_TYPE,TRUCK_PAINTS,trafficShape,isPatrol} from "./traffic-vehicles.mjs";
import {advancePass,bikeKey,cruisePreference,decidePass,leavingLane,overtaking,passAcceleration,passApproachGap,passingHeight,townIntervals,trafficSpeeds} from './traffic-overtaking.mjs';
import {buildJunctions,junctionStops} from './traffic-junctions.mjs';

function sampleLane(lane,lengths,index,offset){
  while(offset<0){
    index=(index+lane.length-1)%lane.length;
    offset+=lengths[index];
  }
  while(offset>=lengths[index]){
    offset-=lengths[index];
    index=(index+1)%lane.length;
  }
  const a=lane[index],b=lane[(index+1)%lane.length],t=offset/lengths[index];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
}

const axleHalf=TRAFFIC_CAR.frontAxle;
function alignToLane(car,{lane,lengths}){
  const shape=trafficShape(car.type);
  const rear=sampleLane(lane,lengths,car.segment,car.offset-shape.rearAxle);
  const front=sampleLane(lane,lengths,car.segment,car.offset+shape.frontAxle);
  const dx=front[0]-rear[0],dz=front[2]-rear[2];
  car.heading=Math.atan2(dx,dz);
  car.pitch=-Math.atan2(front[1]-rear[1],Math.hypot(dx,dz));
  if(car.type===TRUCK_TYPE){
    // The origin is at the centre of the body, ahead of the tandem rear axle.
    const t=shape.rearAxle/(shape.frontAxle+shape.rearAxle);
    car.x=rear[0]+dx*t;car.y=rear[1]+(front[1]-rear[1])*t;car.z=rear[2]+dz*t;
    const ahead=sampleLane(lane,lengths,car.segment,car.offset+shape.frontAxle+.65);
    const delta=Math.atan2(ahead[0]-front[0],ahead[2]-front[2])-car.heading;
    car.steer=Math.max(-.55,Math.min(.55,Math.atan2(Math.sin(delta),Math.cos(delta))));
  }
}

function bendSpeed(route,segment,offset,acceleration){
  const {lane,path,lengths}=route;
  const here=path.limits[segment],next=path.limits[(segment+1)%lane.length];
  // On a long straight, a slow corner at either end only limits its approach.
  return Math.sqrt(Math.min(here**2+2*acceleration*offset,next**2+3.2*(lengths[segment]-offset)));
}

export function buildTrafficRoute({lane,sections,humps=[],towns=[],dirtRoads=[],sparseRoads=[],radars=[]}) {
  const cells = new Map();
  const key = (x,z) => Math.floor(x/400)+','+Math.floor(z/400);
  const lengths = lane.map(([x,y,z],i) => {
    const next = lane[(i+1)%lane.length];
    return Math.hypot(next[0]-x,next[1]-y,next[2]-z);
  });
  const roadWidths=new Float32Array(lane.length);
  const dirtSections=new Set(dirtRoads);
  const sectionIndex=new Int16Array(lane.length).fill(-1);
  sections.forEach(({start,end,width},i)=>{
    sectionIndex.fill(i,start,end+1);
    if(width>0)roadWidths.fill(width,start,end+1);
  });
  // The exporter anchors each section to its own spatial sample grid.
  for(let i=0;i<lane.length;i++){
    const s=sections[sectionIndex[i]];
    if((i-(s?.start??0)-(s?.sampleOffset??0))%8)continue;
    const [x,,z]=lane[i],k=key(x,z);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(i);
  }
  // Stations along the exported traffic itinerary.
  const path = (() => {
    const starts = [];
    let total = 0;
    lane.forEach((_, i) => {
      starts.push(total);
      total += lengths[i];
    });
    const bends = lane.map((p, i) => {
      const section=sections[sectionIndex[i]];
      const turn=section?.turn??section?.end??i;
      const junction=starts[i]-starts[section?.start??i]<12||starts[turn]-starts[i]<12;
      // Keep the detail at junctions. On the open road, use longer chords
      // so centimetre rounding of the lane samples cannot look like a turn.
      const span=junction?axleHalf:10;
      const a=sampleLane(lane,lengths,i,-span),b=sampleLane(lane,lengths,i,span);
      const angle = Math.atan2(p[0]-a[0], p[2]-a[2]) - Math.atan2(b[0]-p[0], b[2]-p[2]);
      const curvature=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))/span;
      if(!junction)return curvature;
      const prev=lane[(i+lane.length-1)%lane.length],next=lane[(i+1)%lane.length];
      const corner=Math.atan2(p[0]-prev[0],p[2]-prev[2])-Math.atan2(next[0]-p[0],next[2]-p[2]);
      const spacing=(lengths[(i+lane.length-1)%lane.length]+lengths[i])/2;
      return Math.max(curvature,
        Math.abs(Math.atan2(Math.sin(corner),Math.cos(corner)))/Math.max(.25,spacing));
    });
    // Both traffic simulations use the same camera positions. Allow for
    // full cruising speed and normal braking, including during overtakes.
    const cameraLimits=new Float32Array(lane.length).fill(Infinity);
    for(const radar of radars)for(const section of sections){
      if(section.road!==radar.road)continue;
      let nearest=-1,gap=12;
      for(let i=section.start;i<=section.end;i++){
        const dx=lane[i][0]-radar.x;
        if(Math.abs(dx)>gap)continue;
        const d=Math.hypot(dx,lane[i][2]-radar.z);
        if(d<gap){nearest=i;gap=d}
      }
      if(nearest<0)continue;
      const cruise=radar.limit/3.6;
      for(const dir of [-1,1]){
        let i=nearest;
        for(let d=0;d<(dir<0?465:24);){
          const cap=Math.sqrt(cruise**2+3.2*Math.max(0,d-22));
          cameraLimits[i]=Math.min(cameraLimits[i],cap);
          i=(i+dir+lane.length)%lane.length;
          d+=lengths[i];
        }
      }
    }
    const localLimits=bends.map((bend,i)=>{
      const roadSpeed=dirtSections.has(sections[sectionIndex[i]]?.road)?overtaking.dirtRoadSpeed:Infinity;
      let gradeSpeed=Infinity;
      if(sections[sectionIndex[i]]?.interior){
        const next=lane[(i+1)%lane.length],grade=Math.abs(next[1]-lane[i][1])/lengths[i];
        if(grade>.045)gradeSpeed=overtaking.carCruise[1]/(1+6*(grade-.045));
      }
      return Math.min(roadSpeed,gradeSpeed,Math.sqrt(2.1/Math.max(.001,bend)));
    });
    const limits = localLimits.map((localSpeed,i) => {
      let speed=localSpeed,ahead=i,distance=0;
      // Brake early enough to reach a slower bend within the next 100 metres.
      while(distance < 100){
        const next = (ahead + 1) % lane.length;
        distance += lengths[ahead];
        ahead = next;
        speed = Math.min(speed, Math.sqrt(localLimits[ahead]**2 + 3.2*distance));
      }
      return speed;
    });
    return {starts,total,limits,bends,cameraLimits};
  })();
  const route={lane,lengths,cells,key,path,sections,roadWidths,sectionIndex,dirtSections,sparseSections:new Set(sparseRoads)};
  // The outside approaches of the Brisa interchange occur on two itineraries.
  // Align their stations at a common pavement sample so they share one queue.
  const twins=new Map(),otherStation=[];
  sections.forEach((s,i)=>{
    if(s.sharedAt===undefined)return;
    const key=lane[s.sharedAt].join(',')+':'+s.road+':'+s.dir;
    if(twins.has(key)){
      const j=twins.get(key),delta=path.starts[sections[j].sharedAt]-path.starts[s.sharedAt];
      otherStation[i]=delta;otherStation[j]=-delta;
    }else twins.set(key,i);
  });
  const humpStops=humps.flatMap(hump=>laneCrossings(route,hump,hump.width/2));
  return {...route,humpStops,otherStation,townZones:townIntervals(route,towns),junctions:buildJunctions(route)};
}
function laneCrossings(route,crossing,halfWidth,openLane=false){
  const {lane,lengths,cells,key,path}=route;
  const fx=Math.sin(crossing.angle),fz=Math.cos(crossing.angle);
  const nearest=[undefined,undefined];
  // The lane grid stores every eighth point. Project the crossbar onto
  // each nearby directed lane once.
  for(let gx=-1;gx<=1;gx++)for(let gz=-1;gz<=1;gz++){
    const anchors=cells.get(key(crossing.x+400*gx,crossing.z+400*gz))??[];
    for(const anchor of anchors)for(let j=0;j<8&&anchor+j<lane.length;j++){
      const index=anchor+j,a=lane[index],b=lane[(index+1)%lane.length];
      const dx=b[0]-a[0],dz=b[2]-a[2],along=dx*fx+dz*fz;
      if(Math.abs(along)<Math.hypot(dx,dz)*.7||Math.abs(along)<.001)continue;
      const x=a[0]-crossing.x,z=a[2]-crossing.z;
      const t=-(x*fx+z*fz)/along;
      if(t<0||t>1)continue;
      const offset=(x+t*dx)*fz-(z+t*dz)*fx;
      if(crossing.kind==='accident'&&(offset<0)!==openLane)continue;
      const lateral=Math.abs(offset);
      const direction=along<0?0:1;
      if(lateral<=halfWidth&&lateral<(nearest[direction]?.lateral??Infinity)){
        nearest[direction]={lateral,distance:path.starts[index]+t*lengths[index]};
      }
    }
  }
  return nearest.filter(Boolean).map(stop=>stop.distance);
}

const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
// Samples on the shared approaches are identical until the routes split.
// Alternate the itinerary independently of the spawn direction; a nearest
// point search alone always picks the same visit to the same pavement.
function spawnVisit(route,index,id){
  const section=route.sections[route.sectionIndex[index]];
  const delta=route.otherStation[route.sectionIndex[index]];
  if(delta===undefined||index>=section.turn)return index;
  const later=Math.floor((id-1)/2)%2===0;
  if(later!==(delta>0))return index;
  const d=route.path.starts[index]+delta;
  let lo=0,hi=route.lane.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(route.path.starts[mid]<d-.01)lo=mid+1;else hi=mid;}
  const a=route.lane[index],b=route.lane[lo];
  return a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]?lo:index;
}
// Distribute repeated encounters along both approaches, even when the rider stops.
const soloSpawnOffsets=[320,-240,415,-430,225,-150,505,-335,140,-510];
function driverTemperament(id){
  const score=(Math.imul(id,73)>>>0)%100;
  return score<55?'polite':score<84?'indifferent':'inconsiderate';
}
// The regular braking model follows the lane centre. During a diversion
// also look down the actual bypass for riders entering after reservation.
function bypassClearance(car,zone,bikes,shape){
  const s=Math.sin(zone.angle),c=Math.cos(zone.angle);
  const z=(car.x-zone.x)*s+(car.z-zone.z)*c;
  const direction=Math.sign(Math.cos(car.heading-zone.angle));
  const width=zone.width??9.6;
  let space=Infinity;
  for(const bike of bikes){
    const dx=bike.x-zone.x,dz=bike.z-zone.z;
    const forward=dx*s+dz*c,gap=(forward-z)*direction;
    if(gap<=0||Math.abs(forward)>mergeEnd||gap>55)continue;
    const x=dx*c-dz*s;
    const path=bypassOffset(zone.kind,width,forward,-direction*width/4);
    if(Math.abs(x-path)<shape.w+(bike.vehicleId==='saveiro'?1.2:.85))
      space=Math.min(space,Math.max(0,gap-shape.l-4));
  }
  return space;
}

function steerAroundBlock(car,zone){
  const s=Math.sin(zone.angle),c=Math.cos(zone.angle);
  const dx=car.x-zone.x,dz=car.z-zone.z;
  const z=dx*s+dz*c;
  if(Math.abs(z)>=mergeEnd)return false;
  const x=dx*c-dz*s,width=zone.width??9.6;
  const delta=bypassOffset(zone.kind,width,z,x)-x;
  const relative=car.heading-zone.angle;
  const slope=Math.tan(relative);
  const derivative=bypassOffset(zone.kind,width,z+.5,x+.5*slope)-bypassOffset(zone.kind,width,z-.5,x-.5*slope);
  car.x+=delta*c;
  car.z-=delta*s;
  car.heading+=Math.atan(derivative)-Math.atan(slope);
  return true;
}

export class TrafficSimulation {
  cars=[];
  nextId=1;
  last=0;
  closure=undefined;
  closureStops=[];
  constructor(route,limit=10, {minSpeed=6,maxSpeed=overtaking.carCruise[1],minGap=overtaking.followGap,regionLimit=3}={}){
    this.limit=limit;
    this.regionLimit=Math.max(1,Math.min(10,Math.floor(regionLimit)||3));
    this.minSpeed=Math.max(0,Number.isFinite(minSpeed)?minSpeed:6);
    this.maxSpeed=Math.max(0,Math.min(overtaking.carCruise[1],Number.isFinite(maxSpeed)?maxSpeed:overtaking.carCruise[1]));
    this.minGap=Math.max(4.5,Number.isFinite(minGap)?minGap:overtaking.followGap); // centre-to-centre metres for 3.95 m cars
    this.route=route;
  }
  following(){
    const ahead=new Map();
    const {path}=this.route;
    if(this.cars.length<2)return ahead;
    const line=this.cars.flatMap(car=>{
      const start=path.starts[car.segment];
      const distance=start+car.offset;
      const alias=this.route.otherStation[this.route.sectionIndex[car.segment]];
      return alias===undefined?[{car,distance}]:[{car,distance},{car,distance:(distance+alias+path.total)%path.total,alias:true}];
    }).sort((a,b)=>a.distance-b.distance);
    if(line.length<2)return ahead;
    line.forEach(({car,distance,alias},i)=>{
      if(alias)return;
      const shape=trafficShape(car.type);
      for(let j=1;j<line.length;j++){
        const leader=line[(i+j)%line.length],other=leader.car,otherShape=trafficShape(other.type);
        const gap=(leader.distance-distance+path.total)%path.total;
        // Leave room to steer around a stopped vehicle from a standstill.
        const standstillGap=overtaking.standstillGapBonus*(1-Math.min(1,other.speed/6));
        const minimumGap=this.minGap+standstillGap+shape.l+otherShape.l-2*TRAFFIC_CAR.l;
        if(gap>minimumGap+3*car.speed+car.speed**2/(2*car.braking)+40)break;
        if(other===car)continue;
        const overlap=shape.w+otherShape.w+.45;
        const returningAhead=other.pass?.motion?.to===0&&(car.laneOffset??0)<overlap;
        if(!returningAhead&&Math.abs((car.laneOffset??0)-(other.laneOffset??0))>overlap)continue;
        ahead.set(car.id,{car:other,gap,minimumGap,speed:other.speed});
        break;
      }
    });
    return ahead;
  }
  // For a solo ride, place the encounter along the rider's road. Euclidean
  // distance alone can select a parallel road or another arm of a junction.
  soloEncounter(p,heading){
    const {cells,key,lane,path}=this.route;
    const nearby=(x,z)=>{
      const indices=[];
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
        indices.push(...(cells.get(key(x+i*400,z+j*400))??[]));
      return indices;
    };
    const direction=i=>{
      const a=lane[i],b=lane[(i+1)%lane.length];
      return Math.atan2(b[0]-a[0],b[2]-a[2]);
    };
    let closest,score=Infinity;
    for(const i of nearby(p.x,p.z)){
      const [x,,z]=lane[i],distance=Math.hypot(x-p.x,z-p.z);
      const cost=distance+24*(1-Math.cos(direction(i)-heading));
      if(cost<score){score=cost;closest=i;}
    }
    if(closest===undefined || score>115)return;
    closest=spawnVisit(this.route,closest,this.nextId);
    for(let attempt=0;attempt<soloSpawnOffsets.length;attempt++){
      const ahead=!this.cars.length&&!attempt?155:soloSpawnOffsets[(this.nextId+attempt)%soloSpawnOffsets.length];
      const target=(path.starts[closest]+ahead+path.total)%path.total;
      let lo=0,hi=lane.length;
      while(lo+1<hi){const mid=(lo+hi)>>1;if(path.starts[mid]<=target)lo=mid;else hi=mid;}
      const [x,,z]=lane[lo];
      const onward=direction(lo);
      let segment=lo;
      if(this.nextId%2){
        let nearest=32;
        for(const i of nearby(x,z)){
          const d=Math.hypot(x-lane[i][0],z-lane[i][2]);
          if(d<nearest && Math.cos(direction(i)-onward)<-.85){nearest=d;segment=i;}
        }
      }
      const [cx,y,cz]=lane[segment],candidate={x:cx,y,z:cz,segment};
      if(!near(p,candidate,95)&&near(p,candidate,540)&&!this.cars.some(c=>near(c,candidate,70)))return candidate;
    }
  }
  bikeBraking(car,bikes){
    const {lane,lengths}=this.route;
    const shape=trafficShape(car.type);
    const extraLength=shape.l-TRAFFIC_CAR.l;
    // Look far enough to stop at cruise speed, even while entering a bend.
    const approachSpeed=Math.max(car.speed,car.speedLimit??this.maxSpeed);
    const horizon=approachSpeed**2/(2*car.braking)+approachSpeed*3+12;
    let speedLimit=Infinity,braking=car.braking,lead;
    const lateral=car.laneOffset??0;
    for(const [i,bike] of bikes.entries()){
      const prediction=2.3;
      if(!bike.vehicleId || !near(car,bike,horizon+3+Math.abs(bike.speed)*prediction))continue;
      const vx=bike.speed*Math.sin(bike.heading),vz=bike.speed*Math.cos(bike.heading);
      let along=-car.offset,index=car.segment;
      while(along<horizon){
        const next=(index+1)%lane.length,a=lane[index],b=lane[next];
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
        const px=bike.x-a[0]-lateral*dz/(len||1),pz=bike.z-a[2]+lateral*dx/(len||1);
        const projection=(px*dx+pz*dz)/(len*len||1);
        const t=Math.max(0,Math.min(1,projection));
        const distance=along+t*lengths[index];
        const alignment=(Math.sin(bike.heading)*dx+Math.cos(bike.heading)*dz)/(len||1);
        const across=Math.sqrt(Math.max(0,1-alignment*alignment));
        const width=1.65+.8*across+shape.w-TRAFFIC_CAR.w+(bike.trafficHalfWidth??0);
        const inLane=projection>=0&&projection<=1&&distance>0&&distance<=horizon&&Math.hypot(px-t*dx,pz-t*dz)<width;
        let gap=distance,leadSpeed=bike.speed*alignment,heightAt=t;
        // For a crossing bike, check where both would be at the same instant.
        // A bike passing across the road long before the car arrives is harmless.
        if(!inLane && car.speed>1 && Math.abs(bike.speed)*across>.55){
          const begin=Math.max(0,along/car.speed),end=Math.min(prediction,(along+lengths[index])/car.speed);
          if(begin<=end){
            const rx=px+along*dx/lengths[index],rz=pz+along*dz/lengths[index];
            const ux=vx-car.speed*dx/lengths[index],uz=vz-car.speed*dz/lengths[index];
            const time=Math.max(begin,Math.min(end,-(rx*ux+rz*uz)/(ux*ux+uz*uz||1)));
            if(time>0 && Math.hypot(rx+ux*time,rz+uz*time)<width){
              gap=time*car.speed;leadSpeed=0;heightAt=(gap-along)/lengths[index];
            }else gap=-1;
          }else gap=-1;
        }else if(!inLane)gap=-1;
        if(gap>0 && Math.abs(bike.y-a[1]-heightAt*(b[1]-a[1]))<1.6){
          const closing=Math.max(0,car.speed-leadSpeed);
          // Keep moving to clear the opposing lane while there is time to
          // return. Braking too early can trap the car next to its target.
          if(inLane&&car.pass&&lateral>1.3&&leadSpeed< -1&&
            (gap-shape.l-(bike.trafficHalfLength??1.05))/Math.max(1,closing)>car.pass.escapeSeconds+1)break;
          // Keep the approach unchanged until the last 22 metres. Open up
          // the final standstill gap only when approaching a stopped rider.
          const stopped=1-Math.min(1,Math.abs(bike.speed)/2);
          const approach=Math.max(0,Math.min(1,(22-gap)/12));
          const key=bikeKey(bike,i);
          const candidate=inLane&&(alignment>.82&&bike.speed>=0||stopped>.9)&&
            !bike.walker&&!bike.fallen&&!bike.passengerOf&&!bike.trafficHalfLength;
          const departing=candidate&&leavingLane(car,key);
          const stopGap=departing?shape.l+1.05+.8:5+extraLength+(bike.trafficHalfLength??0)+5*stopped*approach;
          const free=Math.max(0,gap-stopGap);
          if(candidate&&(!lead||gap<lead.gap)){
            lead={key,gap,speed:Math.max(0,leadSpeed),half:1.05,width:.45};
          }
          const reaction=car.braking*1.45;
          const safe=Math.max(0,leadSpeed+Math.sqrt(reaction*reaction+2*car.braking*free)-reaction);
          speedLimit=Math.min(speedLimit,safe<.08?0:safe);
          // Required deceleration rises with closing speed squared and remaining
          // stopping distance. Even a last-second cut-in is limited by tyre grip.
          const finalGap=5+extraLength+(bike.trafficHalfLength??0)+5*stopped;
          const available=Math.max(.25,Math.min(free-.65*closing,
            gap-(departing?stopGap:finalGap)-.12*closing));
          braking=Math.max(braking,Math.min(9.5,closing*closing/(2*available)));
          break;
        }
        along+=lengths[index];index=next;
      }
    }
    return {speedLimit,braking,lead};
  }
  setClosure(closure){
    const old=this.closure;
    if(old===closure||old&&closure&&old.kind===closure.kind&&old.x===closure.x&&old.z===closure.z&&
       old.angle===closure.angle&&old.width===closure.width)return;
    this.closure=closure;
    this.crossingCar=undefined;
    this.closureStops=[];
    this.openStops=[];
    if(!closure)return;
    const halfWidth=((closure.width??9.6)+1)/2;
    this.closureStops=laneCrossings(this.route,closure,halfWidth);
    if(closure.kind==='accident')this.openStops=laneCrossings(this.route,closure,halfWidth,true);
  }
  reserveCorridor(bikes){
    const gaps=new Map(),opposing=new Map();
    const {starts,total}=this.route.path;
    for(const car of this.cars){
      const position=starts[car.segment]+car.offset;
      const nearest=stops=>{
        let distance=Infinity;
        for(const stop of stops){
          const gap=(stop-position+total+total/2)%total-total/2;
          if(Math.abs(gap)<Math.abs(distance))distance=gap;
        }
        return distance;
      };
      const blocked=nearest(this.closureStops),open=nearest(this.openStops);
      if(Math.abs(open)<Math.abs(blocked))opposing.set(car,open);
      else if(Number.isFinite(blocked))gaps.set(car,blocked);
    }
    // Keep the single lane reserved until the rear clears the opposite merge.
    if((gaps.get(this.crossingCar)??-Infinity)<-mergeEnd-5){
      this.crossingCar=undefined;
      let nearest=65;
      for(const [car,gap] of gaps){
        if(gap>=0&&gap<nearest){nearest=gap;this.crossingCar=car}
      }
      if(this.crossingCar&&this.closure.kind==='accident'){
        // Through traffic has priority. Never make an approaching vehicle
        // brake inside its stopping distance to let someone borrow its lane.
        const busy=[...opposing].some(([car,gap])=>gap>=-mergeEnd-5&&
          gap<mergeEnd+10+car.speed*1.5+car.speed**2/(2*car.braking));
        const zone=this.closure,s=Math.sin(zone.angle),c=Math.cos(zone.angle);
        const rider=bikes.some(b=>{
          const dx=b.x-zone.x,dz=b.z-zone.z,x=dx*c-dz*s,z=dx*s+dz*c;
          if(x>0||x<-(zone.width??9.6)/2-1)return false;
          const approach=(b.speed??0)*Math.cos((b.heading??0)-zone.angle);
          return Math.abs(z)<mergeEnd+5||z*approach<0&&Math.abs(z)<mergeEnd+Math.abs(approach)*12;
        });
        if(busy||rider)this.crossingCar=undefined;
      }
    }
    // Only hold new arrivals after the yielding driver has committed.
    if(this.crossingCar)for(const [car,gap] of opposing)gaps.set(car,gap);
    return gaps;
  }
  step(players,now,soloHeading,bikes=players,closures=[]){
    const dt=this.last?Math.min(1,Math.max(0,(now-this.last)/1000)):0;
    this.last=now;
    this.setClosure(closures[0]);
    const works=this.closure&&this.closure.kind!=='animals'?this.reserveCorridor(bikes):undefined;
    const following=this.following();
    const yields=junctionStops(this,bikes,dt);
    // Sense and reserve before moving anyone. The room is authoritative, and
    // an earlier reservation is visible to the next driver's decision this tick.
    const responses=new Map();
    const passing=this.cars.filter(car=>car.pass);
    for(const c of this.cars){
      // Start only beside the rider. A patrol never steers toward or follows a rider.
      if(isPatrol(c.id,c.type)){
        const request=bikes.find(b=>b.patrolId===c.id&&near(b,c,c.inspectionUntil?180:75)&&Math.abs(b.y-c.y)<5);
        if(!request)c.inspectionUntil=undefined;
        else c.inspectionUntil??=now+24000;
        c.inspecting=!!request&&now<c.inspectionUntil;
        c.holdPosition=c.inspecting&&Math.abs(request.speed)<.45;
      }
      const speeds=trafficSpeeds(this,c,c.speed*dt);
      const cameraLimit=this.route.path.cameraLimits[c.segment];
      c.desiredSpeed=Math.min(speeds.desired,cameraLimit);
      c.speedLimit=Math.min(speeds.limit,cameraLimit);
      const reach=c.speed**2/(2*c.braking)+90;
      const opposing=(c.pass?this.cars:passing).filter(other=>other!==c&&Math.cos(other.heading-c.heading)<-.55&&near(other,c,reach));
      const obstacles=opposing.length?bikes.concat(opposing.map(other=>({
        ...other,vehicleId:'npc',trafficHalfLength:trafficShape(other.type).l,trafficHalfWidth:trafficShape(other.type).w,
      }))):bikes;
      const response=this.bikeBraking(c,obstacles);
      const priorPass=c.pass;
      const escapeSeconds=priorPass?.escapeSeconds;
      if(c.pass||(!c.inspecting&&response.braking<=c.braking))
        decidePass(this,c,following.get(c.id),response.lead,players,bikes,closures,now);
      const departureStarted=!priorPass&&c.pass&&response.lead;
      const escapeChanged=priorPass&&c.pass&&c.pass.escapeSeconds!==escapeSeconds;
      responses.set(c.id,departureStarted||escapeChanged?this.bikeBraking(c,obstacles):response);
    }
    for(const c of this.cars){
      const {lane,lengths}=this.route;
      const truck=c.type===TRUCK_TYPE,shape=trafficShape(c.type);
      const bendLimit=bendSpeed(this.route,c.segment,c.offset,c.acceleration)*(truck ? .78 : 1);
      let target=Math.min(c.pass?.speed??c.desiredSpeed,bendLimit,c.speedLimit);
      const leader=following.get(c.id);
      const dirt=this.route.dirtSections.has(this.route.sections[this.route.sectionIndex[c.segment]]?.road);
      const followTime=c.headway*(dirt?1.5:1);
      let minimumGap=leader?.minimumGap;
      if(leader){
        const leaving=leavingLane(c,leader.car.id);
        const approaching=c.approachKey===leader.car.id&&leader.speed>=overtaking.minRollingSpeed;
        const passingRolling=leaving&&!c.pass.stopped;
        if(approaching||passingRolling){
          minimumGap=shape.l+trafficShape(leader.car.type).l+passApproachGap(leader.car.type);
          if(approaching)target=Math.min(bendLimit,c.speedLimit,Math.max(target,leader.speed+overtaking.approachBoost));
        }else if(leaving)minimumGap=shape.l+trafficShape(leader.car.type).l+.8;
        const headway=approaching||passingRolling ? 0 : leaving ? .35 : followTime*overtaking.followHeadwayScale;
        const spare=leader.gap-minimumGap-headway*leader.speed;
        const reaction=c.braking*headway;
        const delta=spare>0?Math.sqrt(reaction**2+2*c.braking*spare)-reaction:spare*.55;
        target=Math.min(target,Math.max(0,leader.speed+delta));
      }
      const response=responses.get(c.id);
      if(response.lead?.speed>.8&&!leavingLane(c,response.lead.key)){
        const lead=response.lead;
        target=Math.min(target,Math.max(0,lead.speed+.55*(lead.gap-Math.max(8,this.minGap)-followTime*c.speed)));
      }
      target=Math.min(target,response.speedLimit);
      let stopSpace=yields.get(c.id)??Infinity;
      const zone=c===this.crossingCar?this.closure:c.finishingZone;
      if(zone)stopSpace=Math.min(stopSpace,bypassClearance(c,zone,bikes,shape));
      const position=this.route.path.starts[c.segment]+c.offset;
      let humpGap=Infinity;
      const clearHump=HUMP_HALF_LENGTH+Math.max(shape.frontAxle,shape.rearAxle);
      for(const stop of this.route.humpStops){
        const forward=(stop-position+this.route.path.total)%this.route.path.total;
        const gap=forward>this.route.path.total-clearHump?forward-this.route.path.total:forward;
        if(gap<humpGap&&gap<115)humpGap=gap;
      }
      if(Number.isFinite(humpGap)){
        const approach=Math.max(0,humpGap-clearHump-1);
        target=Math.min(target,Math.sqrt(HUMP_PASS_SPEED**2+2*1.65*approach));
      }
      if(works){
        const gap=works.get(c)??Infinity;
        if(gap>=0&&gap<180&&c!==this.crossingCar)
          stopSpace=Math.min(stopSpace,Math.max(0,gap-mergeEnd-shape.l-2));
        if(c===this.crossingCar||gap>=0)
          target=Math.min(target,Math.sqrt(6**2+2*c.braking*Math.max(0,gap-mergeEnd)));
      }else for(const stop of this.closureStops){
        const gap=(stop-position+this.route.path.total)%this.route.path.total;
        if(gap<180)stopSpace=Math.min(stopSpace,Math.max(0,gap-8-(shape.l-TRAFFIC_CAR.l)));
      }
      if(Number.isFinite(stopSpace)){
        const reaction=c.braking*1.45;
        const safe=Math.sqrt(reaction*reaction+2*c.braking*stopSpace)-reaction;
        target=Math.min(target,safe<.08?0:safe);
        if(leader&&leader.speed<.08&&target<.08)target=0;
      }
      const emergency=response.braking>c.braking&&target<c.speed;
      if(!c.pass&&emergency)c.state='EMERGENCY_BRAKING';
      else if(c.state==='EMERGENCY_BRAKING')c.state=leader||response.lead?'FOLLOWING':'CRUISING';
      const previousSpeed=c.speed;
      const passingVehicle=c.state==='OVERTAKING'&&c.pass&&!c.pass.stopped&&typeof c.pass.key==='number';
      const acceleration=passingVehicle?passAcceleration(c):c.acceleration;
      // Slow as the order is issued, then brake to a full stop for the document check.
      if(c.inspecting)target=Math.min(target,c.holdPosition?0:2);
      const braking=c.inspecting?Math.max(response.braking,c.holdPosition?12:8):response.braking;
      const change=Math.max(-braking*dt,Math.min(acceleration*dt,target-c.speed));
      c.speed+=change;
      let travel=dt*c.speed;
      if(change<0 && response.speedLimit===target)travel-=.5*dt*change;
      if(leader && dt>0){
        const available=Math.max(0,leader.gap-minimumGap+Math.min(leader.speed,target)*dt);
        if(travel>available){
          travel=available;
          c.speed=Math.min(c.speed,travel/dt);
        }
      }
      if(dt>0&&travel>stopSpace){
        travel=stopSpace;
        c.speed=Math.min(c.speed,stopSpace/dt);
      }
      if(dt>0)c.brakeLit=previousSpeed-c.speed>.22*dt||(c.speed<.10&&target<.10);
      c.offset+=travel;
      let next=(c.segment+1)%lane.length;
      let length=lengths[c.segment];
      while(c.offset>=length){
        c.offset-=length;c.segment=next;next=(next+1)%lane.length;
        length=lengths[c.segment];
      }
      const a=lane[c.segment],b=lane[next],t=c.offset/length;
      c.x=a[0]+(b[0]-a[0])*t;c.y=a[1]+(b[1]-a[1])*t;c.z=a[2]+(b[2]-a[2])*t;
      const previousHeading=c.heading,wasPassing=!!c.pass;
      alignToLane(c,this.route);
      advancePass(c,travel,now);
      if(c.laneOffset){
        c.x+=Math.cos(c.heading)*c.laneOffset;
        c.z-=Math.sin(c.heading)*c.laneOffset;
        c.y=passingHeight(this.route,c,c.y);
        c.heading+=Math.atan(c.pass?.slope??0);
      }
      // Finish the curve even if the cones despawn mid-crossing.
      if(zone)c.finishingZone=steerAroundBlock(c,zone)?zone:undefined;
      if(travel>.001&&(!truck||wasPassing||zone)){
        const turn=c.heading-previousHeading;
        c.steer=Math.max(-.55,Math.min(.55,Math.atan((shape.frontAxle+shape.rearAxle)*Math.atan2(Math.sin(turn),Math.cos(turn))/travel)));
      }
      if(Number.isFinite(humpGap)){
        const gap=humpGap-travel;
        const front=humpProfile(gap-shape.frontAxle),rear=humpProfile(gap+shape.rearAxle);
        const wheelbase=shape.frontAxle+shape.rearAxle;
        c.y+=rear+(front-rear)*shape.rearAxle/wheelbase;
        c.pitch-=Math.atan2(front-rear,wheelbase);
      }
      if(players.some(p=>near(p,c,1400)))c.seen=now;
    }
    this.cars=this.cars.filter(c=>now-c.seen<15000);
    const localCount=p=>this.cars.filter(c=>near(p,c,soloHeading===undefined?1150:540)).length;
    for(const p of [...players].sort((a,b)=>localCount(a)-localCount(b))){
      if(this.cars.length>=this.limit||localCount(p)>=this.regionLimit)continue;
      const {cells,key,lane}=this.route;
      let best,score=Infinity;
      const preferred=710+((this.nextId*73)%210);
      if(soloHeading!==undefined){
        if(now<(this.nextSoloSpawn??0))continue;
        this.nextSoloSpawn=now+850;
        best=this.soloEncounter(p,soloHeading);
      }else{
       const saturated=players.filter(player=>localCount(player)>=this.regionLimit);
       const hasHeading=Number.isFinite(p.heading);
       const forwardX=hasHeading?Math.sin(p.heading):0,forwardZ=hasHeading?Math.cos(p.heading):0;
       const desiredDirection=this.nextId%2===0?1:-1;
       const desiredSide=Math.floor((this.nextId-1)/2)%2===0?-1:1;
       for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
        for(const i of cells.get(key(p.x+400*dx,p.z+400*dz))??[]){
          const [x,y,z]=lane[i],candidate={x,y,z};
          const d=Math.hypot(x-p.x,z-p.z);
          if(d<670||d>1100)continue;
          let cost=Math.abs(d-preferred);
          if(hasHeading){
            // Spread encounters between directions and across both approaches
            // instead of filling a region from one radial shell in one lane.
            const next=lane[(i+1)%lane.length],vx=next[0]-x,vz=next[2]-z;
            const headingDot=(vx*forwardX+vz*forwardZ)/(Math.hypot(vx,vz)||1);
            const sideDot=((x-p.x)*forwardX+(z-p.z)*forwardZ)/d;
            cost+=50*(1-headingDot*desiredDirection)+32*(1-sideDot*desiredSide);
          }
          if(cost>=score)continue;
          if(players.some(player=>near(player,candidate,670))||saturated.some(player=>near(player,candidate,1150))||this.cars.some(car=>near(car,candidate,90)))continue;
          score=cost;best={...candidate,segment:i};
        }
       }
      }
      const candidateRoad=best&&this.route.sections[this.route.sectionIndex[best.segment]]?.road;
      if(this.route.sparseSections.has(candidateRoad)&&localCount(p)>=Math.ceil(this.regionLimit/2))continue;
      if(best&&!this.cars.some(c=>c.pass&&near(c,best,c.pass.remaining+40))&&
        (!this.closure||!near(best,this.closure,roadConfig.closureTrafficClearance))){
        const id=this.nextId++;
        best.segment=spawnVisit(this.route,best.segment,id);
        const truck=id%7===3;
        const type=truck?TRUCK_TYPE:id%3,preference=cruisePreference(id);
        const car={...best,id,offset:0,preference,
          acceleration:(1.1+.12*(id%4))*(truck ? .75 : 1),
          braking:(2.3+.15*(id%3))*(truck ? .85 : 1),
          headway:1.3+.1*(id%5)+(truck ? .25 : 0),seen:now,type,state:'CRUISING'};
        car.speed=Math.min(trafficSpeeds(this,car).desired,this.route.path.cameraLimits[best.segment],this.route.path.limits[best.segment]*(truck ? .78 : 1));
        if(truck)car.paint=Math.floor(Math.random()*TRUCK_PAINTS.length);
        alignToLane(car,this.route);
        this.cars.push(car);
      }
    }
    this.updateBeams(bikes,now);
  }
  wrongWayAhead(car,bike){
    const range=150;
    if(bike.walker||bike.fallen||!near(car,bike,range+3))return false;
    const {lane,lengths,roadWidths}=this.route;
    const direction=bike.heading+(bike.speed<-.25?Math.PI:0);
    const fx=Math.sin(direction),fz=Math.cos(direction);
    let distance=-car.offset,index=car.segment;
    for(let checked=0;checked<lane.length&&distance<range;checked++){
      const next=(index+1)%lane.length,a=lane[index],b=lane[next];
      const dx=b[0]-a[0],dz=b[2]-a[2],lengthSquared=dx*dx+dz*dz;
      if(lengthSquared>0){
        const length=Math.sqrt(lengthSquared);
        const x=bike.x-a[0],z=bike.z-a[2];
        const t=(x*dx+z*dz)/lengthSquared;
        const ahead=distance+t*lengths[index];
        const lateral=(x*dz-z*dx)/length;
        // The exported lane is 24.5% of the road width from its centre.
        const width=roadWidths[index];
        if(t>=0&&t<=1&&ahead>0&&ahead<=range&&
          lateral>=(width?-.255*width:-1.65)&&lateral<(width?.245*width:1.65)&&
          Math.abs(bike.y-a[1]-t*(b[1]-a[1]))<1.6&&
          (fx*dx+fz*dz)/length<-.55)return true;
      }
      distance+=lengths[index];
      index=next;
    }
    return false;
  }
  updateBeams(bikes,now){
    for(const car of this.cars){
      const fx=Math.sin(car.heading),fz=Math.cos(car.heading);
      let encountered=false,alerted=false;
      const inspect=(other,playerHighBeam=false)=>{
        if(other===car||Math.abs(other.y-car.y)>5)return;
        const dx=other.x-car.x,dz=other.z-car.z,forward=dx*fx+dz*fz;
        const lateral=Math.abs(dx*fz-dz*fx);
        const alignment=Math.cos(other.heading-car.heading);
        const opposing=alignment<-.55;
        if(!Number.isFinite(alignment)||(!opposing&&alignment<.6))return;
        const range=(opposing?150:65)+(car.dipped?20:0);
        if(forward<=0||forward>range||lateral>Math.min(12,4+forward*.16))return;
        encountered=true;
        if(playerHighBeam&&opposing&&forward<=115)alerted=true;
      };
      for(const other of this.cars)inspect(other);
      for(const bike of bikes)inspect(bike.walker||bike,!bike.walker&&!bike.fallen&&bike.highBeam===true&&bike.headlightOn!==false);
      car.encounterSince=encountered?(car.encounterSince??now):undefined;
      car.alertSince=alerted?(car.alertSince??now):undefined;
      if(!alerted){car.replied=false;car.replyUntil=undefined}
      const encounterTime=car.encounterSince===undefined?0:now-car.encounterSince;
      const alertTime=car.alertSince===undefined?0:now-car.alertSince;
      const profile=driverTemperament(car.id);
      const dip=encountered&&(profile==='polite'||(profile==='indifferent'&&
        ((car.id%2===0&&encounterTime>=900+180*(car.id%5))||(car.id%3!==0&&alertTime>=650))));
      const warn=bikes.some(bike=>this.wrongWayAhead(car,bike));
      // Reply once per sustained approach, with a cooldown between encounters.
      if(!warn&&profile!=='polite'&&car.id%3===1&&alertTime>=800&&!car.replied&&now>=(car.nextReplyAt??0)){
        car.replyUntil=now+220;
        car.nextReplyAt=now+6500;
        car.replied=true;
      }
      if(warn)car.flashAt??=now;
      else car.flashAt=undefined;
      const flashing=warn?(now-car.flashAt)%480<240:alerted&&now<(car.replyUntil??0);
      car.dipped=dip;
      car.beamMode=flashing?2:(dip||warn)?0:1;
    }
  }
  packet(){
    const round=n=>Math.round(n*100)/100;
    return {type:'traffic',at:this.last,steers:this.cars.map(c=>round(c.steer??0)),beams:this.cars.map(c=>c.beamMode??1),brakes:this.cars.map(c=>c.brakeLit===true),cars:this.cars.map(c=>{
      const pose=[c.id,c.type,round(c.x),round(c.y),round(c.z),round(c.heading),round(c.pitch),round(c.speed)];
      if(c.type===TRUCK_TYPE)pose.push(round(c.steer??0),c.paint??0);
      return pose;
    })};
  }
}
