export function buildTrafficRoute({lane,sections}) {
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
    const point = i => lane[(i + lane.length) % lane.length];
    const starts = [];
    let total = 0;
    const bends = lane.map((p, i) => {
      starts.push(total);
      total += lengths[i];
      const a = point(i - 3), b = point(i + 3);
      const angle = Math.atan2(p[0]-a[0], p[2]-a[2]) - Math.atan2(b[0]-p[0], b[2]-p[2]);
      const distance = Math.hypot(b[0]-a[0], b[2]-a[2]) / 2;
      return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / Math.max(1, distance);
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
  return {lane,lengths,cells,key,path,sections};
}
const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
export class TrafficSimulation {
  cars=[];
  nextId=1;
  last=0;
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
  step(players,now){
    const dt=this.last?Math.min(1,Math.max(0,(now-this.last)/1000)):0;
    this.last=now;
    const following=this.following();
    for(const c of this.cars){
      const {lane,lengths}=this.route;
      const bendLimit=this.route.path.limits[c.segment];
      let target=Math.max(this.minSpeed,Math.min(this.maxSpeed*c.preference,bendLimit));
      const leader=following.get(c.id);
      if(leader){
        const spare=leader.gap-this.minGap-c.headway*c.speed;
        target=Math.min(target,Math.max(0,leader.speed+spare*.55));
      }
      const change=Math.max(-c.braking*dt,Math.min(c.acceleration*dt,target-c.speed));
      c.speed+=change;
      let travel=dt*c.speed;
      if(leader && dt>0){
        travel=Math.min(travel,Math.max(0,leader.gap-this.minGap));
        c.speed=travel/dt;
      }
      c.offset+=travel;
      let next=(c.segment+1)%lane.length;
      let length=lengths[c.segment];
      while(c.offset>=length){
        c.offset-=length;c.segment=next;next=(next+1)%lane.length;
        length=lengths[c.segment];
      }
      const a=lane[c.segment],b=lane[next],t=c.offset/length;
      c.x=a[0]+(b[0]-a[0])*t;c.y=a[1]+(b[1]-a[1])*t;c.z=a[2]+(b[2]-a[2])*t;
      const prev=lane[(c.segment-1+lane.length)%lane.length],after=lane[(next+1)%lane.length];
      const tangent=k=>(b[k]-prev[k])*(1-t)+(after[k]-a[k])*t;
      const dx=tangent(0),dz=tangent(2);
      c.heading=Math.atan2(dx,dz);
      c.pitch=-Math.atan2(tangent(1),Math.hypot(dx,dz));
      if(players.some(p=>near(p,c,1400)))c.seen=now;
    }
    this.cars=this.cars.filter(c=>now-c.seen<15000);
    const localCount=p=>this.cars.filter(c=>near(p,c,1150)).length;
    for(const p of [...players].sort((a,b)=>localCount(a)-localCount(b))){
      if(this.cars.length>=this.limit||localCount(p)>=this.regionLimit)continue;
      const {cells,key,lane}=this.route;
      let best,score=Infinity;
      const preferred=710+((this.nextId*73)%210);
      for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
        for(const i of cells.get(key(p.x+400*dx,p.z+400*dz))??[]){
          const [x,y,z]=lane[i],candidate={x,y,z};
          const d=Math.hypot(x-p.x,z-p.z);
          if(d<670||d>990||Math.abs(d-preferred)>=score)continue;
          if(players.some(player=>near(player,candidate,670) || (near(player,candidate,1150) && localCount(player)>=this.regionLimit))||this.cars.some(car=>near(car,candidate,90)))continue;
          score=Math.abs(d-preferred);best={...candidate,segment:i};
        }
      }
      if(best){
        const next=lane[(best.segment+1)%lane.length];
        const id=this.nextId++;
        const preference=.83+.04*(id%5);
        const speed=Math.max(this.minSpeed,Math.min(this.maxSpeed*preference,this.route.path.limits[best.segment]));
        this.cars.push({...best,id,offset:0,speed,preference,acceleration:1.1+.12*(id%4),braking:2.3+.15*(id%3),headway:1.3+.1*(id%5),heading:Math.atan2(next[0]-best.x,next[2]-best.z),pitch:0,seen:now,type:id%3,state:'moving'});
      }
    }
  }
  packet(){
    const round=n=>Math.round(n*100)/100;
    return {type:'traffic',at:this.last,cars:this.cars.map(c=>[c.id,c.type,round(c.x),round(c.y),round(c.z),round(c.heading),round(c.pitch),round(c.speed)])};
  }
}
