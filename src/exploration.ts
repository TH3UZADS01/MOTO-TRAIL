import {mergeExplored} from './save-schema';
import type {Place} from './map-layout';
import {localProgress} from './save-store';

const STORAGE_KEY='explored-places-v2';
type StorageAdapter=Pick<Storage,'getItem'|'setItem'>;
export const DISCOVERY_SOUND_DURATION=3;

type Site=Pick<Place,'name'|'x'|'z'>;
const radius=400;
const cell=(x:number,z:number)=>x*65536+z;
const version='@map:1';
const seen=(id:string)=>'@seen:'+id;

export class ExplorationProgress {
 private readonly knownNames:Set<string>;
 private readonly discoveredNames:Set<string>;
 private readonly records:Set<string>;
 private readonly ids=new Map<Site,string>();
 private readonly cells=new Map<number,{site:Site;id:string;marker:string}[]>();
 private last?:{x:number;z:number};

 constructor(private readonly places:readonly Place[],private readonly storage?:StorageAdapter){
  this.knownNames=new Set(places.map(place=>place.name));
  this.records=this.load();
  this.discoveredNames=new Set(places.map(p=>p.name).filter(name=>this.records.has(name)));
  for(const p of places)this.register(p,p.name);
 }

 private register(site:Site,id:string){
  const key=cell(Math.floor(site.x/radius),Math.floor(site.z/radius));
  const bucket=this.cells.get(key)??[];
  this.ids.set(site,id);
  bucket.push({site,id,marker:seen(id)});
  this.cells.set(key,bucket);
 }

 // Services may share a display name. Use the location of the map entrance.
 addServices(sites:readonly Site[]){
  const migrate=!this.records.has(version)&&this.discoveredCount>0;
  const legacy=migrate?this.places.filter(p=>this.isDiscovered(p.name)):[];
  for(const site of sites){
   if(this.ids.has(site))continue;
   const id='@site:'+Math.round(site.x)+','+Math.round(site.z);
   this.register(site,id);
   if(legacy.some(p=>Math.hypot(p.x-site.x,p.z-site.z)<=radius))this.records.add(id);
  }
  if(migrate){
   this.records.add(version);
   this.save();
  }
 }

 get allPlacesDiscovered(){
  return this.totalCount>0&&this.discoveredCount===this.totalCount;
 }
 get discoveredCount(){return this.discoveredNames.size}
 get totalCount(){return this.places.length}
 isDiscovered(name:string){return this.discoveredNames.has(name)}
 known(site:Site){
  const id=this.ids.get(site);
  return id!==undefined&&this.records.has(id);
 }
 visible(site:Site){
  const id=this.ids.get(site);
  return id!==undefined&&(this.records.has(id)||this.records.has(seen(id)));
 }
 private unlock(id:string){
  this.records.delete(seen(id));
  this.records.add(id);
  if(this.knownNames.has(id))this.discoveredNames.add(id);
 }
 discover(name:string){
  if(!this.knownNames.has(name)||this.isDiscovered(name))return false;
  this.unlock(name);
  this.save();
  return true;
 }

 // Sweep short movements only. A tow, respawn or fast trip must not reveal
 // an imaginary line between the departure and arrival points.
 visit(x:number,z:number){
  const last=this.last;
  const dx=last?x-last.x:0,dz=last?z-last.z:0;
  const travel=dx*dx+dz*dz;
  if(last&&travel===0)return false;
  if(last){last.x=x;last.z=z}
  else this.last={x,z};
  const cx=Math.floor(x/radius),cz=Math.floor(z/radius);
  let changed=false,discovered=false;
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
   const bucket=this.cells.get(cell(i,j));
   if(!bucket)continue;
   for(const {site,id,marker} of bucket){
    if(this.records.has(id))continue;
    const ax=x-site.x,az=z-site.z;
    const t=travel>0&&travel<100**2?Math.max(0,Math.min(1,(ax*dx+az*dz)/travel)):0;
    const distance=(ax-t*dx)**2+(az-t*dz)**2;
    if(distance<24**2){
     this.unlock(id);
     changed=true;
     discovered=true;
    }else if(distance<=radius**2&&!this.records.has(marker)){
     this.records.add(marker);
     changed=true;
    }
   }
  }
  if(changed){
   this.records.add(version);
   this.save();
  }
  return discovered;
 }

 list(){return this.places.map(place=>({place,discovered:this.discoveredNames.has(place.name)}))}

 private load():Set<string>{
  try{
   const parsed:unknown=this.storage?JSON.parse(this.storage.getItem(STORAGE_KEY)||'[]'):localProgress().read().data.explored;
   if(Array.isArray(parsed))return new Set(parsed.filter((n):n is string=>typeof n==='string'));
  }catch(error){
   console.warn('Não foi possível carregar os locais explorados.',error);
  }
  return new Set();
 }

 private save(){
  try{
   if(this.storage)this.storage.setItem(STORAGE_KEY,JSON.stringify([...this.records]));
   else localProgress().update(data=>{data.explored=mergeExplored(data.explored,[...this.records])});
  }catch(error){
   console.warn('Não foi possível salvar os locais explorados.',error);
  }
 }
}

