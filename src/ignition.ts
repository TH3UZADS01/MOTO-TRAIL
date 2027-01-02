const smooth=(x:number)=>{
 const t=Math.min(1,Math.max(0,x));
 return t*t*(3-2*t);
};

export class Ignition {
 inserted=false;
 private elapsed=0;
 private down=false;
 private tapAllowed=false;
 // Capture keyboard and touch presses that start and finish between frames.
 begin(){
  if(this.down||this.blocked)return;
  this.down=true;
  this.elapsed=0;
  this.tapAllowed=!this.moving;
  if(this.moving&&!this.inserting)this.blocked=true;
 }
 private blocked=false;
 private motion=0;
 private inserting=false;
 reach=0;
 turn=0;
 lift=0;
 press=0;
 // The driver starts reaching during the hold threshold, before cranking.
 get keyReach(){return Math.max(this.reach,this.press,this.down&&this.inserted&&!this.moving&&!this.blocked&&!this.engineOn?smooth(this.elapsed/.25):0)}
 private engineOn=false;
 get moving(){return this.motion>0}
 get visible(){return this.inserted||this.moving&&this.reach>.2}

 cancel(held=this.down){
  this.blocked=held;
  this.down=false;
  this.elapsed=this.motion=this.reach=this.lift=this.press=0;
  this.turn=Number(this.inserted);
 }

 update(dt:number,held:boolean,running:boolean){
  this.engineOn=running;
  let changed=false,missing=false;
  if(running&&!this.moving)this.inserted=true;
  const continuing=this.down;
  if(held)this.begin();
  if(held&&!this.blocked){
   if(continuing)this.elapsed+=dt;
   missing=!this.inserted&&!this.moving&&this.elapsed>=.25&&this.elapsed-dt<.25;
  }
  if(!held&&this.down&&this.tapAllowed&&!this.blocked&&this.elapsed<.25&&!this.moving){
   this.inserting=!this.inserted;
   this.motion=1.45;
  }
  if(!held)this.blocked=false;
  this.down=held;
  if(this.moving){
   this.motion=Math.max(0,this.motion-dt);
   const t=1.45-this.motion;
   const phase=this.inserting?t:1.45-t;
   this.reach=smooth(phase/.56)*smooth((1.45-phase)/.52);
   this.lift=.085*(1-smooth((phase-.42)/.24));
   this.turn=smooth((phase-.66)/.26);
   if(t>=.77&&this.inserted!==this.inserting){
    this.inserted=this.inserting;
    changed=true;
   }
  }else this.turn=Number(this.inserted);
  const crank=held&&!this.blocked&&this.inserted&&!this.moving&&!running&&this.elapsed>=.25;
  this.press=Math.min(1,Math.max(0,this.press+dt*(crank?12:-7)));
  return {crank,changed,missing};
 }
}
