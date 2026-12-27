import {CatmullRomCurve3, MathUtils, Vector3} from 'three';
import type {Place, Track} from './map-layout';

export type RoadClass = 'central' | 'secundária' | 'vicinal' | 'trilha' | 'urbana';
type XY = [number, number];
export const town = {x:-17800, z:-8000};
export const inSaoBento=(p:{x:number;z:number})=>Math.abs(p.x-town.x)<650&&Math.abs(p.z-town.z)<640;
export const dam = {x:-13500, z:-11950, halfLength:420, level:46};
export function shoreRadius(angle:number){return 1+.084*Math.sin(3*angle+.4)+.064*Math.cos(5*angle)+.031*Math.sin(8*angle)}
export type InteriorSite = Place & {feature:'square'|'farm'|'hamlet'|'camp'|'lookout'|'dam'|'beach'|'station'|'paddock'};
export const forestFord={x:-18800,z:-11520};
export const footbridge={x:-17800,z:-11840,level:43};
// Offset along the stream in metres. Share the banks with the water mesh and tyres.
export function streamSection(d:number){
 const t=Math.abs(d),bend=MathUtils.smoothstep(t,1,10);
 const center=bend*(3.1*Math.sin(d*.18)+1.45*Math.sin(d*.35))+.28*Math.sin(d*.86);
 const radius=(3.6+.4*Math.cos(d*.83)+.32*Math.sin(d*1.32)-1.55*bend)
  *(1-.96*MathUtils.smoothstep(t,23,31));
 return {center,radius};
}
export function inForestFord(x:number,z:number){
 const d=z-forestFord.z;
 if(Math.abs(d)>=31||Math.abs(x-forestFord.x)>9)return false;
 const {center,radius}=streamSection(d);
 return Math.abs(x-forestFord.x-center)<radius;
}
export const onTimberDeck=(x:number,z:number)=>Math.abs(x-footbridge.x)<=8&&Math.abs(z-footbridge.z)<=1.8;
export const mossWall=(x:number)=>x>-20400&&x<-20250||x>-18460&&x<-18280||x>-17210&&x<-17040;
export const vector = (x:number,z:number)=>new Vector3(x,0,z);

// Sample through every survey knot exactly, including intersections in the middle of a street.
function survey(nodes:Vector3[],step=4) {
 const curve=new CatmullRomCurve3(nodes,false,'centripetal');
 const points=[nodes[0].clone()];
 for(let i=1;i<nodes.length;i++){
  const count=Math.max(1,Math.ceil(nodes[i-1].distanceTo(nodes[i])/step));
  for(let j=1;j<count;j++)points.push(curve.getPoint((i-1+j/count)/(nodes.length-1)));
  points.push(nodes[i].clone());
 }
 return points;
}
export function besideTrack(track:Track,index:number,offset:number){
 const p=track.points[index],a=track.points[Math.max(0,index-1)],b=track.points[Math.min(track.points.length-1,index+1)];
 const angle=Math.atan2(b.x-a.x,b.z-a.z);
 return {x:p.x+Math.cos(angle)*offset,z:p.z-Math.sin(angle)*offset,angle};
}

