import {clamp} from './body-control';
import {surfaces,type ContactSurface} from './traction';

const skidAngle={asfalto:.20,paralelepipedo:.18,cascalho:.26,terra:.33,areia:.18,lama:.30,grama:.26};

export class Drift {
 active=false;
 slip=0;
 private rate=0;
 reset(){this.active=false;this.slip=0;this.rate=0}

 update(dt:number,held:boolean,speed:number,steer:number,surface:ContactSurface,grip:number,load:number,powerSlip=0){
  if(speed<=.15){this.reset();return}
  this.active=held;
  const traction=clamp(grip*load,.5,1.5);
  const pace=clamp((speed*3.6-8)/24,0,1);
  const target=held?clamp(steer*pace*skidAngle[surface]/traction,-.36,.36):powerSlip;
  // Critically damped rotation of the rear about the front tyre.
  const response=held||powerSlip!==0?9.5:7.5+.32*surfaces[surface].recovery*traction;
  // On release, keep only the rotation that can settle to zero without
  // opening farther or overshooting after a countersteer.
  if(!held&&!powerSlip){
   const limit=-response*this.slip;
   this.rate=clamp(this.rate,Math.min(0,limit),Math.max(0,limit));
  }
  const error=this.slip-target,impulse=this.rate+response*error,decay=Math.exp(-response*dt);
  this.slip=target+(error+impulse*dt)*decay;
  this.rate=(this.rate-response*impulse*dt)*decay;
  if(!held&&Math.abs(this.slip)<1e-6&&Math.abs(this.rate)<1e-5)this.reset();
 }

 // The front tyre sets the course. Rear slip rotates the chassis relative
 // to it. Feed some angle back into the curve as the rear regains grip,
 // without pulling against a countersteer or turning a straight exit.
 chassisTurn(courseTurn:number,previousSlip:number){
  const change=this.slip-previousSlip;
  const recovering=change*previousSlip<0&&courseTurn*previousSlip>0;
  const follow=recovering?Math.sign(courseTurn)*Math.min(.40*Math.abs(change),.35*Math.abs(courseTurn)):0;
  return courseTurn+change+follow;
 }
}
