import {campAction,chair,grillItems,grillLabel,type Camp,type CampOp} from './camp.mjs';
import {applyGrill,needs,supplies,supply} from './needs';
import {ground,nearestRoute,surface,waterSurfaceAt} from './terrain';
import type {RideNetwork} from './network';
import type {openCareer} from './career';
import type {OnFoot} from './on-foot';

export function campSite(x:number,z:number,hits:readonly {x:number;z:number;r:number}[]){
 const y=ground(x,z),road=nearestRoute(x,z,24);
 if(road.distance<road.track.width/2+3.5)throw Error('Afaste-se da pista para acampar.');
 if(hits.some(o=>Math.abs(o.x-x)<o.r+3.3&&Math.hypot(o.x-x,o.z-z)<o.r+3.3))
  throw Error('Procure um espaço livre à frente.');
 for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
  const a=x+dx,b=z+dz;
  if(surface(a,b)==='asfalto'||waterSurfaceAt(a,b)!==undefined||Math.abs(ground(a,b)-y)>.17)
   throw Error('Escolha terreno plano e seco fora da pista.');
 }
 return {x,y,z};
}
export function camping(store:ReturnType<typeof openCareer>,net:RideNetwork,foot:OnFoot,canWalk:()=>boolean,
 hits:()=>{x:number;z:number;r:number}[],notify:(s:string)=>void){
 let soloSeat:string|undefined;
 const me=()=>net.session?.id??'solo';
 const solo:Camp[]=[];
 function list(){
  if(net.active)return net.camps;
  const c=store.state.needs?.camp;
  solo.length=0;
  if(c)solo.push(c);
  return solo;
 }
 function seat(id=me()){
  if(!net.active&&(!soloSeat||!canWalk()))return;
  for(const c of list()){
   const i=net.active?c.seats.indexOf(id):soloSeat===c.id?0:-1;
   if(i!==-1)return chair(c,i);
  }
 }
 function near(){
  return list().find(c=>Math.hypot(foot.x-c.x,foot.z-c.z)<4.15&&Math.abs(foot.y-c.y)<.8);
 }
 const hasCamp=()=>list().some(c=>c.owner===me());
 function prompt(){
  if(!canWalk()||net.connecting||net.active&&!net.campEnabled)return;
  if(near())return 'Churrasco';
  if(store.state.needs?.bag.kit&&!hasCamp()){
   const road=nearestRoute(foot.x,foot.z,24);
   if(road.distance>road.track.width/2)return 'Montar acampamento';
  }
 }
 net.campResult=result=>{
  if(result.error)return notify(result.error);
  if(!result.spent&&!result.ate)return;
  try{store.changeNow(s=>applyGrill(needs(s),result))}
  catch(e){notify((e as Error).message)}
 };
 function act(op:CampOp){
  if(!canWalk())throw Error('Aproxime-se a pé.');
  const bag=needs(store.state).bag;
  if(op.action==='pitch'){
   if(!bag.kit)throw Error('Kit indisponível');
  }else{
   if(near()?.id!==op.id)throw Error('Acampamento indisponível');
   if(op.action==='put'&&(!op.item||!bag[op.item]))throw Error('Item indisponível');
  }
  if(net.active)return net.camp(op);
  if(op.action==='sit'||op.action==='stand'){soloSeat=op.action==='sit'?op.id:undefined;return}
  store.changeNow(s=>{
   const n=needs(s),result=campAction(n.camp,op,'solo',Date.now(),crypto.randomUUID());
   applyGrill(n,result);
   if(result.camp)n.camp=result.camp;else delete n.camp;
  });
  if(op.action==='pack')soloSeat=undefined;
 }
 function pitch(){
  try{
   const site=campSite(foot.x+3*Math.sin(foot.heading),foot.z+3*Math.cos(foot.heading),hits());
   act({action:'pitch',...site});
  }catch(e){notify((e as Error).message)}
 }
 function menu(dialog:HTMLDialogElement,line:(tag:string,text:string)=>void,button:(label:string,fn:()=>void)=>HTMLButtonElement,refresh:()=>void){
  const c=near();if(!c){line('p','Acampamento indisponível.');return}
  const run=(op:CampOp)=>{
   try{act(op);dialog.close()}catch(e){notify((e as Error).message);dialog.close()}
  };
  const id=c.id,bag=needs(store.state).bag,sitting=seat();
  line('h3','Ao redor do fogo');
  button(sitting?'Levantar':'Sentar na cadeira',()=>run({action:sitting?'stand':'sit',id})).disabled=!sitting&&!c.seats.includes(null);
  line('p','Sentado, você recupera energia aos poucos até 60%.');
  if(bag.soda)button('Beber refrigerante',()=>{
   try{store.changeNow(s=>supply(s,'soda','use'))}catch(e){notify((e as Error).message)}
   dialog.close();
  });
  line('h3','Churrasqueira · '+c.pieces.length+'/4');
  const updates:(()=>void)[]=[];
  for(const p of c.pieces){
   const piece=p.id;
   const label=document.createElement('p');dialog.append(label);
   const turn=button('Virar',()=>run({action:'turn',id,piece}));
   const serve=button('Tirar da grelha',()=>run({action:'serve',id,piece}));
   const eat=button('Comer',()=>run({action:'eat',id,piece}));
   updates.push(()=>{
    const current=near()?.pieces.find(v=>v.id===piece);
    const now=net.active?net.clock:Date.now();
    const status=current?grillLabel(current,now):'já servida';
    const title=supplies[p.item].name+' · '+status+(current?.served?' · na travessa':'');
    if(label.textContent!==title)label.textContent=title;
    turn.disabled=status!=='hora de virar';
    eat.disabled=status!=='no ponto'&&status!=='queimada';
    serve.disabled=eat.disabled||!!current?.served;
   });
  }
  // Only rebuild the controls on roster changes, keeping focus while a portion cooks.
  const tick=()=>{
   const latest=near();
   if(!latest||latest.id!==id){dialog.close();return}
   if(latest.pieces.length!==c.pieces.length||latest.pieces.some((p,i)=>p.id!==c.pieces[i].id)||
      latest.seats.some((who,i)=>who!==c.seats[i])){
    stop();refresh();return;
   }
   updates.forEach(update=>update());
  };
  const timer=setInterval(tick,300);
  function stop(){clearInterval(timer);dialog.removeEventListener('close',stop)}
  dialog.addEventListener('close',stop);tick();
  if(c.pieces.length<4){
   line('h3','Caixa térmica');
   if(!grillItems.some(k=>bag[k]))line('p','Compre alimentos em restaurantes e conveniências.');
   for(const item of grillItems)if(bag[item])button('Assar '+supplies[item].name+' · '+bag[item],()=>run({action:'put',id,item}));
  }
  if(c.owner===me()){
   line('h3','Acampamento');
   if(c.pieces.length)line('p','Ao desmontar, as porções servidas e na grelha ficam para trás.');
   button('Desmontar acampamento',()=>run({action:'pack',id}));
  }
 }
 function update(){
  if(soloSeat&&(net.active||!canWalk()||!near()))soloSeat=undefined;
  const at=(net.active||soloSeat)&&canWalk()&&near()&&seat();
  if(at){Object.assign(foot,at);foot.stride=0}
  return !!at;
 }
 return {list,near,seat,prompt,pitch,menu,update,hasCamp};
}
