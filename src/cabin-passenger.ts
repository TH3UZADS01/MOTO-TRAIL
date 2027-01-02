import {Vector3} from 'three';
import type {createBike} from './vehicle-models';

type Vehicle=ReturnType<typeof createBike>;
type Walker={x:number;y:number;z:number};

// The server owns the seat. Keep the previous truck only while animating an exit.
export class CabinPassenger {
 driver?:string;
 private progress=1;
 private path:Vector3[]=[];
 private point=new Vector3();
 private phase=0;
 private lastTruckPosition=new Vector3();
 private scratch=new Vector3();

 private approach(host:Vehicle,walker:Walker){
  this.path=[];
  this.phase=0;
  const p=host.root.worldToLocal(this.point.copy(walker));
  // A spectator joining an existing ride should see the passenger seated.
  if(Math.hypot(p.x,p.z)>3.2||(Math.abs(p.x)<.9&&Math.abs(p.z)<1)){
   this.progress=0;return;
  }
  this.progress=1;
  if(p.x>0){
   // Walk around the nose or the tail instead of crossing the cab.
   const z=p.z<0?-2.95:2.6;
   if(Math.abs(p.z)<2.45)this.path.push(new Vector3(1.28,0,z));
   this.path.push(new Vector3(-1.26,0,z));
  }
  this.path.push(new Vector3(-1.26,0,-.38));
 }

 pose(dt:number,rig:Vehicle['riderRig'],driver:string|undefined,host:Vehicle|undefined,
      walker:Walker|undefined,firstPerson=false){
  if(!host?.pickup||!walker||(!driver&&!this.driver)){
   this.driver=undefined;
   return false;
  }
  if(driver&&driver!==this.driver){
   this.driver=driver;
   this.lastTruckPosition.copy(host.root.position);
   this.approach(host,walker);
  }
  const moved=host.root.position.distanceTo(this.lastTruckPosition);
  this.lastTruckPosition.copy(host.root.position);
  if(!driver){
   this.path=[];
   this.progress=Math.min(1,this.progress+dt/2.15);
   // Release immediately when the truck drives away or the passenger respawns.
   if(this.progress>=1||moved>dt*1.5||Math.hypot(walker.x-host.root.position.x,walker.z-host.root.position.z)>2.5){
    this.driver=undefined;return false;
   }
  }else if(moved>dt*1.5){
   this.path=[];
   this.progress=Math.max(0,this.progress-dt*3);
  }else if(!this.path.length)this.progress=Math.max(0,this.progress-dt/2.15);

  rig.onPassenger(host.passengerSeat,firstPerson);
  const heading=host.root.rotation.y;
  if(this.path.length){
   const goal=this.path[0],distance=this.point.distanceTo(goal);
   const stride=Math.min(distance,dt*3.1);
   const facing=heading+Math.atan2(goal.x-this.point.x,goal.z-this.point.z);
   if(distance>0)this.point.lerp(goal,stride/distance);
   this.phase+=stride*5;
   if(distance<=stride)this.path.shift();
   const pos=host.root.localToWorld(this.scratch.copy(this.point));
   rig.onFoot(pos.x,pos.y,pos.z,this.path.length?facing:heading,1,-1,this.phase,
    this.path.length?Math.min(1,distance*4):0,0);
  }else if(this.progress>0){
   const pos=host.root.position;
   rig.carEntry(this.progress,-1,host.pickup.doors[1].hinge,pos.x,pos.y,pos.z,heading,host.passengerSeat.position.x);
  }
  return true;
 }
}
