import type {Exam} from './license';

export const school={name:'DETRAN · Autoescola de São Bento',x:-17660,z:-7985};
export const lane=(x:number,z:number)=>({x:school.x+x,z:school.z+z});
export const schoolBuilding=lane(-19,3);
export const schoolDoor={name:school.name,x:schoolBuilding.x,z:schoolBuilding.z-7};
export const atSchoolDoor=(p:{x:number;z:number})=>Math.hypot(p.x-schoolDoor.x,p.z-schoolDoor.z)<3;
export const inSchool=(x:number,z:number)=>Math.abs(x-school.x)<24&&z>=school.z-32&&z<=school.z+112;
export const start={...lane(-19,-18),heading:Math.PI/2};
export const straightX=20,boardStart=35,boardEnd=23,boardHalf=.88,finish=-18;
const halfWidth=2.25;
type Point=ReturnType<typeof lane>;
type Gate=Point&{label:string;radius:number;signal?:number};
export const cones:Point[]=[],edgeCones:Point[]=[];
export const gates:Gate[]=[];
export const path:(Point&{heading:number})[]=[start];

// Distances in metres, positive heading changes turn left in the riding model.
// Sample the same circular arcs for the markings, gate order and lane limits.
function section(length:number,turn:number,label:string,signal=false,spacing=3.6,radius=1.65){
 const a=path[path.length-1],angle=turn*Math.PI/180;
 const count=Math.max(1,Math.round(length/spacing)),steps=Math.ceil(length/count);
 for(let i=1;i<=count*steps;i++){
  const t=i/(count*steps),heading=a.heading+angle*t;
  const x=a.x+(angle?length/angle*(Math.cos(a.heading)-Math.cos(heading)):length*t*Math.sin(heading));
  const z=a.z+(angle?length/angle*(Math.sin(heading)-Math.sin(a.heading)):length*t*Math.cos(heading));
  path.push({x,z,heading});
  if(i%steps===0){
   const prev=gates[gates.length-1];
   if(prev&&Math.hypot(prev.x-x,prev.z-z)<2)continue;
   gates.push({x,z,label,radius,signal:signal&&i===steps?Math.sign(turn):undefined});
  }
 }
}
const line=(length:number,label:string,spacing?:number,radius?:number)=>section(length,0,label,false,spacing,radius);
const bend=(r:number,degrees:number,label:string,signal=false)=>section(r*Math.abs(degrees)*Math.PI/180,degrees,label,signal);
const curves='Curvas em S · mantenha baixa velocidade';
line(10.5,'Largada');
bend(4.5,-90,curves);
line(5.5,curves);
bend(4.5,180,curves);
line(5.5,curves);
bend(4.5,-180,curves);
line(9,curves);
bend(4.5,-90,curves);
line(3,curves);
bend(4.5,90,curves);

// Join the two tangent circles on their outside arcs and exit towards the hairpin.
line(14-7*Math.sqrt(3),'Entre no oito');
bend(7,-60,'Entre no oito');
bend(7,150,'Entre no oito');
bend(7,-360,'Oito · direita',true);
bend(7,360,'Oito · esquerda',true);
bend(7,-150,'Saída do oito');
bend(7,60,'Saída do oito');
line(17-7*Math.sqrt(3),'Siga para o retorno');
bend(10,-30,'Diagonal');
line(32,'Diagonal');
bend(7,180,'Retorno · esquerda',true);
const slalom=gates.length;
line(32+2*(straightX-2-7*Math.sqrt(3)),'Slalom · alterne os lados',7.3,1.15);
for(const [i,g] of gates.slice(slalom,-1).entries()){
 cones.push({x:g.x,z:g.z});
 const offset=i%2?-1.14:1.14;
 g.x+=Math.cos(5*Math.PI/6)*offset;g.z-=Math.sin(5*Math.PI/6)*offset;
}
bend(10,30,'Alinhe para a reta');
line(path[path.length-1].z-school.z-boardStart,'Alinhe para a prancha');
line(boardStart-boardEnd,'Prancha · siga reto sem parar',3,boardHalf);
line(boardEnd-finish,'Reta final',5);
gates[gates.length-1].label='PARE · segure o freio por 2 s';

export const boundaries:{a:Point;b:Point}[]=[];
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function edge(p:typeof path[number],side:number){
 return {x:p.x+side*halfWidth*Math.cos(p.heading),z:p.z-side*halfWidth*Math.sin(p.heading)};
}
for(const side of [-1,1]){
 let previous:Point|undefined;
 for(const [i,p] of path.entries()){
  const q=edge(p,side);
  // Leave the shared entry and exit of the figure eight open.
  if(path.some(other=>distance(q,other)<halfWidth-.08)){previous=undefined;continue}
  if(previous)boundaries.push({a:previous,b:q});
  if(i%6===0&&!edgeCones.some(c=>distance(c,q)<3))edgeCones.push(q);
  previous=q;
 }
}
const allCones=[...cones,...edgeCones];
export class DrivingTest {
 index=0;signal=0;stop=0;
 constructor(readonly exam:Exam){}
 get gate(){return gates[this.index]}
 get instruction(){
  const g=this.gate;
  if(g.signal&&g.signal!==this.signal)return g.signal===1?'Seta esquerda (Z) antes da curva':'Seta direita (Y) antes da curva';
  return g.label;
 }
 step(p:{x:number;z:number;speed:number},dt:number,brake:boolean){
  const g=this.gate,d=Math.hypot(g.x-p.x,g.z-p.z);
  if(!inSchool(p.x,p.z))return 'Você saiu da pista.';
  if(Math.abs(p.speed)*3.6>25)return 'Limite de 25 km/h excedido.';
  if(allCones.some(c=>Math.hypot(c.x-p.x,c.z-p.z)<.62))return 'Você atingiu um cone.';
  const x=Math.abs(p.x-school.x-straightX),z=p.z-school.z;
  if(z<=boardStart&&z>=boardEnd&&x<5&&(x>boardHalf||p.speed<.15))return 'Você saiu da prancha ou parou.';
  if(!path.some(q=>distance(p,q)<=halfWidth+.05))return 'Você cruzou a linha da pista.';
  {
   const a=gates[this.index-1]??start,dx=g.x-a.x,dz=g.z-a.z;
   const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
   const margin=halfWidth;
   if(Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)>margin)return 'Você saiu do percurso.';
  }
  if(this.index===gates.length-1){
   this.stop=d<=g.radius&&Math.abs(p.speed)<.2&&brake?this.stop+dt:0;
   if(this.stop>=2)return 'ok';
   return;
  }
  if(d>g.radius)return;
  if(g.signal&&g.signal!==this.signal)return 'Faltou sinalizar a curva.';
  if(g.signal)this.signal=0;
  this.index++;
 }
}
