import { readFileSync } from 'node:fs';

let route;
function loadRoute() {
  if (route) return route;
  const lanes = JSON.parse(readFileSync(new URL('./traffic-lanes.json', import.meta.url)));
  const cells = new Map();
  const key = (x,z) => Math.floor(x/400)+','+Math.floor(z/400);
  const lengths = lanes.map(lane => lane.map(([x,y,z],i) => {
    const next = lane[(i+1)%lane.length];
    return Math.hypot(next[0]-x,next[1]-y,next[2]-z);
  }));
  lanes[0].forEach(([x,,z],i) => {
    if (i%8) return;
    const k=key(x,z);
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(i);
  });
  return route={lanes,lengths,cells,key};
}
const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<r;
export class RoomTraffic {
  cars=[];
  nextId=1;
  last=0;
  constructor(limit=10){this.limit=limit;this.route=loadRoute()}
  step(players,now){
    const dt=this.last?Math.min(.5,Math.max(0,(now-this.last)/1000)):0;
    this.last=now;
    for(const c of this.cars){
      const lane=this.route.lanes[c.lane], lengths=this.route.lengths[c.lane];
      const dir=c.lane?-1:1;
      c.offset+=dt*c.speed;
      let next=(c.segment+dir+lane.length)%lane.length;
      let length=lengths[dir===1?c.segment:next];
      while(c.offset>=length){
        c.offset-=length;c.segment=next;next=(next+dir+lane.length)%lane.length;
        length=lengths[dir===1?c.segment:next];
      }
      const a=lane[c.segment],b=lane[next],t=c.offset/length;
      c.x=a[0]+(b[0]-a[0])*t;c.y=a[1]+(b[1]-a[1])*t;c.z=a[2]+(b[2]-a[2])*t;
      c.heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
      c.pitch=-Math.asin((b[1]-a[1])/length);
      if(players.some(p=>near(p,c,850)))c.seen=now;
    }
    this.cars=this.cars.filter(c=>now-c.seen<15000);
    for(const p of players){
      if(this.cars.length>=this.limit||this.cars.filter(c=>near(p,c,650)).length>=3)continue;
      const {cells,key,lanes}=this.route;
      let best,score=Infinity;
      const lane=this.nextId%2;
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        for(const i of cells.get(key(p.x+400*dx,p.z+400*dz))??[]){
          const [x,y,z]=lanes[lane][i],candidate={x,y,z};
          const d=Math.hypot(x-p.x,z-p.z);
          if(d<240||d>550||Math.abs(d-380)>=score)continue;
          if(players.some(player=>near(player,candidate,240))||this.cars.some(car=>near(car,candidate,90)))continue;
          score=Math.abs(d-380);best={...candidate,segment:i};
        }
      }
      if(best){
        const next=lanes[lane][(best.segment+(lane?-1:1)+lanes[lane].length)%lanes[lane].length];
        const id=this.nextId++;
        this.cars.push({...best,id,lane,offset:0,speed:11+id%5,heading:Math.atan2(next[0]-best.x,next[2]-best.z),pitch:0,seen:now,type:id%3,state:'moving'});
      }
    }
  }
  packet(){
    const round=n=>Math.round(n*100)/100;
    return {type:'traffic',at:this.last,cars:this.cars.map(c=>[c.id,c.type,round(c.x),round(c.y),round(c.z),round(c.heading),round(c.pitch),c.speed])};
  }
}
