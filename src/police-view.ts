import * as T from 'three';
import {loadTrafficCar} from './traffic-car';
import {deployed,type Checkpoint} from './police';
import type {Obstacle} from './obstacle';

const cube=new T.BoxGeometry();
const finishes=new Map<number,T.MeshStandardMaterial>();
function part(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:number){
 let finish=finishes.get(color);
 if(!finish){finish=new T.MeshStandardMaterial({color});finishes.set(color,finish)}
 const mesh=new T.Mesh(cube,finish);
 mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
}
const labels=new Map<string,T.MeshBasicMaterial>();
function label(parent:T.Group,text:string,x:number,y:number,z:number,yaw:number,width:number){
 if(typeof document==='undefined')return;
 let mat=labels.get(text);
 if(!mat){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#10213a';c.fillRect(0,0,512,128);c.fillStyle='#ffce54';c.fillRect(0,0,512,9);
  c.font='900 95px Arial';c.textAlign='center';c.fillText(text,256,103,480);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  mat=new T.MeshBasicMaterial({map});labels.set(text,mat);
 }
 const mesh=new T.Mesh(new T.PlaneGeometry(width,width/4),mat);
 mesh.position.set(x,y,z);mesh.rotation.y=yaw;parent.add(mesh);
}
export function patrolKit(){
 const group=new T.Group();
 part(group,0,1.19,-.12,1.06,.09,.24,0x101726);
 const lamps=[-1,1].map(side=>{
  label(group,'POLÍCIA',side*.845,.544,-.08,side*Math.PI/2,1.36);
  const m=new T.MeshBasicMaterial({color:side===1?0x287aff:0xff2132,toneMapped:false});
  const light=new T.Mesh(cube,m);light.scale.set(.49,.13,.22);light.position.set(side*.26,1.29,-.12);
  group.add(light);return m;
 });
 return {group,flash(clock:number,on:boolean){
  for(const [i,m] of lamps.entries())m.color.setHex(i?0x287aff:0xff2132).multiplyScalar(on&&Math.floor(clock/280)%2===i?3:.4);
 }};
}
function officer(group:T.Group){
 const uniform=0x1a2c42,skin=0xb87450;
 for(const side of [-1,1]){
  part(group,side*.14,.46,0,.19,.82,.21,uniform);
  part(group,side*.14,.09,.04,.2,.17,.32,0x141b23);
 }
 part(group,0,1.14,0,.48,.62,.29,uniform);
 part(group,0,1.19,0,.51,.46,.32,0xbbcf35);
 part(group,0,1.09,0,.52,.075,.33,0xe8f0dc);
 part(group,0,1.6,0,.27,.29,.26,skin);
 part(group,0,1.78,.04,.34,.12,.39,uniform);
 part(group,.32,1.18,0,.15,.56,.17,uniform);
 part(group,-.48,1.52,0,.16,.62,.17,uniform).rotation.z=.86;
 part(group,-.73,1.78,0,.16,.21,.12,skin);
 label(group,'PARE',-.73,1.91,.09,0,.69);
}
function checkpoint(){
 const group=new T.Group(),kit=patrolKit();group.add(kit.group);
 const agent=new T.Group();agent.position.set(1.53,0,-3.4);agent.rotation.y=Math.PI;officer(agent);group.add(agent);
 for(const sign of [-1,1]){
  for(let i=0;i<5;i++){
   const z=sign*(2.6+i*2);
   part(group,1.77,.05,z,.44,.1,.44,0x242c31);
   for(let n=0;n<5;n++)part(group,1.77,.16+n*.13,z,.33-n*.055,.13,.33-n*.055,n%2?0xffffff:0xff6616);
  }
  part(group,.4,.86,sign*6,.1,1.72,.1,0x515968);
  label(group,'BLITZ',.4,1.76,sign*6.07,sign<0?Math.PI:0,2.35);
 }
 const fallback=part(group,0,.65,0,1.7,1.1,3.9,0xf1f1e8);
 void loadTrafficCar().then(template=>{
  const car=template.create();car.body.material=template.paints[0];
  group.remove(fallback);group.add(car.model);
 }).catch(()=>{});
 return {group,kit};
}
export function policeView(scene:T.Scene,sites:Checkpoint[]){
 const models=new Map<number,ReturnType<typeof checkpoint>>();
 const hits:Obstacle[]=[];
 const panel=document.createElement('section');panel.className='police-stop';panel.hidden=true;
 const title=document.createElement('b'),message=document.createElement('div'),time=document.createElement('strong');
 panel.append(title,message,time);document.getElementById('hud')!.append(panel);
 return {hits,show(heading:string,detail:string,timer:string){
  panel.hidden=!heading;
  if(title.textContent!==heading)title.textContent=heading;
  if(message.textContent!==detail)message.textContent=detail;
  if(time.textContent!==timer)time.textContent=timer;
 },update(p:{x:number;z:number},day:number,clock:number,called?:number){
  hits.length=0;
  for(const site of sites){
   const near=Math.abs(p.x-site.x)<400&&Math.abs(p.z-site.z)<400&&deployed(site,day);
   let m=models.get(site.id);
   if(!near){if(m)m.group.visible=false;continue}
   if(!m){
    m=checkpoint();models.set(site.id,m);scene.add(m.group);
    m.group.position.set(site.x,site.y,site.z);m.group.rotation.y=site.angle;
   }
   m.group.visible=true;m.kit.flash(clock,called===site.id);
   hits.push({x:site.x,z:site.z,angle:site.angle,r:2.3,halfX:.9,halfZ:2,floor:site.y,roof:site.y+1.6});
  }
 }};
}
