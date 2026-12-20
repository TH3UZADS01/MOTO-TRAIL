import * as T from 'three';
import {createBike} from './vehicle-models';
import {createRider,type RiderRig} from './rider';
import {applyBikeColor} from './paint';
import {ground,nearestRoute} from './terrain';
import {stations,viewpoints} from './map-layout';
import {distance,type Site} from './career';
import type {Sunday} from './sunday';
import type {Checkpoint} from './police';
import {schoolDoor} from './driving-school';

export function forecourt(index:number,right:number,back:number,name:string){
 const station=stations[index],n=nearestRoute(station.x,station.z);
 const angle=Math.atan2(station.x-n.x,station.z-n.z);
 return {name,x:station.x+Math.cos(angle)*right+Math.sin(angle)*back,
  z:station.z-Math.sin(angle)*right+Math.cos(angle)*back,angle};
}
export function destinations(checks:Checkpoint[]){
 const workshop=forecourt(0,13,2,'Seu Firmino · Posto do Ipê');
 const part=forecourt(1,13,2,'Zé da Peça · Posto Aurora');
 const coffee=forecourt(1,10,-5,'Café · Posto Aurora');
 const post=[...checks].sort((a,b)=>distance(a,schoolDoor)-distance(b,schoolDoor))[0];
 const officer={name:'Policial · Fiscalização',x:post.x+6*Math.sin(post.angle),z:post.z+6*Math.cos(post.angle)};
 const v=viewpoints[0],r=nearestRoute(v.x,v.z);
 const lookout={name:v.name,x:v.x+(r.x-v.x)*.36,z:v.z+(r.z-v.z)*.36};
 return {workshop,part,coffee,officer,lookout,register:schoolDoor};
}
export type Places=ReturnType<typeof destinations>;
export function destination(p:Places,step:number){
 if(step===2)return p.part;
 if(step===5)return p.register;
 if(step===6)return p.officer;
 if(step===11)return p.coffee;
 if(step>=13&&step<16)return p.lookout;
 return p.workshop;
}

// Local scenery only. Never registered as a player's vehicle or a network peer.
export class SundayWorld{
 pop?:ReturnType<typeof createBike>;
 private visitor?:RiderRig;
 private marker=new T.Mesh(new T.OctahedronGeometry(.19),new T.MeshBasicMaterial({color:0xffbd59}));
 private last='';
 constructor(private scene:T.Scene,readonly places:Places){
  this.marker.visible=false;scene.add(this.marker);
 }
 draw(s:Sunday|undefined,player:{x:number;z:number},goal:Site,heading:number,speed:number,dt:number,lean=0){
  const step=s?.step??0,away=step>=10&&step<16;
  const where=away?goal:this.places.workshop;
  const visible=!(away&&s?.paused)&&distance(where,player)<155;
  const visitor=(step===2||step===6)&&!s?.paused&&distance(goal,player)<100;
  this.marker.visible=!!s&&!s.paused&&step<16&&distance(goal,player)<190;
  if(this.marker.visible)this.marker.position.set(goal.x,ground(goal.x,goal.z)+2.55+.09*Math.sin(performance.now()*.003),goal.z);
  if(this.visitor)this.visitor.root.visible=visitor;
  if(visitor){
   if(!this.visitor){
    this.visitor=createRider(new T.Group());this.scene.add(this.visitor.root);
   }
   if(this.visitor.root.name!==goal.name){
    const rig=this.visitor;rig.root.name=goal.name;
    rig.setOutfit({top:'casual'},{top:step===2?0x9c421f:0x243652,pants:0x272b38,shell:step===2?0xf1b638:0x222b39});
    rig.update(0,0,1);rig.onFoot(goal.x,ground(goal.x,goal.z),goal.z,step===2?this.places.part.angle-Math.PI/2:0,1,1,0,0,0,ground);
   }
  }
  if(this.pop)this.pop.root.visible=visible;
  if(!visible){this.last='';return}
  if(!this.pop){
   this.pop=createBike('pop','FIR7M72');
   this.pop.root.traverse(o=>{if(o instanceof T.Light)o.visible=false});
   this.pop.cargo.visible=false;this.pop.pet.setUnlocked(false);
   this.pop.riderRig.setOutfit({top:'casual',pants:'casual'},{top:0xc79552,pants:0x38516a,shell:0xe7e0cf},2);
   this.scene.add(this.pop.root);
  }
  const b=this.pop,key=step+':'+s?.paint,changing=this.last!==key;
  if(!changing&&step!==10&&step!==12)return;
  if(changing){
   applyBikeColor(b,s?.paint??'#86463c');b.dirt.value=s?.paint?0:.76;
   this.last=key;
  }
  const yaw=away?heading:this.places.workshop.angle;
  b.root.position.set(where.x,ground(where.x,where.z),where.z);
  b.root.rotation.set(0,yaw,lean,'YXZ');
  b.riderRig.update(speed,0,changing?1:dt,false,0,0,false,0,lean);
  if(step>=9&&step<=12)b.roll(speed*dt,false,speed*dt);
  else{
   const x=where.x-.98*Math.cos(yaw),z=where.z+.98*Math.sin(yaw);
   b.riderRig.onFoot(x,ground(x,z),z,yaw-Math.PI/2,1,1,0,0,0,ground);
  }
 }
}
