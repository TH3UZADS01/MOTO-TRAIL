import {impounded} from './finance';
import {fee,inBay,lots,nearGarage,occupants,type Park,type Fleet,type Request} from './parking.mjs';
import {lent} from './carrier';
import {cash,type Career} from './career';
import {getVehicle} from './vehicles';

export interface Garage {
 players:()=>Fleet[];
 owner:()=>string;
 run:(request:Request)=>Promise<void>;
}
export function garageMenu(garage:Garage,home:number,name:(i:number)=>string,state:Career,
 line:(tag:string,text:string)=>void,button:(text:string,action:()=>void)=>HTMLButtonElement,refresh:()=>void){
 const players=garage.players(),mine=players.find(p=>p.owner===garage.owner());
 if(!mine){line('p','Sincronizando vagas…');return}
 if(mine.bed){
  line('p',mine.bed.map(b=>getVehicle(b.id).name).join(' e ')+' na caçamba. Descarregue com J junto à Saveiro antes de trocar de veículo.');
  return;
 }
 const occupied=occupants(home,players),slot=occupied.findIndex(o=>!o);
 const count=occupied.filter(Boolean).length;
 line('h3',count+'/'+occupied.length+' vagas ocupadas · '+(occupied.length-count)+' livres');
 const execute=async(r:Request)=>{
  try{await garage.run(r);refresh()}
  catch(error){refresh();line('p',(error as Error).message)}
 };
 const outside=[...mine.list,...(mine.active?[mine.active]:[])];
 const stored=state.owned.filter(id=>!impounded(state,id)&&!lent(state,id)&&id!==state.job?.vehicle&&!outside.some(v=>v.id===id));
 function controls(v:Park,inSlot:boolean){
  if(state.job?.vehicle===v.id){line('small','Em serviço');return}
  button('Guardar moto',()=>void execute({action:'store',id:v.id,home}));
  if(!inSlot&&slot<0)return;
  if(!stored.length){line('small','Guarde outra moto para poder trocar.');return}
  const swap=button('Trocar moto',()=>{
   swap.disabled=true;
   let previous=swap;
   for(const id of stored){
    const choice=button('Trocar por '+getVehicle(id).name,()=>void execute({action:'swap',id,replace:v.id,home}));
    previous.after(choice);
    previous=choice;
   }
   previous.after(button('Cancelar',refresh));
  });
 }
 occupied.forEach((p,i)=>{
  const v=p&&[...p.list,p.active].find(v=>v&&inBay(v,lots[home][i]));
  line('p','Vaga '+(i+1)+' · '+(v?getVehicle(v.id).name+' · '+p!.name:'Livre'));
  if(v&&p===mine)controls(v,true);
 });
 for(const v of outside){
  if(nearGarage(v,home)&&!lots[home].some(b=>inBay(v,b))){
   line('p','Perto da garagem · '+getVehicle(v.id).name);
   controls(v,false);
  }
 }
 if(slot<0)line('small','Garagem cheia. Guarde ou troque uma moto na vaga.');
 line('h3','Minha coleção');
 for(const id of state.owned){
  if(impounded(state,id)){line('p',getVehicle(id).name+' · Apreendida · Pague as parcelas vencidas no Monetra');continue}
  if(lent(state,id)){line('p',getVehicle(id).name+' · Emprestada à transportadora');continue}
  const current=mine.active?.id===id;
  const v=mine.list.find(p=>p.id===id)??(current?mine.active:null);
  const location=v?lots.findIndex(row=>row.some(b=>inBay(v,b))):-1;
  if(v&&nearGarage(v,home))continue;
  const label=!v?'Guardada':location>=0?name(location)+' · vaga '+(1+lots[location].findIndex(b=>inBay(v,b))):
   'No mapa · '+(Math.hypot(v.x-lots[home][0].x,v.z-lots[home][0].z)/1000).toFixed(2)+' km daqui';
  line('p',getVehicle(id).name+' · '+label);
  if(state.job?.vehicle===id){line('small','Em serviço');continue}
  if(!v){
   if(slot>=0)button('Puxar moto',()=>void execute({action:'draw',id,home}));
  }else{
   const price=fee(v,lots[home][Math.max(slot,0)]);
   const transfer=button('Transportar para esta garagem · '+cash(price),()=>{
    transfer.disabled=true;
    const confirm=button('Confirmar transporte · '+cash(price),()=>void execute({action:'transport',home,id,fee:price}));
    transfer.after(confirm);
    const cancel=button('Cancelar',refresh);confirm.after(cancel);
   });
   transfer.disabled=slot<0||price>state.money;
   if(price>state.money)line('small','Saldo insuficiente na carteira.');
  }
 }
 line('small','Aproxime-se da moto e use V para montar ou P para empurrar.');
}
