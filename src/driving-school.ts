import type {Exam} from './license';

export const school={name:'DETRAN · Autoescola de São Bento',x:-17660,z:-7985};
export const lane=(x:number,z:number)=>({x:school.x+x,z:school.z+z});
export const schoolBuilding=lane(-19,3);
export const schoolDoor={name:school.name,x:schoolBuilding.x,z:schoolBuilding.z-7};
export const atSchoolDoor=(p:{x:number;z:number})=>Math.hypot(p.x-schoolDoor.x,p.z-schoolDoor.z)<3;
export const inSchool=(x:number,z:number)=>Math.abs(x-school.x)<24&&z>=school.z-32&&z<=school.z+112;
export const cones=[15,23,31,39,47].map(z=>lane(0,z));
export const boardStart=82,boardEnd=94,boardHalf=.88,finish=104;
const center=65,radius=8.5;
export const boundaries:{a:ReturnType<typeof lane>;b:ReturnType<typeof lane>}[]=[];
export const edgeCones:ReturnType<typeof lane>[]=[];
for(const side of [-1,1]){
 for(const [start,end,width] of [[6,52,4],[78,98,2.1],[98,108,2.1]]){
  boundaries.push({a:lane(width*side,start),b:lane(width*side,end)});
  for(let z=start;z<end;z+=5)edgeCones.push(lane(width*side,z));
 }
 for(const r of [radius-2,radius+2]){
  const at=(i:number)=>lane(side*(radius-r*Math.cos(i*Math.PI/24)),center+r*Math.sin(i*Math.PI/24));
  for(let i=0;i<48;i++){
   const a=at(i),b=at(i+1);
   if(r>radius&&Math.min(Math.abs(a.x-school.x),Math.abs(b.x-school.x))<2.4)continue;
   boundaries.push({a,b});
   if(i%4===0)edgeCones.push(a);
  }
 }
}
const allCones=[...cones,...edgeCones];
type Gate={x:number;z:number;label:string;radius:number;signal?:number};
function course(){
 const gates:Gate[]=[{...lane(0,8),label:'Largada',radius:2.5}];
 for(const [i,p] of cones.entries())gates.push({...p,x:p.x+(i%2?-2:2),radius:1.35,label:'Slalom · alterne os lados'});
 gates.push({...lane(0,center),radius:1.9,label:'Entre no oito'});
 for(const side of [1,-1]){
  for(let n=1;n<=12;n++){
   const a=n*Math.PI/6;
   gates.push({...lane(side*radius*(1-Math.cos(a)),center+radius*Math.sin(a)),radius:2,
    signal:n===1?side:undefined,label:side===1?'Oito · esquerda':'Oito · direita'});
  }
 }
 for(let z=boardStart;z<=boardEnd;z+=3)gates.push({...lane(0,z),radius:boardHalf,label:'Prancha · siga reto sem parar'});
 gates.push({...lane(0,finish),radius:1.6,label:'PARE · segure o freio por 2 s'});
 return gates;
}
export const gates=course();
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
  const x=Math.abs(p.x-school.x),z=p.z-school.z;
  if(z>=boardStart&&z<=boardEnd&&(x>boardHalf||p.speed<.15))return 'Você saiu da prancha ou parou.';
  if(z>finish+1.6||z>=6&&z<=52&&x>4||z>=78&&x>2.1)return 'Você cruzou a linha da pista.';
  if(this.index>0){
   const a=gates[this.index-1],dx=g.x-a.x,dz=g.z-a.z;
   const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
   const margin=g.label.startsWith('Oito')?2:3.5;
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
