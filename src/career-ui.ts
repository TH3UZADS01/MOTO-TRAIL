import {batteryQuote} from './battery-services';
import {maintenanceFor} from './maintenance';
import {oilMenu} from './oil-menu';

import {changeBox} from './career';
import {schoolDoor} from './driving-school';
import {license,tuition} from './license';
import {bindNeedsPanel} from './needs-hud';
import {foodTime,instruction,professionOffers,repairs,jobLocations,type Workplace} from './professions';
import {backpackCapacity,backpacks,type Backpack} from './outfits';
import {countItems,discardItems,items,kitHome,needs,shelfLimit,status,supplies,supply,transferItems,type Item,type Needs} from './needs';
import {ownsHome} from './home-catalog';
import {garageMenu,type Garage} from './garage-menu';
import {bankPanel,plans} from './finance-ui';
import {insured,repairCost,nextDue,today} from './finance';
import {buyHome,homePrices,restBlock,restOnSofa,sleepSixHours} from './real-estate';
import type {Home} from './homes';
type HomeAction={home:Home;mode:'Garagem'|'Casa à venda'|'Descansar'|'Casa'};
import {adventure} from './adventure-tuning';
import {freightEconomy} from './economy-tuning';
import {destination,renewMarket,tripById,visitStop,type Market} from './adventures';
import {canBuyExpeditionBike,harleyUnlockHint} from './expedition-rewards';
import {usedMarketMenu} from './used-market-menu';
import {adventureMenu} from './adventure-menu';
import {delegate,lent} from './carrier';
import {jobs,canLoad,depotJob,eligibleFreight,acceptJob,weightLimit,jobKg,carriedKg,buyVehicle,bikePrices,arrive,cash,DELIVERY_RADIUS,distance,equipment,factory,offer,prices,repairPrice,repairComponent,purchase,resaleAssessment,sellVehicle,target,type Job,type Site,type Condition,type Career,type ResaleAssessment,type openCareer} from './career';
import {workshop,bikePreview} from './workshop';
import {installVisual} from './workshop-pricing';
import {DEFAULT_COLORS} from './paint';
import {freightDistance,villages,specials,stations} from './terrain';
import {getVehicle,type VehicleId} from './vehicles';
import type {Roadside} from './roadside';

