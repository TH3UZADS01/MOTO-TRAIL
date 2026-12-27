import * as T from 'three';
import {buildingMaterial} from './building-materials';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

type Footprint = {x:number; z:number; width:number; depth:number};
type AddBox = (x:number, y:number, z:number, width:number, height:number, depth:number, color:number) => void;

const metal = 0x303d3c;
const rubber = 0x252727;
const lamp = 0xffdfae;

function fascia(title:string, subtitle:string, background:string, accent:string, symbol:'tool'|'parcel'|'coffee', width:number) {
 const canvas=document.createElement('canvas');
 canvas.width=768;
 canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle=background;
 ctx.fillRect(0,0,768,128);
 ctx.fillStyle=accent;
 ctx.fillRect(0,120,768,8);
 ctx.strokeStyle=accent;
 ctx.lineWidth=4;
 ctx.strokeRect(27,24,78,78);
 ctx.fillStyle=accent;
 if(symbol==='tool'){
  ctx.fillRect(51,42,8,20);
  ctx.fillRect(73,42,8,20);
  ctx.fillRect(55,56,22,12);
  ctx.fillRect(61,66,10,20);
 }else if(symbol==='coffee'){
  ctx.strokeRect(75,55,13,17);
  ctx.fillRect(44,51,33,29);
  ctx.fillRect(40,84,43,4);
  for(const x of [51,60,69])ctx.fillRect(x,35,4,11);
 }else{
  ctx.strokeRect(44,47,44,36);
  ctx.fillRect(44,56,44,4);
  ctx.fillRect(63,47,6,23);
 }
 ctx.fillStyle='#fff0d1';
 ctx.font='bold 56px sans-serif';
 ctx.fillText(title,134,65);
 ctx.fillStyle=accent;
 ctx.font='bold 23px sans-serif';
 ctx.fillText(subtitle,138,100);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 const mesh=new T.Mesh(new T.PlaneGeometry(width,width/6),new T.MeshBasicMaterial({map}));
 mesh.userData.noShadow=true;
 return mesh;
}