export function mountExplorationPanel(places:readonly Place[],progress:ExplorationProgress,onOpen=()=>{},onClose=()=>{}){
 const app=document.querySelector<HTMLDivElement>('#app')!;
 const openButton=document.createElement('button');
 openButton.id='exploration-open';
 openButton.className='exploration-open';
 openButton.type='button';
 openButton.setAttribute('aria-label','Ver locais explorados');
 openButton.innerHTML='<span>LOCAIS</span><strong id="exploration-count"></strong>';
 document.querySelector('header')!.insertBefore(openButton,document.getElementById('pause'));

 const panel=document.createElement('section');
 panel.id='exploration-panel';
 panel.className='overlay hidden';
 panel.setAttribute('aria-labelledby','exploration-title');
 const sheet=document.createElement('div');
 sheet.className='sheet exploration-sheet';
 const eyebrow=document.createElement('span');
 eyebrow.className='eyebrow';
 eyebrow.textContent='SEU CAMINHO PELO VALE';
 const title=document.createElement('h2');
 title.id='exploration-title';
 title.textContent='Locais explorados';
 const summary=document.createElement('p');
 summary.id='exploration-summary';
 const list=document.createElement('ul');
 list.className='exploration-list';
 for(const {place,discovered} of progress.list()){
  const item=document.createElement('li');
  item.dataset.discovered=String(discovered);
  const name=document.createElement('span');
  name.textContent=discovered?place.name:'???';
  const state=document.createElement('span');
  state.className='exploration-state';
  state.textContent=discovered?'Descoberto':'Não descoberto';
  item.append(name,state);
  list.appendChild(item);
 }
 const closeButton=document.createElement('button');
 closeButton.type='button';
 closeButton.className='primary';
 closeButton.textContent='Voltar ao passeio';
 sheet.append(eyebrow,title,summary,list,closeButton);
 panel.appendChild(sheet);
 app.appendChild(panel);

 const update=()=>{
  const count=document.getElementById('exploration-count')!;
  count.textContent=`${progress.discoveredCount}/${progress.totalCount}`;
  summary.textContent=`${progress.discoveredCount} de ${progress.totalCount} locais descobertos. Descubra todos os locais do mapa para ganhar a Honda Cub.`;
  for(const [index,{place,discovered}] of progress.list().entries()){
   const item=list.children.item(index) as HTMLLIElement;
   item.firstElementChild!.textContent=discovered?place.name:'???';
   item.dataset.discovered=String(discovered);
   item.querySelector('.exploration-state')!.textContent=discovered?'Descoberto':'Não descoberto';
  }
 };
 const close=()=>{if(panel.classList.contains('hidden'))return;panel.classList.add('hidden');onClose();openButton.focus()};
 openButton.addEventListener('click',()=>{onOpen();panel.classList.remove('hidden');closeButton.focus()});
 closeButton.addEventListener('click',close);
 panel.addEventListener('click',event=>{if(event.target===panel)close()});
 panel.addEventListener('keydown',event=>{if(event.key==='Escape'){close();event.stopPropagation()}});
 update();
 return {update,close,get isOpen(){return !panel.classList.contains('hidden')}};
}
