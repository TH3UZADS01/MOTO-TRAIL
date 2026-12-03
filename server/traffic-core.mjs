import roadConfig from "../src/road-event-config.json" with { type: "json" };

import {HUMP_HALF_LENGTH,HUMP_PASS_SPEED,humpProfile} from "../src/speed-hump-profile.mjs";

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

const axleHalf=1.28;
function alignToLane(car,{lane,lengths}){
  const rear=sampleLane(lane,lengths,car.segment,car.offset-axleHalf);
  const front=sampleLane(lane,lengths,car.segment,car.offset+axleHalf);
  const dx=front[0]-rear[0],dz=front[2]-rear[2];
  car.heading=Math.atan2(dx,dz);
  car.pitch=-Math.atan2(front[1]-rear[1],Math.hypot(dx,dz));
}

function bendSpeed(route,segment,offset,acceleration){
  const {lane,path,lengths}=route;
  const here=path.limits[segment],next=path.limits[(segment+1)%lane.length];
  // On a long straight, a slow corner at either end only limits its approach.
  return Math.sqrt(Math.min(here**2+2*acceleration*offset,next**2+3.2*(lengths[segment]-offset)));
}

export function buildTrafficRoute({lane,sections,humps=[]}) {
  const cells = new Map();
  const key = (x,z) => Math.floor(x/400)+','+Math.floor(z/400);
  const lengths = lane.map(([x,y,z],i) => {
    const next = lane[(i+1)%lane.length];
    return Math.hypot(next[0]-x,next[1]-y,next[2]-z);
  });
  lane.forEach(([x,,z],i) => {
    if (i%8) return;
    const k=key(x,z);
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(i);
  });
  // The exported circuit visits every road segment once per direction.
  const path = (() => {
    const starts = [];
    let total = 0;
    const bends = lane.map((p, i) => {
      starts.push(total);
      total += lengths[i];
      const a=sampleLane(lane,lengths,i,-axleHalf),b=sampleLane(lane,lengths,i,axleHalf);
      const angle = Math.atan2(p[0]-a[0], p[2]-a[2]) - Math.atan2(b[0]-p[0], b[2]-p[2]);
      const prev=lane[(i+lane.length-1)%lane.length],next=lane[(i+1)%lane.length];
      const corner=Math.atan2(p[0]-prev[0],p[2]-prev[2])-Math.atan2(next[0]-p[0],next[2]-p[2]);
      const spacing=(lengths[(i+lane.length-1)%lane.length]+lengths[i])/2;
      return Math.max(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))/axleHalf,
        Math.abs(Math.atan2(Math.sin(corner),Math.cos(corner)))/Math.max(.25,spacing));
    });
    const limits = bends.map((bend,i) => {
      let speed = Math.sqrt(2.1 / Math.max(.001,bend)), ahead = i, distance = 0;
      // Brake early enough to reach a slower bend within the next 100 metres.
      while(distance < 100){
        const next = (ahead + 1) % lane.length;
        distance += lengths[ahead];
        ahead = next;
        speed = Math.min(speed, Math.sqrt(2.1/Math.max(.001,bends[ahead]) + 3.2*distance));
      }
      return speed;
    });
    return {starts,total,limits};
  })();
  const roadWidths=new Float32Array(lane.length);
  for(const {start,end,width} of sections)if(width>0)roadWidths.fill(width,start,end+1);
  const route={lane,lengths,cells,key,path,sections,roadWidths};
  const humpStops=humps.flatMap(hump=>laneCrossings(route,hump,hump.width/2));
  return {...route,humpStops};
}
function laneCrossings(route,crossing,halfWidth){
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
      const lateral=Math.abs((x+t*dx)*fz-(z+t*dz)*fx);
      const direction=along<0?0:1;
      if(lateral<=halfWidth&&lateral<(nearest[direction]?.lateral??Infinity)){
        nearest[direction]={lateral,distance:path.starts[index]+t*lengths[index]};
      }
    }
  }
  return nearest.filter(Boolean).map(stop=>stop.distance);
}