export function serviceBuildings(){
 const materials=new Map<number,T.Material>();

 function building(name:string){
  const group=new T.Group();
  group.name=name;
  const parts=new Map<number,T.BufferGeometry[]>();
  const add=(geometry:T.BufferGeometry,color:number)=>{
   const batch=parts.get(color)??[];
   batch.push(geometry);
   parts.set(color,batch);
  };
  const box:AddBox=(x,y,z,w,h,d,color)=>add(new T.BoxGeometry(w,h,d).translate(x,y,z),color);
  const slabs:{x:number;y:number;z:number;width:number;depth:number}[]=[];
  const slab:AddBox=(x,y,z,width,h,depth,color)=>{
   box(x,y,z,width,h,depth,color);
   slabs.push({x,y:y+h/2,z,width,depth});
  };
  function finish(){
   for(const [color,batch] of parts){
    let material=materials.get(color);
    if(!material){
     material=color===lamp
      ? new T.MeshBasicMaterial({color})
      : color===glass||color===rubber?new T.MeshStandardMaterial({color,roughness:color===glass?.25:.85})
      : buildingMaterial([0x77766d,0x79756a,0x938977].includes(color)?'concrete':
         [wood,0x886545,0x66513c].includes(color)?'timber':
         [plaster,cream,terracotta,ochre].includes(color)?'stucco':'enamel',color);
     materials.set(color,material);
    }
    const mesh=new T.Mesh(mergeGeometries(batch),material);
    mesh.castShadow=mesh.receiveShadow=color!==lamp;
    if(color===lamp)mesh.userData.noShadow=true;
    group.add(mesh);
    batch.forEach(geometry=>geometry.dispose());
   }
   return group;
  }
  return {group,box,slab,slabs,add,finish};
 }

 const workshop=building('Oficina de motos');
 const work=workshop.box;
 const plaster=0xd8d3b6, green=0x467065, amber=0xe5ac49;
 // Open workshop with a recessed bench and a clear approach to the lift.
 workshop.slab(0,-.17,0,7.6,.4,6.7,0x77766d);
 work(0,1.59,-2.9,7.4,3.18,.2,plaster);
 work(0,.49,-2.78,7.1,.98,.04,green);
 for(const x of [-3.6,3.6]){
  work(x,1.59,-.48,.2,3.18,4.7,plaster);
  work(x,.49,1.88,.23,.98,.055,green);
  work(x,1.56,2.78,.29,3.12,.31,green);
  work(x,.34,2.82,.31,.18,.33,amber);
 }
 work(0,3.23,0,7.75,.2,6.65,metal);
 const workshopFasciaFront=3.35;
 work(0,3.06,workshopFasciaFront-.125,7.75,.84,.25,green);
 work(0,3.49,-2.25,7.6,.32,1.88,metal);
 work(0,3.09,1.55,4.25,.055,.14,lamp);
 const workshopSign=fascia('OFICINA','MECÂNICA DE MOTOS','#254e46','#efbe60','tool',4.8);
 workshopSign.position.set(0,3.06,workshopFasciaFront+.015);
 workshop.group.add(workshopSign);
 work(-1.7,.89,-2.3,2.9,.13,.83,0x886545);
 work(-1.7,.44,-2.33,2.72,.77,.59,metal);
 work(-1.66,1.75,-2.75,2.55,.99,.07,0x66513c);
 for(let i=0;i<6;i++){
  const x=-2.66+i*.39,y=1.68+(i%2)*.18;
  work(x,y,-2.69,.065,.28+i*.024,.04,0xbfc7bd);
  work(x,y+.16,-2.67,.15,.08,.05,metal);
 }
 work(-2.67,1,-2.16,.32,.18,.28,0xa34f39);
 work(2.54,.55,-2.15,1.26,1.04,.65,0xa34f39);
 for(let i=0;i<4;i++)work(2.54,.25+i*.23,-1.81,.81,.04,.07,0xcdd2bc);
 for(const x of [1.04,1.61,2.18]){
  workshop.add(new T.TorusGeometry(.36,.09,8,20).translate(x,.44,-1.2),rubber);
 }
 work(-.75,.13,.56,1.34,.23,2.32,metal);
 work(-.75,.26,.56,1.39,.08,2.33,amber);
 work(-.75,.306,.56,.94,.014,2.16,0x4a5050);
 for(const x of [-1.67,.18])work(x,.041,.56,.065,.015,3.98,amber);
 const workshopFootprints:Footprint[]=[
  {x:0,z:-2.9,width:7.4,depth:.2},
  ...[-3.6,3.6].flatMap(x=>[
   {x,z:-.48,width:.2,depth:4.7},
   {x,z:2.78,width:.29,depth:.31},
  ]),
  {x:-1.7,z:-2.3,width:2.9,depth:.83},
  {x:1.95,z:-1.72,width:2.5,depth:1.51},
  {x:-.75,z:.56,width:1.39,depth:2.33},
 ];

 const depot=building('Entreposto de fretes');
 const freight=depot.box;
 const teal=0x3e6868, darkTeal=0x29474a, ochre=0xc68843, wood=0x8b5c38;
 // A repurposed cargo container with an open dispatch hatch and pallet staging.
 depot.slab(0,-.17,.13,7.35,.4,6.42,0x79756a);
 freight(0,1.44,-2.77,6.9,2.88,.18,darkTeal);
 for(let i=0;i<20;i++)freight(-3.2+i*.337,1.44,-2.875,.08,2.74,.075,teal);
 for(const x of [-3.39,3.39]){
  freight(x,1.44,-1.12,.15,2.88,3.44,teal);
  for(let i=0;i<11;i++)freight(x+Math.sign(x)*.097,1.44,-2.62+i*.3,.065,2.72,.085,darkTeal);
 }
 freight(0,2.94,-1.12,7.04,.16,3.6,darkTeal);
 freight(-2.91,1.44,.6,.98,2.88,.16,teal);
 freight(2.98,1.44,.6,.95,2.88,.16,teal);
 freight(0,2.63,.6,5.1,.5,.16,darkTeal);
 freight(0,.48,.47,4.98,.96,.59,darkTeal);
 freight(0,.99,.58,5.14,.1,.74,wood);
 for(const x of [-1.75,1.75]){
  freight(x,1.05,-2.42,2.7,2.1,.12,wood);
  for(const y of [.5,1.18,1.83])freight(x,y,-2.18,2.64,.082,.51,wood);
 }
 function carton(x:number,y:number,z:number,w:number,h:number,d:number,color=0xc19560){
  freight(x,y+h/2,z,w,h,d,color);
  freight(x,y+h+.004,z,.075,.009,d,0xe0c599);
  freight(x,y+h*.57,z+d/2+.007,.19,.1,.012,0xe6dac1);
 }
 for(let i=0;i<8;i++)carton(-2.68+i*.76,.54+(i%2)*.68,-2.12,.5,.35+(i%3)*.09,.37);
 carton(1.47,1.04,.47,.67,.48,.46);
 carton(2,1.04,.48,.32,.27,.33,ochre);
 freight(0,2.72,1.58,7.17,.15,2.21,darkTeal);
 for(let i=0;i<12;i++)freight(-3.28+i*.596,2.81,1.58,.29,.05,2.19,ochre);
 for(const x of [-3.43,3.43])freight(x,1.32,2.57,.14,2.64,.16,darkTeal);
 freight(0,2.64,1,4.55,.057,.13,lamp);
 const freightSign=fascia('FRETES','PONTO DE EXPEDIÇÃO','#25494d','#efb05a','parcel',4.8);
 freightSign.position.set(0,2.81,2.72);
 depot.group.add(freightSign);
 for(const x of [-2.97,-2.11]){
  for(const dx of [-.34,0,.34])freight(x+dx,.105,1.7,.19,.15,1.02,wood);
 }
 carton(-2.97,.18,1.68,.82,.63,.84);
 carton(-2.11,.18,1.69,.71,.44,.79,ochre);
 carton(-2.95,.81,1.65,.58,.36,.56,ochre);
 for(const x of [-1.49,2.6])freight(x,.041,2.16,.065,.015,2.14,ochre);
 freight(.55,.041,3.2,4.12,.015,.065,ochre);
 const depotFootprints:Footprint[]=[
  {x:0,z:-1.12,width:6.94,depth:3.44},
  {x:0,z:.56,width:6.94,depth:.75},
  {x:-2.54,z:1.7,width:1.72,depth:1.02},
  ...[-3.43,3.43].map(x=>({x,z:2.57,width:.14,depth:.16})),
 ];

 const store=building('Loja de conveniência');
 const shop=store.box;
 const terracotta=0xb34227,cream=0xffe3a9,glass=0x193938;
 // Raised storefront, glazed entrance and striped canopy facing the pumps.
 store.slab(0,-.19,.45,7.7,.46,7.1,0x938977);
 shop(0,1.65,0,7.4,3.3,6,cream);
 shop(0,.34,0,7.48,.68,6.06,terracotta);
 shop(0,3.34,0,7.7,.23,6.25,metal);
 shop(0,3.05,3.08,7.62,1.12,.22,terracotta);
 const storeSign=fascia('CONVENIÊNCIA','CAFÉ   •   LANCHES   •   BEBIDAS','#902f20','#ffcb6a','coffee',6.45);
 storeSign.position.set(0,3.05,3.21);
 store.group.add(storeSign);
 for(let i=0;i<19;i++){
  const x=(i-9)*.4,color=i%2?cream:terracotta;
  shop(x,2.47,3.65,.4,.09,1.4,color);
  shop(x,2.37,4.32,.4,.19,.08,color);
 }
 shop(0,2.4,3.66,2.4,.07,.13,lamp);
 shop(0,1.21,3.05,1.75,2.38,.1,metal);
 for(const side of [-1,1]){
  shop(side*.42,1.22,3.12,.76,2.18,.05,glass);
  shop(side*.12,1.1,3.18,.045,.46,.06,amber);
  const x=side*2.23;
  shop(x,1.46,3.06,2.32,1.67,.12,glass);
  shop(x,.62,3.16,2.46,.1,.28,terracotta);
  shop(x,2.23,3.14,2.24,.045,.04,lamp);
  for(const y of [.81,1.44]){
   shop(x,y,3.15,2.28,.06,.1,metal);
   for(let i=0;i<8;i++){
    const bx=x-.91+i*.26;
    shop(bx,y+.21,3.15,.16,.36,.07,[amber,0x67b9ad,terracotta,green][(i+(side+1))%4]);
    shop(bx,y+.42,3.15,.08,.06,.06,cream);
   }
  }
  shop(x,1.46,3.2,.06,1.67,.05,metal);
 }
 store.slab(0,.048,3.58,1.9,.014,.76,green);
 shop(0,.057,3.94,1.9,.01,.06,amber);

 return {
  convenience:{model:store.finish(),slabs:store.slabs,footprints:[{x:0,z:.1,width:7.48,depth:6.2}],fixture:new T.Vector3(0,2.28,3.7)},
  workshop:{model:workshop.finish(),slabs:workshop.slabs,footprints:workshopFootprints,fixture:new T.Vector3(0,2.93,1.55)},
  depot:{model:depot.finish(),slabs:depot.slabs,footprints:depotFootprints,fixture:new T.Vector3(0,2.51,1.4)},
 };
}