export function makeInterior(ring:Track[],bypass:Track){
 const roads:Track[]=[],sites:InteriorSite[]=[],junctions:Vector3[]=[];
 const v=(p:XY|Vector3)=>p instanceof Vector3?p:vector(...p);
 const add=(id:string,name:string,roadClass:RoadClass,width:number,nodes:(XY|Vector3)[],options:Partial<Pick<Track,'privateAccess'|'cobbles'>>={})=>{
  const surface=roadClass==='vicinal'||roadClass==='trilha'?'terra':'asfalto';
  const t:Track={id,name,surface,width,roadClass,points:survey(nodes.map(v)),...options};
  roads.push(t);return t;
 };
 const nearest=(t:Track,x:number,z:number)=>t.points.reduce((a,b)=>(a.x-x)**2+(a.z-z)**2<(b.x-x)**2+(b.z-z)**2?a:b);
 const at=(t:Track,f:number)=>t.points[Math.round(f*(t.points.length-1))];
 const grid=Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>
  vector(town.x+(c-2)*260+Math.sin(r*1.4+c*.6)*28,town.z+(r-2)*235+Math.sin(c*1.1+r*.65)*23)));
 junctions.push(...grid.flat());
 const rows=grid.map((nodes,r)=>add('bento-rua-'+r,['Rua do Terminal','Rua do Comércio','Avenida São Bento','Rua das Algarobas','Rua dos Galpões'][r],'urbana',r===2?10:8,nodes,{cobbles:r===1||r===3}));
 const columns=grid[0].map((_,c)=>add('bento-travessa-'+c,['Rua dos Tropeiros','Rua da Matriz','Avenida do Agreste','Rua da Feira','Rua das Oficinas'][c],'urbana',8,grid.map(row=>row[c]),{cobbles:c===1||c===3}));
 const south=add('agreste-sul','Rodovia do Agreste · Sul','central',10,[
  nearest(ring[0],-22500,2300),[-21930,460],[-21240,-540],[-20810,-1980],[-19850,-2930],[-20100,-4450],[-19450,-5570],[-18460,-6300],grid[4][2]]);
 const crestWest:XY=[dam.x-dam.halfLength,dam.z],crestEast:XY=[dam.x+dam.halfLength,dam.z];
 const east=add('agreste-leste','Rodovia do Agreste · Barragem','central',10,[
  grid[2][4],[-16050,-8130],[-15150,-9270],[-14350,-9500],[-14850,-10840],[-14500,dam.z],crestWest,crestEast,[-12700,dam.z],[-12250,-11780],[-11520,-12580],[-11120,-13860],nearest(ring[3],-9970,-15150)]);
 const ridge=add('aguias-serra','Estrada da Serra das Águias','secundária',8.6,[
  grid[1][0],[-19800,-8930],[-20950,-9910],[-22100,-10000],[-22800,-10840],[-24000,-11150],[-24400,-11580],[-23800,-11520],[-23500,-11830],[-24100,-12090],[-25000,-12160],[-25300,-12540],[-24600,-12730],[-25300,-13400],nearest(ring[2],-25800,-17200)]);
 const paddock=add('ramal-vaqueiros','Estrada dos Vaqueiros','secundária',8.4,[
  grid[4][4],[-16250,-6670],[-15100,-6480],[-14250,-5400],[-13100,-4720],nearest(bypass,-11000,-4000)]);
 const rural=add('baixio','Vicinal do Baixio','vicinal',7.6,[
  at(south,.20),[-22550,-1500],[-23550,-2870],[-24100,-4050],[-23300,-5000],[-22000,-5550],[-21500,-6800],[-20200,-7000],grid[3][0]]);
 const orchard=add('roca','Caminho da Roça','vicinal',7.6,[
  at(rural,.32),[-22920,-3500],[-21800,-3120],at(south,.42)]);
 const foothills=add('pe-da-serra','Estrada do Pé da Serra','vicinal',7.6,[
  at(rural,.75),[-21700,-8000],[-22550,-8580],[-22500,-9320],at(ridge,.29)]);
 const lakeshore=add('caminho-das-aguas','Caminho das Águas','vicinal',7.4,[
  grid[0][2],[-17500,-10000],[-16680,-11040],[-16350,-12350],[-16020,-13210],[-15650,-13420],[-15460,-13210],[-15490,-12520],[-15260,-11870],nearest(east,-14500,dam.z)]);
 const maintenance=add('via-da-estacao','Caminho da Estação','vicinal',7.4,[
  at(south,.48),[-19900,-2380],[-19050,-3860],[-18020,-3820],[-16900,-4190],[-15800,-4150],[-15120,-4840],at(paddock,.61)]);
 const rail=survey(maintenance.points.filter((_,i)=>i%85===0||i===maintenance.points.length-1).map((p,i)=>vector(p.x,p.z+24+48*Math.sin(i*.74))),12);
 const trail=add('aguias-crista','Trilha da Crista','trilha',3.8,[
  at(ridge,.34),[-22340,-11650],[-22450,-12600],[-23200,-13320],[-24150,-13540],at(ridge,.84)]);
 add('aguias-lajedo','Trilha do Lajedo','trilha',3.6,[at(trail,.33),[-22060,-12610],[-22400,-13250],[-23150,-13660],at(trail,.70)]);
 // Straight, level approaches at the two crossings. Both ends share an existing survey knot.
 const forest=add('mata-fechada','Trilha da Mata Fechada','trilha',3.1,[
  nearest(ridge,-20950,-9910),[-20924,-9970],[-20953,-10052],[-20874,-10136],[-20820,-10304],
  [-20645,-10420],[-20600,-10510],[-20420,-10570],[-20300,-10764],[-20120,-10780],
  [-20022,-10928],[-19830,-10876],[-19705,-11000],[-19760,-11126],[-19618,-11270],
  [-19450,-11226],[-19350,-11306],[-19250,-11278],[-19120,-11470],[-19014,-11544],
  [-18890,forestFord.z],[-18840,forestFord.z],vector(forestFord.x,forestFord.z),[-18760,forestFord.z],
  [-18690,-11520],[-18580,-11680],[-18495,-11646],[-18356,-11730],[-18210,-11680],
  [-18100,-11790],[-18055,-11918],[-17900,footbridge.z],[-17840,footbridge.z],
  vector(footbridge.x,footbridge.z),[-17760,footbridge.z],[-17710,footbridge.z],[-17530,-11952],
  [-17420,-11924],[-17320,-12034],[-17165,-11980],[-17008,-12120],[-16910,-12068],
  [-16820,-12165],[-16870,-12280],[-16709,-12406],[-16566,-12370],[-16450,-12402],
  nearest(lakeshore,-16350,-12350)]);
 const gate=at(paddock,.58),fork=vector(-14100,-6130);
 add('enduro-acesso','Acesso ao parque','vicinal',7,[gate,[-14050,-5640],fork],{privateAccess:true});
 const mx=add('motocross-ida','Motocross · Costelas','trilha',5.6,[fork,[-13820,-6310],[-13500,-6250],[-13300,-6530],[-13450,-6760],[-13800,-6630],[-14060,-6840]]);
 add('motocross-volta','Motocross · Retorno','trilha',5.6,[mx.points.at(-1)!,[-14420,-6700],[-14300,-6360],fork]);
 const enduro=add('enduro-subida','Enduro · Subida da Pedra','trilha',4.1,[at(mx,.54),[-12650,-6680],[-12420,-7230],[-12880,-7540],[-13100,-7980],[-13600,-7810]]);
 add('enduro-descida','Enduro · Descida das Umburanas','trilha',4.1,[enduro.points.at(-1)!,[-14050,-7520],[-13900,-7190],[-14330,-7060],mx.points.at(-1)!]);
 const site=(name:string,feature:InteriorSite['feature'],kind:Place['kind'],x:number,z:number)=>{
  sites.push({name,feature,kind,x,z});
 };
 function turnout(route:Track,f:number,side:number,length:number,id:string,name:string,feature:InteriorSite['feature'],kind:Place['kind']){
  const index=Math.round(f*(route.points.length-1)),p=route.points[index],q=besideTrack(route,index,side*length);
  const a=q.angle,along=length*.23;
  const end=vector(q.x+Math.sin(a)*along,q.z+Math.cos(a)*along);
  add('acesso-'+id,'Acesso · '+name,feature==='camp'?'trilha':'vicinal',feature==='camp'?3.8:5.2,[p,[p.x+(end.x-p.x)*.5+Math.sin(a)*along,p.z+(end.z-p.z)*.5+Math.cos(a)*along],end],{privateAccess:true});
  site(name,feature,kind,end.x,end.z);
 }
 site('São Bento do Horizonte','square','village',grid[1][2].x+30,grid[1][2].z+30);
 turnout(rural,.30,1,92,'baixio','Zona Rural do Horizonte','hamlet','farm');
 turnout(orchard,.57,-1,124,'feijao','Sítio do Feijão','farm','farm');
 turnout(foothills,.36,-1,108,'angico','Fazenda Angico','farm','farm');
 turnout(rural,.74,1,78,'milho','Comunidade do Milho Verde','hamlet','farm');
 turnout(ridge,.58,1,58,'mirante','Serra das Águias','lookout','lookout');
 turnout(trail,.46,-1,46,'campina','Acampamento da Campina','camp','camp');
 turnout(ridge,.81,-1,44,'alto','Mirante do Alto da Pedra','lookout','lookout');
 const damEnd=nearest(east,dam.x+dam.halfLength+55,dam.z);
 add('acesso-barragem','Recanto da Barragem','vicinal',5.6,[damEnd,[damEnd.x+18,dam.z+23],[damEnd.x+32,dam.z+47]],{privateAccess:true});
 site('Barragem do Horizonte','dam','lookout',damEnd.x+32,dam.z+47);
 const angle=-2.65,r=shoreRadius(angle)+.019;
 const beach=vector(dam.x+1520*r*Math.cos(angle),-13170+1400*r*Math.sin(angle));
 const beachStart=nearest(lakeshore,beach.x,beach.z);
 add('acesso-praia','Descida da Prainha','vicinal',5.6,[beachStart,[beachStart.x+170,beachStart.z-30],beach],{privateAccess:true});
 site('Prainha das Caraíbas','beach','lookout',beach.x,beach.z);
 turnout(lakeshore,.74,1,105,'pescadores','Vila dos Pescadores','hamlet','farm');
 turnout(maintenance,.42,-1,42,'estacao','Ferrovia Abandonada','station','farm');
 turnout(maintenance,.75,1,66,'armazem','Armazém da Linha','station','farm');
 const paddockLot=vector(fork.x+82,fork.z+47);
 add('acesso-parque','Estacionamento do Parque','vicinal',6.2,[fork,[fork.x+34,fork.z+26],paddockLot],{privateAccess:true});
 site('Complexo Off-road','paddock','camp',paddockLot.x,paddockLot.z);
 const freight=sites.filter(p=>['square','farm','hamlet','station'].includes(p.feature));
 // Optional map discovery, outside the 40 named places used by the Cub reward.
 const forestSite:Place={name:'Pontilhão da Mata Fechada',kind:'lookout',x:footbridge.x,z:footbridge.z};
 return {roads,sites,freight,rail,junctions,rows,columns,forest,forestSite};
}
