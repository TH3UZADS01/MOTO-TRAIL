import * as T from 'three';
import {DrivingTest,gates,school} from './driving-school';
import {height} from './terrain';
import {passExam,type Exam} from './license';
import type {openCareer} from './career';

export function schoolView(scene:T.Scene,store:ReturnType<typeof openCareer>,notify:(s:string)=>void){
 const marker=new T.Mesh(new T.RingGeometry(.82,1,44),new T.MeshBasicMaterial({color:0x64ffbb,side:T.DoubleSide}));
 marker.rotation.x=-Math.PI/2;marker.visible=false;scene.add(marker);
 const panel=document.createElement('div');panel.className='school-hud';panel.hidden=true;
 document.getElementById('hud')!.append(panel);
 const label=document.createElement('div');panel.append(label);
 let test:DrivingTest|undefined;
 function action(text:string,click:()=>void){
  const b=document.createElement('button');b.textContent=text;b.onclick=click;panel.append(b);return b;
 }
 function signal(side:number){if(test){test.signal=side;show()}}
 const left=action('◀ Z',()=>signal(1)),right=action('Y ▶',()=>signal(-1));
 function end(message:string){
  test=undefined;marker.visible=false;panel.hidden=true;notify(message);
 }
 action('Sair',()=>end('Prova encerrada. Nenhuma cobrança.'));
 function show(){
  if(!test)return;
  const g=test.gate;
  marker.position.set(g.x,height(g.x,g.z)+.18,g.z);
  marker.scale.setScalar(g.radius);
  label.textContent=test.exam+' · '+(test.index+1)+'/'+gates.length+' · '+test.instruction;
  left.classList.toggle('lit',test.signal===1);
  right.classList.toggle('lit',test.signal===-1);
 }
 return {
  get active(){return !!test},
  signal,
  cancel(){if(test)end('Prova encerrada. Nenhuma cobrança.')},
  start(exam:Exam){
   test=new DrivingTest(exam);panel.hidden=false;marker.visible=true;show();
  },
  step(ride:{x:number;z:number;speed:number},eligible:boolean,brake:boolean){
   if(!test)return;
   if(!eligible)return end('Prova interrompida. Volte à autoescola com a moto e sem garupa.');
   const before=test.index,result=test.step(ride,1/60,brake);
   if(result==='ok'){
    const exam=test.exam;
    if(exam==='Treino')return end('Treino concluído!');
    try{
     store.changeNow(s=>passExam(s,exam));
     end(exam==='Reciclagem'?'Reciclagem concluída · CNH liberada':'Aprovado! CNH A emitida · −R$ 800');
    }catch(e){end((e as Error).message)}
   }else if(result)end(result+' Tente novamente na autoescola.');
   else if(before!==test.index)show();
  },
  nearby(p:{x:number;z:number}){return !test&&Math.hypot(p.x-school.x,p.z-school.z)<7}
 };
}