export function careerUI(store:ReturnType<typeof openCareer>,npc:Roadside,shops:Site[],depots:Site[],convenienceStores:Site[],dealers:Site[],id:()=>VehicleId,parked:()=>boolean,position:()=>Site,pause:()=>void,resume:()=>void,notify:(s:string)=>void,refresh:()=>void,renderer:import("three").WebGLRenderer,currentColor:()=>string,parking:Garage,deliveryCondition:(id:VehicleId)=>Partial<Record<Condition,number>>|undefined,freightAvailable:()=>boolean,cloudMarket?:()=>Promise<Market|undefined>,housing:()=>HomeAction|undefined=()=>undefined,solo:()=>boolean=()=>false,fatiguePaused:()=>boolean=()=>false,player={backpack:():Backpack=>'none',walking:()=>false,seatFree:()=>true,shower:()=>{}},workplaces:Workplace[]=[],homeName=(i:number)=>'Casa '+i,oilTarget:(place:string)=>VehicleId|undefined=()=>undefined,plugHot:(id:VehicleId)=>boolean=()=>false){
 function bank(parent:HTMLElement,tab:number,select:(tab:number)=>void){
  bankPanel(parent,store.state,homeName,async(edit,msg)=>{
   if(busy)return;
   parent.inert=true;
   const error=await transaction(edit,msg,false);
   parent.inert=false;
   if(!parent.isConnected)return;
   if(error)feedback.textContent=error;
   else select(tab);
  },tab,select);
  const feedback=document.createElement('output');parent.append(feedback);
 }
 const dialog=document.createElement('dialog');dialog.className='career-dialog';document.body.append(dialog);
 const prompt=document.createElement('button');prompt.className='career-action';prompt.hidden=true;document.querySelector('#hud')!.append(prompt);
 const updateNeeds=bindNeedsPanel(document.getElementById('needs-status')!);
 const wallet=document.getElementById('wallet')!,mission=document.getElementById('job-target')!;
 const guidance=document.createElement('div');guidance.className='delivery-guide';guidance.hidden=true;document.querySelector('#hud')!.append(guidance);
 let busy=false,resting=false,mode='',site:Site|null=null,pendingSale:ResaleAssessment|null=null,pendingPreview:VehicleId|null=null,pendingColor='',sofaHours=2;
 let releasePreview:(()=>void)|undefined;
 const gear=()=>equipment(store.state,id());
 let training:ReturnType<typeof import('./school-view').schoolView>|undefined;
 function close(){dialog.close()}
 let marketTimer:ReturnType<typeof setTimeout>|undefined;
 dialog.onclose=()=>{releasePreview?.();releasePreview=undefined;clearTimeout(marketTimer);refresh();resume()};
 function button(text:string,fn:()=>void,parent:HTMLElement=dialog){
  const b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b;
 }
 function line(tag:string,text:string){const e=document.createElement(tag);e.textContent=text;dialog.append(e)}
 function tabs(items:[string,()=>void,boolean][]){const nav=document.createElement('nav');nav.className='menu-tabs';dialog.append(nav);for(const [text,fn,active] of items){const b=button(text,fn,nav);if(active)b.classList.add('active')}}
 // Group each heading and what follows it into a card, so long menus scan
 // as sections instead of one wall of text. Nothing is removed.
 function organize(){
  let card:HTMLElement|undefined;
  for(const el of Array.from(dialog.children)){
   if(el.tagName==='H3'){card=document.createElement('section');card.className='menu-card';el.before(card);card.append(el)}
   else if(card&&el.tagName!=='OUTPUT'&&!(el.tagName==='BUTTON'&&/^(Fechar|Voltar|Recusar)$/.test(el.textContent??'')))card.append(el);
   else if(el.tagName==='OUTPUT')card=undefined;
  }
 }
 async function transaction(fn:(s:Career)=>void,msg:string,finish=true,session?:string){
  if(busy)return;busy=true;
  try{
   if(session!==undefined){
    if(!await store.changeFreight(session,fn,freightAvailable))return;
   }else await store.change(fn);
   refresh();wallet.textContent='👛 '+cash(store.state.money);notify(msg);if(finish)close();else if(dialog.open)render(mode==='Restaurante'?'restaurant':'');
  }
  catch(e){notify((e as Error).message);const feedback=dialog.querySelector('output');if(feedback)feedback.textContent=(e as Error).message;return (e as Error).message}
  finally{busy=false}
 }
 async function restTransaction(fn:(s:Career)=>void,msg:string){
  if(busy)return;
  resting=true;
  try{await transaction(fn,msg)}
  finally{resting=false}
 }
 function showJob(j:Job){
  const session=store.freightSession;
  if(j.profession){
   line('h3',j.name);
   line('p',instruction(j)+(j.profession==='food'?' · '+foodTime(j)+' min':''));
  }
  if(j.stops)line('p',j.stops.map(p=>p.name).join(' → ')+' · '+j.referenceKm!.toFixed(1)+' km');
  else {line('h3',j.name);line('p',j.from.name+' → '+j.to.name+(j.returning?' → retorno':'')+' · '+(j.referenceKm??freightDistance(j.from,j.to)*(j.returning?2:1)/1000).toFixed(1)+' km aprox.');}
  const bonuses=freightEconomy.qualityBonuses;
  const maxBonus=Math.min(freightEconomy.maxQualityBonus,(j.difficultyBonus??0)+bonuses.noFalls+bonuses.noSignificantDamage+(j.profession==='food'?bonuses.onTime:0));
  const depot=mode==='Fretes'&&!!store.state.carrier;
  const b=button((depot?'Eu faço · ':'Aceitar · ')+(j.profession?'':jobKg(j)+' kg · ')+cash(j.pay)+' base + até '+Math.round(maxBonus*100)+'%',()=>{
   void transaction(s=>{
    if(j.profession==='taxi'&&!player.seatFree())throw Error('Libere a garupa primeiro');
    if(j.profession==='food')j.deadline=Date.now()+foodTime(j)*60000;
    acceptJob(s,j,session);
   },'Trabalho aceito · consulte a rota no mapa (M) e pare no marcador dourado',mode!=='Fretes'||carriedKg(store.state.job,id())+jobKg(j)>=weightLimit(gear(),id()),session);
  });
  if(j.profession==='taxi'&&!player.seatFree()){line('p','A garupa precisa estar livre.');b.disabled=true;return}
  if(depot)button('Delegar',()=>dispatch?.({job:j,send:async (who,timing)=>{
   if(!dialog.open||!depotOffers.includes(j)||!await store.changeFreight(session,s=>delegate(s,who,j,Math.random(),timing),freightAvailable))
    throw Error('Oferta expirada.');
   delete depotOffers[depotOffers.indexOf(j)];render();notify('Frete delegado');
  }}));
  b.disabled=!canLoad(store.state.job,j,gear())||!!store.state.expedition&&!store.state.expedition.paused;
 }
 let dispatch:((offer:import('./carrier-ui').Dispatch)=>void)|undefined;
 const depotOffers:Job[]=[];
 type DepotTarget=(typeof villages)[number]|(typeof specials)[number]|(typeof depots)[number];
 let spares:DepotTarget[]=[];
 let camp:ReturnType<typeof import('./camping').camping>|undefined;
 let campReady:()=>Promise<boolean>=async()=>false;
 async function buyCamp(k:import('./needs').Item){
  const purchaseSite=site;
  try{
   if(!await campReady())throw Error('A nuvem ainda não aceita compras de acampamento.');
   if(dialog.open&&site===purchaseSite)await transaction(s=>supply(s,k,'buy',player.backpack()),supplies[k].name+' na mochila',false);
  }catch(e){const out=dialog.querySelector('output');if(out)out.textContent=(e as Error).message}
 }
 function canOpen(){
  if(mode==='Montar acampamento'||mode==='Churrasco')return mode===camp?.prompt();
  if(mode==='Autoescola')return !!training?.nearby(position())&&(player.walking()||parked());
  if(mode==='Conveniência')return !!site&&distance(site,position())<2.5&&(player.walking()||parked());
  return parked();
 }
 function open(){
  if(!site||!mode||!canOpen()||dialog.open)return;
  if(mode==='Montar acampamento')return camp?.pitch();
  depotOffers.length=0;
  spares=[];
  pause();dialog.showModal();render();
 }
 function backpack(){
  mode='Mochila';site=position();dialog.showModal();render();
 }
 function discardMenu(n:Needs){
  const panel=document.createElement('details'),summary=document.createElement('summary');
  panel.className='menu-rules';summary.textContent='Descartar itens';
  const item=document.createElement('select'),amount=document.createElement('select');
  item.setAttribute('aria-label','Item para descartar');
  amount.setAttribute('aria-label','Quantidade para descartar');
  for(const k of items)if(n.bag[k])item.add(new Option(supplies[k].name+' × '+n.bag[k],k));
  const warning=document.createElement('p');
  panel.append(summary,item,' × ',amount,warning);dialog.append(panel);
  const discard=button('',()=>{
   const k=item.value as Item,qty=Number(amount.value);
   void transaction(s=>discardItems(needs(s),k,qty,camp?.hasCamp()),'Descarte concluído',false);
  },panel);
  function updateAmount(){
   const k=item.value as Item,blocked=k==='kit'&&(!!n.camp||camp?.hasCamp());
   amount.replaceChildren();
   for(let i=1;i<=(n.bag[k]??0);i++)amount.add(new Option(String(i),String(i)));
   discard.disabled=amount.disabled=!!blocked;
   warning.textContent=blocked?'Desmonte o acampamento antes de descartar o kit.':'O descarte é permanente e não dá reembolso.';
   updateButton();
  }
  function updateButton(){
   discard.textContent='Confirmar descarte · '+amount.value+' × '+supplies[item.value as Item].name;
  }
  item.onchange=updateAmount;amount.onchange=updateButton;updateAmount();
 }
 function lockerMenu(n:Needs,index:number,inRoom:()=>boolean){
  const stock=n.lockers?.[index],used=countItems(n),limit=backpackCapacity[player.backpack()];
  line('h3','Armário · '+homeName(index));
  line('p','Mochila · '+used+'/'+limit+' itens. O armário guarda até '+shelfLimit+' de cada item nesta casa.');
  for(const direction of ['store','take'] as const){
   const saving=direction==='store',source=saving?n.bag:stock;
   const available=items.filter(k=>source?.[k]);
   if(!available.length){line('p',saving?'Mochila vazia.':'Armário vazio.');continue}
   const row=document.createElement('div'),item=document.createElement('select'),amount=document.createElement('select');
   const verb=saving?'Guardar':'Retirar';
   row.className='locker-row';dialog.append(row);
   item.setAttribute('aria-label',verb+' item');
   amount.setAttribute('aria-label','Quantidade para '+verb.toLowerCase());
   for(const k of available)item.add(new Option(supplies[k].name+' × '+source![k],k));
   row.append(item,amount);
   const move=button(verb,()=>{
    const k=item.value as Item,qty=Number(amount.value);
    void transaction(s=>{
     if(!inRoom()||housing()?.home.visiting)throw Error('Volte à sua casa.');
     transferItems(s,index,direction,k,qty,player.backpack(),camp?.hasCamp());
    },saving?'Item guardado':'Item retirado',false);
   },row);
   function update(){
    const k=item.value as Item,blocked=saving&&k==='kit'&&(n.camp||camp?.hasCamp());
    const max=blocked?0:Math.min(source![k]!,saving?shelfLimit-(stock?.[k]??0):limit-used);
    amount.replaceChildren();
    for(let i=1;i<=max;i++)amount.add(new Option(String(i),String(i)));
    amount.disabled=move.disabled=max<=0;
    move.textContent=blocked?'Desmonte o acampamento':max>0?verb:saving?'Limite atingido':'Mochila cheia';
   }
   item.onchange=update;update();
  }
 }
 function suppliesMenu(shop:boolean){
  const n=needs(store.state);
  if(!shop)button(n.enabled?'Desativar necessidades':'Ativar necessidades',()=>void transaction(s=>{
   needs(s).enabled=!needs(s).enabled;
  },'Preferência salva',false));
  const pack=player.backpack(),used=countItems(n),limit=backpackCapacity[pack];
  if(!shop){
   line('h3',backpacks[pack]+' · '+used+'/'+limit+' itens');
   if(used>limit)line('p','Use ou descarte itens ou equipe uma mochila maior para guardar mais.');
   if(used)discardMenu(n);
  }
  if(!n.enabled){line('p','Necessidades desativadas. Você pode ativá-las pela mochila no menu de pausa.');return}
  const bars=document.createElement('div');bars.className='needs-bars';dialog.append(bars);
  for(const [label,value] of [['Saciedade',n.food],['Hidratação',n.water],['Energia',n.energy]] as const){
   const row=document.createElement('label'),meter=document.createElement('meter');
   meter.max=100;meter.low=15;meter.high=35;meter.optimum=100;meter.value=value;
   row.append(label,meter,Math.round(value)+'%');bars.append(row);
  }
  if(n.coffee)line('p','Café ativo por mais '+Math.ceil(n.coffee/60)+' min');

  const rules=document.createElement('details');rules.className='menu-rules';rules.innerHTML='<summary>Como funcionam as necessidades</summary><p>Fome ou sede acima de 85% ou energia abaixo de 15%: você anda mais devagar. Café afasta o sono por 5 minutos. Abaixo de 25% de energia, os olhos começam a fechar. Acima de 80% de fome ou sede, a visão escurece pelas bordas. Ao chegar a 100% de fome ou sede ou a 0% de energia, você desmaia, perde até R$ 1.000 e acorda na sua casa disponível mais próxima.</p>';dialog.append(rules);
  if(shop)line('h3',mode+' · '+backpacks[pack]+' · '+used+'/'+limit+' itens');
  for(const k of items){
   if(k==='kit'){
    line('h3','Acampamento');
    if(!shop)line('p',n.bag.kit?'Kit na mochila · a pé, use a ação em terreno plano fora da pista.':kitHome(n)>=0?'Kit guardado em '+homeName(kitHome(n)):'Kit disponível na oficina.');
    continue;
   }
   const {name,price}=supplies[k];
   const units=n.bag[k]??0;
   if(k!=='meal'&&k!=='water'&&k!=='coffee'){
    if(shop)button(name+' · '+cash(price)+' · guardar ('+units+')',()=>void buyCamp(k)).disabled=used>=limit||store.state.money<price;
    else if(units){
     if(k==='soda')button('Beber refrigerante · '+units,()=>void transaction(s=>supply(s,k,'use'),'Refrigerante consumido',false));
     else line('p',name+' · '+units+' para assar');
    }
    continue;
   }
   line('p',name+' · '+units+' na mochila');
   if(shop){
    button('Consumir · '+cash(price),()=>void transaction(s=>supply(s,k,'eat'),'Item consumido',false)).disabled=store.state.money<price;
    button('Guardar · '+cash(price),()=>void transaction(s=>supply(s,k,'buy',player.backpack()),name+' na mochila',false)).disabled=used>=limit||store.state.money<price;
   }else button('Consumir '+name.toLowerCase(),()=>void transaction(s=>supply(s,k,'use'),'Item consumido',false)).disabled=!n.bag[k];
  }
  if(!shop)line('p','Abasteça a mochila nos postos e restaurantes. Para liberar espaço sem descartar itens, use o armário na sala da sua casa.');
 }
 function manage(){
  mode='Viagens e carga';site=position();dialog.showModal();render('trips');
 }
 function classifieds(){
  mode='Classificados';site=position();dialog.showModal();render('loading');void showUsed();
 }
 async function showUsed(){
  try{
   const batch=await cloudMarket?.();
   await store.change(s=>{if(batch)s.market=batch;else renewMarket(s)});
   if(dialog.open&&(mode==='Concessionária'||mode==='Classificados'))render('used');
  }
  catch(error){
   const message=error instanceof Error?error.message:'Falha ao carregar anúncios';
   if(dialog.open&&mode==='Classificados'){
    render('error');dialog.querySelector('output')!.textContent=message;
   }else notify(message);
  }
 }
 function restCharge(s:Career,home:Home){
  const fleet=parking.players().find(p=>p.owner===parking.owner());
  if(!fleet)return;
  for(const v of [...fleet.list,fleet.active]){
   if(!v||!home.inGarage(v)||!s.owned.includes(v.id))continue;
   const m=maintenanceFor(v.id,s.garage[v.id]);
   if(m.batteryCharge<m.batteryHealth)batteryQuote(s,v.id,'battery_charge').apply(s);
  }
 }
 function oils(place:'Garagem'|'Mochila'|'Oficina'){
  const bike=oilTarget(place)??id();
  oilMenu(dialog,store.state,bike,place,()=>oilTarget(place)===bike,
   (edit,msg)=>void transaction(edit,msg,false),plugHot(bike));
 }
 function render(tab=''){
  clearTimeout(marketTimer);
  if(!site)return;
  if(tab==='used'&&store.state.market)marketTimer=setTimeout(showUsed,Math.max(1,store.state.market.until-Date.now()));
  releasePreview?.();releasePreview=undefined;
  dialog.replaceChildren();dialog.scrollTop=0;line('h2',mode);
  line('p',site.name+' · '+cash(store.state.money));
  if(mode==='Autoescola'&&training){
   const current=license(store.state);
   const exam=current.status==='Suspensa'?'Reciclagem':current.status==='Válida'?'Treino':'Primeira habilitação';
   line('h3',exam+' · Categoria A');
   line('p','A autoescola empresta uma CG 150 amarela na largada. Ao terminar, você volta à porta do DETRAN.');
   line('p','Siga os círculos verdes a até 25 km/h. Faça as curvas em S, o oito, o retorno e o slalom. Sinalize quando indicado com Z e Y ou pelos botões da prova.');
   line('p','Atravesse a prancha sem parar e freie por 2 segundos na linha final. Cair, sair da pista ou levar garupa encerra a prova.');
   if(exam==='Primeira habilitação')line('p','Tenha '+cash(tuition)+' na carteira. Só cobramos se você passar.');
   if(!player.seatFree()||store.state.job?.profession==='taxi')
    line('p','Desocupe a garupa e encerre corridas de mototáxi.');
   else{
    const start=(mode:typeof exam)=>{if(training!.nearby(position())&&training!.start(mode))close()};
    if(exam!=='Treino')button('Iniciar '+exam.toLowerCase(),()=>start(exam)).disabled=exam==='Primeira habilitação'&&store.state.money<tuition;
    button('Treinar grátis',()=>start('Treino'));
   }
   button('Voltar',close);return;
  }
  if(mode==='Classificados'&&tab!=='used'){
   if(tab==='loading')line('p','Buscando motos usadas…');
   else button('Tentar novamente',()=>{render('loading');void showUsed()});
   line('output','');button('Fechar',close);return;
  }
  if(mode==='Oficina'){
   tabs([['Serviços',()=>render(),tab===''],['Personalizar',()=>render('visual'),tab==='visual'],['Preparação',()=>render('prep'),tab==='prep'],['Trabalhar',()=>render('jobs'),tab==='jobs']]);
   const km=gear().km;
   line('p','Quilometragem · '+(km===undefined?'não registrada':km.toFixed(1)+' km'));
  }
  if(mode==='Concessionária'){
   tabs([['Novas',()=>{pendingSale=null;render('buy')},tab!=='used'&&tab!=='sell'&&tab!=='sell-confirm'],['Usadas',showUsed,tab==='used'],['Vender',()=>{pendingSale=null;render('sell')},tab==='sell'||tab==='sell-confirm']]);
  }
  if(mode==='Fretes'){
   tabs([['Fretes',()=>render(),tab===''],['Expedições',()=>render('trips'),tab==='trips']]);
  }
  const workplace=workplaces.find(w=>w===site);
  if(mode==='Restaurante'){
   tabs([['Entregar comida',()=>render(),tab===''],['Cardápio',()=>render('restaurant'),tab==='restaurant']]);
  }
  const action=housing();
  if(mode==='Churrasco')camp?.menu(dialog,line,button,()=>render());
  else if(mode==='Mochila'){oils('Mochila');suppliesMenu(false)}
  else if(mode==='Conveniência'||tab==='restaurant')suppliesMenu(true);
  else if(workplace||(mode==='Oficina'&&tab==='jobs')){
   if(store.state.job)line('p','Conclua ou cancele o trabalho atual para aceitar outro.');
   else if(store.state.expedition&&!store.state.expedition.paused)line('p','Pause a expedição antes de aceitar um trabalho.');
   else{
    const offers=professionOffers(site,id(),workplace?.profession??'mechanic',depots);
    if(!offers.length)line('p','Nenhum destino disponível para este local.');
    for(const job of offers)showJob(job);
   }
  }
  else if(mode==='Casa'&&action){
   const index=action.home.index;
   const inRoom=()=>{
    const here=housing();
    return here?.mode==='Casa'&&here.home.index===index;
   };
   const n=needs(store.state);
   if(action.home.visiting)line('p','Visita · Seu acesso termina quando o dono sair.');
   else if(ownsHome(store.state,index)){
    lockerMenu(n,index,inRoom);
    line('h3','Cuidados pessoais');
   }
   if(n.enabled){
    line('p',status(n));
    button('Comer e beber água',()=>void transaction(s=>{if(!inRoom())throw Error('Acesso à casa encerrado.');needs(s).food=needs(s).water=100},'Refeição feita em casa'));
    if(solo()){
     const reason=restBlock(n);
     line('p',reason??'Descansar no sofá aumenta a fome e a sede. A energia volta conforme as horas, até 4 horas.');
     if(!reason){
      const row=document.createElement('div');row.className='rest-stepper';
      const less=document.createElement('button');less.textContent='◀';less.setAttribute('aria-label','Menos horas');
      const label=document.createElement('strong');
      const more=document.createElement('button');more.textContent='▶';more.setAttribute('aria-label','Mais horas');
      const sync=()=>{label.textContent='Sofá · '+sofaHours+(sofaHours===1?' hora':' horas')+' · energia até '+Math.round(Math.min(85,n.energy+sofaHours*14))+'%';less.disabled=sofaHours<=1;more.disabled=sofaHours>=4};
      less.onclick=()=>{sofaHours=Math.max(1,sofaHours-1);sync()};
      more.onclick=()=>{sofaHours=Math.min(4,sofaHours+1);sync()};
      sync();row.append(less,label,more);dialog.append(row);
      button('Descansar no sofá',()=>void restTransaction(s=>{
       if(!inRoom())throw Error('Volte à sala da casa');
       if(!solo())throw Error('Não é possível dormir com outros jogadores na sala.');
       restOnSofa(s,index,solo(),sofaHours);restCharge(s,action.home);
      },'Descanso concluído · '+sofaHours+(sofaHours===1?' hora se passou':' horas se passaram')));
     }
     line('p','Para dormir 6 horas, aproxime-se da cama.');
    }else line('p','Não é possível dormir com outros jogadores na sala.');
   }
   button('Tomar banho e lavar a roupa',()=>{if(inRoom()){player.shower();notify('Banho tomado · roupa limpa')}close()});
  }else if(mode==='Reparo'){
   const job=store.state.job!;
   line('p',repairs[job.fault!][0]);
   const session=store.freightSession;
   repairs.forEach(([,label],i)=>button(label,()=>{
    if(i!==job.fault){dialog.querySelector('output')!.textContent='Esse serviço não resolve o problema. Tente novamente.';return}
    if(busy)return;
    busy=true;let result='';
    void store.changeFreight(session,state=>{
     if(player.walking()&&state.job?.id===job.id)result=arrive(state,job.id,position(),session,deliveryCondition(job.vehicle));
    },freightAvailable).then(ok=>{if(ok&&result){notify(result);close()}})
     .catch(()=>notify('Falha ao salvar o reparo')).finally(()=>{busy=false});
   }));
  }else if(mode==='Casa à venda'&&action){
   const {index}=action.home,price=homePrices[index];
   line('h3','Casa com garagem · '+cash(price));
   line('p',action.home.bays.length>1?'Casa de praia murada com sala de jantar e garagem de duas vagas.':'Inclui garagem para suas motos e quarto para dormir no modo solo.');
   if(store.state.money<price)line('p','Faltam '+cash(price-store.state.money)+' para a compra.');
   button('Comprar casa · '+cash(price),()=>void transaction(s=>{
    if(housing()?.home.index!==index)throw Error('Volte à entrada da casa');
    buyHome(s,index);
   },'Casa comprada · garagem liberada')).disabled=store.state.money<price;
   plans(dialog,store.state,'home'+index,price,'casa',s=>{
    if(housing()?.home.index!==index)throw Error('Volte à entrada da casa');
    buyHome(s,index);
   },transaction);
  }else if(mode==='Descansar'&&action){
   const {index}=action.home;
   const n=needs(store.state);
   const reason=solo()?restBlock(n):'Não é possível dormir com outros jogadores na sala.';
   if(n.enabled)line('p',status(n));
   line('p',reason??'Dormir 6 horas aumenta a fome e a sede e recupera toda a energia.');
   if(!reason)button('Dormir 6 horas',()=>void restTransaction(s=>{
    const here=housing();
    if(here?.mode!=='Descansar'||here.home.index!==index)throw Error('Aproxime-se da cama');
    if(!solo())throw Error('Não é possível dormir com outros jogadores na sala.');
    sleepSixHours(s,index,solo());restCharge(s,action.home);
   },'Você dormiu 6 horas'));
  }else if(mode==='Garagem'){
   if(action)oils('Garagem');
   if(action)garageMenu(parking,action.home.index,homeName,store.state,line,button,()=>{if(dialog.open)render()});
  }
  else if(tab==='used')usedMarketMenu(dialog,store.state,(fn,msg)=>void transaction(fn,msg),(card,vehicle,color)=>{
   releasePreview?.();releasePreview=bikePreview(card,renderer,vehicle,color);
  });
  else if(tab==='trips'||tab==='prep')adventureMenu(tab,store,id(),line,button,(fn,msg)=>void transaction(fn,msg));
  else if(mode==='Concessionária'&&tab==='sell-confirm'&&pendingSale){
   const quote=pendingSale,gear=store.state.garage[quote.vehicle]??factory();
   const mileage=quote.km===undefined?'Quilometragem não registrada':quote.km.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' km';
   line('h3','Confirmar venda · '+getVehicle(quote.vehicle).name);
   line('p',mileage);
   line('p','Conservação geral · '+quote.condition.toFixed(1)+'%');
   line('p','Motor '+gear.motor.toFixed(1)+'% · Freios '+gear.freios.toFixed(1)+'% · Pneus '+gear.pneus.toFixed(1)+'% · Suspensão '+(gear.forkCondition??100).toFixed(1)+'%');
   line('p','Preço de uma unidade nova · '+cash(quote.newPrice));
   line('p','Desvalorização total · '+(quote.totalDepreciation*100).toFixed(1)+'%');
   line('h3','Valor final · '+cash(quote.value));
   line('p','A motocicleta será removida da sua garagem.');
   button('Confirmar venda',()=>void transaction(s=>sellVehicle(s,quote.vehicle,id(),quote.value),getVehicle(quote.vehicle).name+' vendida por '+cash(quote.value)));
   button('Cancelar',()=>{pendingSale=null;render('sell')});
  }else if(mode==='Concessionária'&&tab==='sell'){
   const state=store.state;
   line('p','Avaliação calculada pelo odômetro e pelas condições atuais da motocicleta.');
   for(const vehicleId of state.owned){
    if(lent(state,vehicleId)){line('p',getVehicle(vehicleId).name+' · Emprestada à transportadora');continue}
    const quote=resaleAssessment(state,vehicleId),gear=state.garage[vehicleId]??factory();
    const current=vehicleId===id(),last=state.owned.length<=1,working=state.job?.vehicle===vehicleId;
    line('h3',getVehicle(vehicleId).name+(current?' · EM USO':''));
    line('p',quote.km===undefined?'Quilometragem não registrada':quote.km.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' km');
    line('p','Conservação geral · '+quote.condition.toFixed(1)+'% · Motor '+gear.motor.toFixed(1)+'% · Pneus '+gear.pneus.toFixed(1)+'% · Freios '+gear.freios.toFixed(1)+'% · Suspensão '+(gear.forkCondition??100).toFixed(1)+'%');
    line('p','Preço novo · '+cash(quote.newPrice)+' · Desvalorização total · '+(quote.totalDepreciation*100).toFixed(1)+'%');
    line('p','Oferta da concessionária · '+cash(quote.value));
    const sell=button('Vender motocicleta',()=>{pendingSale=quote;render('sell-confirm')});
    const parked=parking.players().find(p=>p.owner===parking.owner())?.list.some(v=>v.id===vehicleId);
    const loaded=parking.players().find(p=>p.owner===parking.owner())?.bed?.some(b=>!b.passenger&&b.id===vehicleId);
    if(loaded)line('p','Descarregue a moto da Saveiro antes de vender.');
    sell.disabled=loaded||last||current||working||!!parked||!!state.finance?.loans[vehicleId];
    if(parked)line('p','Guarde esta moto na garagem antes da venda.');
    if(state.finance?.loans[vehicleId])line('p','Quite o financiamento antes de vender.');
    if(last)line('p','Você precisa manter pelo menos uma motocicleta na garagem.');
    if(current)line('p','Troque de motocicleta antes de vender este veículo.');
    if(working&&!current)line('p','Conclua o trabalho antes de vender este veículo.');
   }
  }else if(mode==='Concessionária'&&tab==='preview'&&pendingPreview){
   const v=getVehicle(pendingPreview),price=bikePrices[pendingPreview];
   line('h3',v.name+' · '+cash(price));
   line('p','Escolha a cor de fábrica sem taxa. O veículo vai para a garagem da sua casa.');
   if(v.id==='saveiro')line('p',v.note+'. Desça perto da garagem e use J ou Caçamba. Um amigo pode embarcar com a própria moto.');
   releasePreview=bikePreview(dialog,renderer,pendingPreview,pendingColor,color=>{pendingColor=color});
   button('Comprar · '+cash(price),()=>void transaction(s=>buyVehicle(s,v.id,pendingColor),v.name+' na garagem')).disabled=store.state.money<price;
   plans(dialog,store.state,v.id,price,v.name,s=>buyVehicle(s,v.id,pendingColor),transaction);
   button('Voltar',()=>{pendingPreview=null;render('buy')});
  }else if(mode==='Concessionária'){
   line('h3','Veículos novos');line('p','O veículo comprado vai para a garagem da sua casa.');
   for(const vehicleId of (Object.keys(bikePrices) as VehicleId[]).filter(vehicleId=>vehicleId!=='cub'||store.state.cubUnlocked).sort((a,b)=>bikePrices[a]-bikePrices[b])){
    const v=getVehicle(vehicleId),owned=store.state.owned.includes(vehicleId),price=bikePrices[vehicleId];
   if(!canBuyExpeditionBike(store.state,vehicleId)){
    button(v.name+' · '+cash(price)+' · Bloqueada',()=>{}).disabled=true;
    line('p',harleyUnlockHint);
   }else if(!owned){
     button(v.name+' · '+cash(price)+' · Ver prévia',()=>{pendingPreview=v.id;pendingColor=DEFAULT_COLORS[v.id];render('preview')});
    }else if(vehicleId===id()){
     button(v.name+' · Em uso',()=>{}).disabled=true;
    }else if(lent(store.state,vehicleId)){
     button(v.name+' · Emprestada à transportadora',()=>{}).disabled=true;
    }else if(vehicleId===store.state.job?.vehicle){
     button(v.name+' · Em uso no trabalho',()=>{}).disabled=true;
    }else{
     button(v.name+' · Na garagem',()=>{}).disabled=true;
    }
   }
  }else if(mode==='Oficina'&&tab==='visual'){
   const vehicle=id();
   line('h3',getVehicle(vehicle).name);
   releasePreview=workshop(dialog,renderer,vehicle,gear(),currentColor(),store.state.money,(style,total)=>{
    void transaction(s=>installVisual(s,equipment(s,vehicle),style,total),'Visual atualizado · '+cash(total));
   });
  }
  else if(mode==='Oficina'){
   const install=(label:string,price:number,action:(g:ReturnType<typeof gear>)=>void)=>button(label+' · '+cash(price),()=>void transaction(s=>purchase(s,price,()=>action(equipment(s,id()))),'Serviço concluído'));
   line('h3','Acampamento');
   const n=needs(store.state);
   line('p','Barraca, churrasqueira, caixa térmica e quatro cadeiras · 1 espaço na mochila.');
   line('p',countItems(n)+'/'+backpackCapacity[player.backpack()]+' itens');
   const stored=kitHome(n);
   button(n.bag.kit?'Kit na mochila':stored>=0?'Kit guardado em '+homeName(stored):'Comprar kit · '+cash(supplies.kit.price),()=>void buyCamp('kit')).disabled=!!n.bag.kit||stored>=0||countItems(n)>=backpackCapacity[player.backpack()]||store.state.money<supplies.kit.price;
   oils('Oficina');
   line('h3','Manutenção');line('p',getVehicle(id()).name);
   const vehicle=id();
   if(insured(store.state,vehicle))line('p','Seguro ativo · desconto de 50% já aplicado aos reparos.');
   const components={motor:'Motor',freios:'Freios',pneus:'Pneus (reposição)',forkCondition:'Suspensão dianteira'} as const;
   for(const part of Object.keys(components) as (keyof typeof components)[]){
    const value=gear()[part]??100;
    const row=document.createElement('div');row.className='condition-row';row.innerHTML='<span>'+components[part]+'</span>';const meter=document.createElement('meter');meter.min=0;meter.max=100;meter.value=value;meter.className=value<40?'bad':value<75?'warn':'good';const pct=document.createElement('b');pct.textContent=value.toFixed(0)+'%';row.append(meter,pct);dialog.append(row);
    const targets=value<75?[Math.min(100,value+25),100]:[100];
    for(const target of targets){
     const cost=repairCost(store.state,vehicle,repairPrice(value,vehicle,part,target));
     button((target===100?'Restaurar até 100%':'Reparar +25 pontos')+' · '+cash(cost),()=>void transaction(
      s=>repairComponent(s,vehicle,part,target,cost),'Serviço concluído')).disabled=value>=100||store.state.money<cost;
    }
   }
   if(vehicle!=='saveiro'){
   line('h3','Acessórios');
   const action=gear().box?'remove':gear().storedBox?'restore':'buy';
   const label={remove:'Remover baú · Grátis',restore:'Reinstalar baú de 12 kg · Grátis',buy:'Instalar baú de 12 kg · '+cash(prices.box)};
   if(action==='remove')line('p','O baú fica guardado para esta moto. Reinstalação grátis.');
   button(label[action],()=>void transaction(s=>changeBox(s,vehicle,action),
    action==='remove'?'Baú guardado':action==='restore'?'Baú reinstalado':'Baú instalado'));
   }
   line('h3','Pneus');for(const tyre of ['pista','trilha'] as const)install('Instalar pneu de '+tyre,prices.tyre,g=>{if(g.tyre===tyre)throw Error('Pneu já instalado');g.tyre=tyre;g.pneus=100}).disabled=gear().tyre===tyre;
  }else if(mode==='Fretes'){
   const current=store.state.job,used=carriedKg(current,id()),limit=weightLimit(gear(),id());
   line('h3','Carga · '+used+' / '+limit+' kg · '+(limit-used)+' kg livres');
   if(current&&!depotJob(current))line('p','Encerre o serviço atual antes de pegar fretes.');
   else{
    for(const j of jobs(current))line('p',jobKg(j)+' kg · '+j.name+' → '+target(j).name);
    if(current)button('Gerenciar entregas e GPS',()=>render('trips'));
    if(used<limit||store.state.carrier){
     const destinations=[...villages,...specials,...depots].filter(p=>eligibleFreight(site!,p)).sort(()=>0.5-Math.random());
     for(const [i,load] of [1,2,8].entries()){
      const previous=depotOffers[i];
      if(previous&&!jobs(current).some(v=>v.id===previous.id)){showJob(previous);continue}
      const dest=spares.shift()??destinations.find(d=>!depotOffers.some(v=>v?.to===d)&&Number.isFinite(freightDistance(site!,d)));
      if(!dest)continue;
      const rural='kind' in dest&&(dest.kind==='farm'||dest.kind==='camp'||dest.kind==='waterfall');
      depotOffers[i]=offer(['Documentos','Ferramentas','Caixa de mantimentos'][i],site,dest,load,id(),false,rural);
      showJob(depotOffers[i]);
     }
     // Prime one replacement route per idle turn while the depot is paused.
     const reserve=spares,origin=site;
     const count=store.state.carrier?.crew.filter(w=>!w.trip).length??0;
     function prime(){
      if(!dialog.open||mode!=='Fretes'||site!==origin||reserve!==spares||reserve.length>=count)return;
      const d=destinations.find(d=>!reserve.includes(d)&&!depotOffers.some(v=>v?.to===d)&&Number.isFinite(freightDistance(origin!,d)));
      if(d)reserve.push(d);
      if(d&&reserve.length<count)requestIdleCallback(prime);
     }
     if(count>reserve.length&&typeof requestIdleCallback==='function')requestIdleCallback(prime);
    }
   }
  }else{
   const kind=npc.kind;
   line('p',['Minha gasolina acabou. Pode buscar um galão no posto?','Minha moto parou. Pode buscar uma peça na oficina?','Pode levar esta encomenda à vila?'][kind]);
   const choices=kind===0?stations:kind===1?shops:villages.filter(v=>eligibleFreight(site!,v));
   const dest=choices.reduce((a,b)=>distance(site!,a)<distance(site!,b)?a:b);
   if(!Number.isFinite(freightDistance(site,dest)))line('p','Destino sem acesso pela malha rodoviária.');
   else showJob(offer(['Buscar gasolina','Buscar peça','Encomenda urgente'][kind],site,dest,2,id(),kind!==2));
  }
  line('output','');button(mode==='Ajudar motociclista'?'Recusar':'Fechar',()=>{if(mode==='Ajudar motociclista')npc.clear();close()});
  if(tab!=='visual'&&tab!=='preview')organize();
 }
 prompt.onclick=open;
 return {prompt,isCampSetup:()=>mode==='Montar acampamento',bindCamp(controller:NonNullable<typeof camp>,ready:typeof campReady){camp=controller;campReady=ready},bindDispatch(fn:NonNullable<typeof dispatch>){dispatch=fn},dialog,open,manage,bank,classifieds,backpack,bindSchool(view:NonNullable<typeof training>){training=view},endVisit(){if(dialog.open&&(mode==='Garagem'||mode==='Casa'||mode==='Descansar'))close()},roomChanged(){
  if(!dialog.open||(mode!=='Casa'&&mode!=='Descansar'))return;
  if(resting)close();else render();
 },refreshGarage(){if(dialog.open&&mode==='Garagem')render()},isGarageActive:()=>dialog.open&&mode==='Garagem',clearFreight(){
  mission.textContent='';
  guidance.textContent='';
  guidance.hidden=true;
  if(dialog.open&&mode==='Viagens e carga')render('trips');
 },update(active:boolean){
  const s=store.state;
  updateNeeds(needs(s),fatiguePaused());
  if(dialog.open)return;
  const j=s.job,p=position();
  wallet.textContent='👛 '+cash(s.money)+(nextDue(s)<=today(s)?' · Parcelas a pagar':'');
  const nearestDepot=depots.reduce((a,b)=>distance(p,a)<distance(p,b)?a:b);
  const meters=j?distance(p,target(j)):Infinity;
  const range=meters<1000?Math.round(meters)+' m':(meters/1000).toFixed(1)+' km';
  mission.textContent=j?j.name+' · '+target(j).name+' · '+range:s.money===0?'Fretes · '+nearestDepot.name.replace('Fretes · ','')+' · '+(distance(p,nearestDepot)/1000).toFixed(1)+' km':'';
  if(j?.queued?.length)mission.textContent+=' · '+(1+j.queued.length)+' fretes · '+carriedKg(j,j.vehicle)+' kg';
  if(j?.stops)mission.textContent+=' · '+((j.stage??0)+1)+'/'+j.stops.length;
  if(j?.deadline&&j.profession==='food')mission.textContent+=j.deadline>Date.now()?' · Bônus '+Math.ceil((j.deadline-Date.now())/1000)+' s':' · Sem bônus de prazo';
  const exp=s.expedition,checkpoint=!j&&exp&&!exp.paused?destination(s):undefined;
  if(exp&&checkpoint){
   const d=distance(p,checkpoint);
   mission.textContent='Etapa '+(exp.next+1)+'/'+tripById(exp.id,exp)!.stops.length+' · '+checkpoint.name+' · '+Math.round(d)+' m';
   if(active&&!busy&&d<=adventure.trips.radius){
    busy=true;let msg='';
    void store.change(state=>{msg=visitStop(state,exp.id,exp.next,position())}).then(()=>{if(msg)notify(msg)}).catch(()=>notify('Falha ao salvar etapa')).finally(()=>{busy=false});
   }
  }
  const arriving=meters<=DELIVERY_RADIUS?j:j?.queued?.find(v=>distance(p,target(v))<=DELIVERY_RADIUS);
  const inside=!!arriving;
  guidance.hidden=!active||!j||(!inside&&meters>150);
  if(j&&!guidance.hidden){
   const action=j.pickup?'retirar o item':'entregar a carga';
   guidance.textContent=j.profession?instruction(j)+' · '+range:id()!==j.vehicle?'Volte com a moto do trabalho':inside?'Pare aqui para '+action+' · '+arriving!.name:'Pare no círculo dourado para '+action+' · '+range;
  }
  const shop=shops.find(o=>distance(o,p)<7),depot=depots.find(o=>distance(o,p)<7),nearNpc=npc.site&&distance(npc.site,p)<6;
  const dealer=dealers.find(o=>distance(o,p)<8);
  if(active&&!j&&(!dealer||!parked())&&dealers.some(o=>distance(o,p)<24)){
   guidance.hidden=false;
   guidance.textContent='Concessionária · pare em frente à vitrine para ver as motos';
  }
  const action=housing();
  const entrance=convenienceStores.find(o=>distance(o,p)<2.5);
  const repair=inside&&j?.profession==='mechanic';
  const workplace=workplaces.find(w=>distance(w,p)<4.5);
  mode=repair&&player.walking()?'Reparo':action?.mode??(entrance?'Conveniência':workplace?jobLocations[workplace.profession]:dealer?'Concessionária':shop?'Oficina':!j&&nearNpc?'Ajudar motociclista':!j&&depot?'Fretes':'');
  site=repair?target(j!):(action?.mode==='Garagem'?action.home.garage:action?.home.entry)||entrance||workplace||dealer||shop||(nearNpc?npc.site:null)||depot||null;
  if(training?.nearby(p)&&!inside){mode='Autoescola';site=schoolDoor}
  if(active&&!inside&&(!mode||!canOpen())){
   const label=camp?.prompt();
   if(label){mode=label;site=p}
  }
  prompt.hidden=!active||!mode||!canOpen()||(inside&&mode!=='Reparo');  prompt.textContent=(mode==='Oficina'?'Oficina · Mecânico':action?.mode==='Casa à venda'?'Casa · '+cash(homePrices[action.home.index]):action?.mode==='Descansar'?(solo()?'Dormir 6 h':'Descanso pausado'):mode)+' · F / A / ✕';
  if(active&&parked()&&j&&!repair&&(j.profession!=='guide'||player.walking())&&
     (j.profession!=='taxi'||(!player.walking()&&player.seatFree()))&&id()===j.vehicle&&arriving&&!busy&&freightAvailable()){
   busy=true;
   let message='';
   const session=store.freightSession,condition=deliveryCondition(j.vehicle);
   void store.changeFreight(session,state=>{message=arrive(state,arriving.id,p,session,condition)},freightAvailable)
    .then(applied=>{if(applied&&message){notify(message);refresh()}})
    .catch(()=>notify('Falha ao salvar trabalho')).finally(()=>{busy=false});
  }
 }};
}