const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
function driverTemperament(id){
  const score=(Math.imul(id,73)>>>0)%100;
  return score<55?'polite':score<84?'indifferent':'inconsiderate';
}
export class TrafficSimulation {
  cars=[];
  nextId=1;
  last=0;
  closure=undefined;
  closureStops=[];
  constructor(route,limit=10, {minSpeed=6,maxSpeed=19,minGap=8,regionLimit=3}={}){
    this.limit=limit;
    this.regionLimit=Math.max(1,Math.min(10,Math.floor(regionLimit)||3));
    this.minSpeed=Math.max(0,Number.isFinite(minSpeed)?minSpeed:6);
    this.maxSpeed=Math.max(this.minSpeed,Number.isFinite(maxSpeed)?maxSpeed:19);
    this.minGap=Math.max(4.5,Number.isFinite(minGap)?minGap:8); // centre-to-centre metres for 3.95 m cars
    this.route=route;
  }
  following(){
    const ahead=new Map();
    const {path}=this.route;
    const line=this.cars.map(car=>{
      const start=path.starts[car.segment];
      const distance=start+car.offset;
      return {car,distance};
    }).sort((a,b)=>a.distance-b.distance);
    if(line.length<2)return ahead;
    line.forEach(({car,distance},i)=>{
      const leader=line[(i+1)%line.length];
      const gap=(leader.distance-distance+path.total)%path.total;
      if(gap <= this.minGap+3*this.maxSpeed+40)ahead.set(car.id,{gap,speed:leader.car.speed});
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
    const ahead=this.cars.length?320+(this.nextId%3)*85:155;
    const target=(path.starts[closest]+ahead)%path.total;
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
    if(!near(p,candidate,95) && !this.cars.some(c=>near(c,candidate,70)))return candidate;
  }
  bikeBraking(car,bikes){
    const {lane,lengths}=this.route;
    // Look far enough to stop at cruise speed, even while entering a bend.
    const horizon=this.maxSpeed*this.maxSpeed/(2*car.braking)+this.maxSpeed*3+12;
    let speedLimit=Infinity,braking=car.braking;
    for(const bike of bikes){
      const prediction=2.3;
      if(!bike.vehicleId || !near(car,bike,horizon+3+Math.abs(bike.speed)*prediction))continue;
      const vx=bike.speed*Math.sin(bike.heading),vz=bike.speed*Math.cos(bike.heading);
      let along=-car.offset,index=car.segment;
      while(along<horizon){
        const next=(index+1)%lane.length,a=lane[index],b=lane[next];
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
        const px=bike.x-a[0],pz=bike.z-a[2];
        const t=Math.max(0,Math.min(1,(px*dx+pz*dz)/(len*len||1)));
        const distance=along+t*lengths[index];
        const alignment=(Math.sin(bike.heading)*dx+Math.cos(bike.heading)*dz)/(len||1);
        const across=Math.sqrt(Math.max(0,1-alignment*alignment));
        const width=1.65+.8*across;
        const inLane=distance>0 && distance<=horizon && Math.hypot(px-t*dx,pz-t*dz)<width;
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
          // Keep the approach unchanged until the last 22 metres. Open up
          // the final standstill gap only when approaching a stopped rider.
          const stopped=1-Math.min(1,Math.abs(bike.speed)/2);
          const approach=Math.max(0,Math.min(1,(22-gap)/12));
          const free=Math.max(0,gap-5-5*stopped*approach);
          const reaction=car.braking*1.45;
          const safe=Math.max(0,leadSpeed+Math.sqrt(reaction*reaction+2*car.braking*free)-reaction);
          speedLimit=Math.min(speedLimit,safe<.08?0:safe);
          // Required deceleration rises with closing speed squared and remaining
          // stopping distance. Even a last-second cut-in is limited by tyre grip.
          const available=Math.max(.25,free-.65*closing);
          braking=Math.max(braking,Math.min(9.5,closing*closing/(2*available)));
          break;
        }
        along+=lengths[index];index=next;
      }
    }
    return {speedLimit,braking};
  }
  setClosure(closure){
    if(this.closure===closure)return;
    this.closure=closure;
    this.closureStops=[];
    if(!closure)return;
    this.closureStops=laneCrossings(this.route,closure,((closure.width??9.6)+1)/2);
  }
  step(players,now,soloHeading,bikes=players,closures=[]){
    const dt=this.last?Math.min(1,Math.max(0,(now-this.last)/1000)):0;
    this.last=now;
    this.setClosure(closures.find(event=>event.kind==='closure'));
    const following=this.following();
    for(const c of this.cars){
      const {lane,lengths}=this.route;
      const bendLimit=bendSpeed(this.route,c.segment,c.offset,c.acceleration);
      let target=Math.min(Math.max(this.minSpeed,this.maxSpeed*c.preference),bendLimit);
      const leader=following.get(c.id);
      if(leader){
        const spare=leader.gap-this.minGap-c.headway*c.speed;
        target=Math.min(target,Math.max(0,leader.speed+spare*.55));
      }
      const response=this.bikeBraking(c,bikes);
      target=Math.min(target,response.speedLimit);
      let closureSpace=Infinity;
      const position=this.route.path.starts[c.segment]+c.offset;
      let humpGap=Infinity;
      const clearHump=HUMP_HALF_LENGTH+axleHalf;
      for(const stop of this.route.humpStops){
        const forward=(stop-position+this.route.path.total)%this.route.path.total;
        const gap=forward>this.route.path.total-clearHump?forward-this.route.path.total:forward;
        if(gap<humpGap&&gap<115)humpGap=gap;
      }
      if(Number.isFinite(humpGap)){
        const approach=Math.max(0,humpGap-clearHump-1);
        target=Math.min(target,Math.sqrt(HUMP_PASS_SPEED**2+2*1.65*approach));
      }
      for(const stop of this.closureStops){
        const gap=(stop-position+this.route.path.total)%this.route.path.total;
        if(gap<180)closureSpace=Math.min(closureSpace,Math.max(0,gap-8));
      }
      if(Number.isFinite(closureSpace)){
        const reaction=c.braking*1.45;
        const safe=Math.sqrt(reaction*reaction+2*c.braking*closureSpace)-reaction;
        target=Math.min(target,safe<.08?0:safe);
        if(leader&&leader.speed<.08&&target<.08)target=0;
      }
      const previousSpeed=c.speed;
      const change=Math.max(-response.braking*dt,Math.min(c.acceleration*dt,target-c.speed));
      c.speed+=change;
      let travel=dt*c.speed;
      if(change<0 && response.speedLimit===target)travel-=.5*dt*change;
      if(leader && dt>0){
        const available=Math.max(0,leader.gap-this.minGap);
        if(travel>available){
          travel=available;
          c.speed=Math.min(c.speed,travel/dt);
        }
      }
      if(dt>0&&travel>closureSpace){
        travel=closureSpace;
        c.speed=Math.min(c.speed,closureSpace/dt);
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
      alignToLane(c,this.route);
      if(Number.isFinite(humpGap)){
        const gap=humpGap-travel;
        const front=humpProfile(gap-axleHalf),rear=humpProfile(gap+axleHalf);
        c.y+=(front+rear)/2;
        c.pitch-=Math.atan2(front-rear,axleHalf*2);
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
      if(soloHeading!==undefined)best=this.soloEncounter(p,soloHeading);
      else for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
        for(const i of cells.get(key(p.x+400*dx,p.z+400*dz))??[]){
          const [x,y,z]=lane[i],candidate={x,y,z};
          const d=Math.hypot(x-p.x,z-p.z);
          if(d<670||d>990||Math.abs(d-preferred)>=score)continue;
          if(players.some(player=>near(player,candidate,670) || (near(player,candidate,1150) && localCount(player)>=this.regionLimit))||this.cars.some(car=>near(car,candidate,90)))continue;
          score=Math.abs(d-preferred);best={...candidate,segment:i};
        }
      }
      if(best&&(!this.closure||!near(best,this.closure,roadConfig.closureTrafficClearance))){
        const id=this.nextId++;
        const preference=.83+.04*(id%5);
        const speed=Math.min(Math.max(this.minSpeed,this.maxSpeed*preference),this.route.path.limits[best.segment]);
        const car={...best,id,offset:0,speed,preference,acceleration:1.1+.12*(id%4),braking:2.3+.15*(id%3),headway:1.3+.1*(id%5),seen:now,type:id%3,state:'moving'};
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
    return {type:'traffic',at:this.last,beams:this.cars.map(c=>c.beamMode??1),brakes:this.cars.map(c=>c.brakeLit===true),cars:this.cars.map(c=>[c.id,c.type,round(c.x),round(c.y),round(c.z),round(c.heading),round(c.pitch),round(c.speed)])};
  }
}
