export type AeroPostureMode='hold'|'toggle';

export class AeroPostureControl {
  private toggled=false;
  private toggleOverride=false;
  private commandHeld=false;
  private brakeLockout=false;
  private releasedAfterLockout=false;

  update(mode:AeroPostureMode,commandInput:number,requestedInput:number,cancelAtLowSpeed:boolean,available=true){
    const held=commandInput>0,pressed=held&&!this.commandHeld;
    if(this.brakeLockout){
      if(!held)this.releasedAfterLockout=true;
      else if(pressed&&this.releasedAfterLockout){
        this.brakeLockout=false;
        this.releasedAfterLockout=false;
      }
    }
    if(!available){
      this.cancel(held);
      this.commandHeld=held;
      return {bodyInput:Math.min(commandInput,0),tucked:false};
    }
    if(mode==='toggle'&&pressed&&!this.brakeLockout&&!cancelAtLowSpeed){
      this.toggleOverride=true;
      this.toggled=!this.toggled;
    }
    const toggledInput=commandInput<0?commandInput:this.toggled?1:0;
    const candidate=mode==='toggle'&&this.toggleOverride
      ?(this.toggled?1:0)
      :requestedInput;
    const tucked=candidate>0;
    if(cancelAtLowSpeed&&tucked){
      this.toggled=false;
      this.toggleOverride=true;
      this.brakeLockout=true;
      this.releasedAfterLockout=false;
    }
    let bodyInput=mode==='toggle'&&this.toggleOverride
      ?toggledInput
      :requestedInput;
    if((cancelAtLowSpeed&&tucked)||(this.brakeLockout&&bodyInput>0))bodyInput=0;
    this.commandHeld=held;
    return {bodyInput,tucked};
  }

  cancel(commandHeld=this.commandHeld){
    this.toggled=false;
    this.toggleOverride=true;
    this.brakeLockout=commandHeld;
    this.releasedAfterLockout=false;
  }

  reset(){
    this.toggled=false;
    this.toggleOverride=false;
    this.commandHeld=false;
    this.brakeLockout=false;
    this.releasedAfterLockout=false;
  }
}
