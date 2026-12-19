import type {Exam} from './license';

export const school={name:'DETRAN · Autoescola de São Bento',x:-17660,z:-7985};
export const lane=(x:number,z:number)=>({x:school.x+x,z:school.z+z});
export const inSchool=(x:number,z:number)=>Math.abs(x-school.x)<36&&z>=school.z-32&&z<=school.z+164;
export const cones=[20,32,44,56,68].map(z=>lane(0,z));
type Gate={x:number;z:number;label:string;radius:number;signal?:number};
function course(){
 const gates:Gate[]=[{...lane(0,9),label:'Largada',radius:4}];
 for(const [i,p] of cones.entries())gates.push({...p,x:p.x+(i%2?-3:3),radius:2.3,label:'Slalom · alterne os lados'});
 gates.push({...lane(0,94),radius:4,label:'Entre no oito'});
 for(const side of [1,-1]){
  for(let n=1;n<=12;n++){
   const a=n*Math.PI/6;
   gates.push({...lane(side*13*(1-Math.cos(a)),94+13*Math.sin(a)),radius:3.8,
    signal:n===1?side:undefined,label:side===1?'Oito · esquerda':'Oito · direita'});
  }
 }
 for(const z of [121,125,129,133,137,141])gates.push({...lane(0,z),radius:1.4,label:'Prancha · siga reto sem parar'});
 gates.push({...lane(0,155),radius:3,label:'PARE · segure o freio por 2 s'});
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
  if(Math.abs(p.speed)*3.6>35)return 'Limite de 35 km/h excedido.';
  if(cones.some(c=>Math.hypot(c.x-p.x,c.z-p.z)<.65))return 'Você atingiu um cone.';
  if(this.index===gates.length-1){
   this.stop=d<=g.radius&&Math.abs(p.speed)<.2&&brake?this.stop+dt:0;
   if(this.stop>=2)return 'ok';
   return;
  }
  if(g.z>=school.z+121&&p.z>=school.z+121&&p.z<=school.z+141&&
     (Math.abs(p.x-school.x)>1.4||Math.abs(p.speed)<.15))return 'Você saiu da prancha ou parou.';
  if(d>g.radius)return;
  if(g.signal&&g.signal!==this.signal)return 'Faltou sinalizar a curva.';
  if(g.signal)this.signal=0;
  this.index++;
 }
}
