export type AeroPostureMode='hold'|'toggle';

export function manualPosture(mode:AeroPostureMode,input:number){
  return mode==='toggle'&&input>=0&&input<1?0:input;
}

export class AeroPostureControl {
  private toggled=false;
  private toggleOverride=false;
  private commandHeld=false;
  private brakeLockout=false;
  private releasedAfterLockout=false;

  update(mode:AeroPostureMode,commandInput:number,requestedInput:number,cancelAtLowSpeed:boolean,available=true){
    // In toggle mode a full push counts once, even if the stick jitters
    // near the stop. Rearm only when it returns to neutral or behind it.
    const held=commandInput>0&&(this.commandHeld||manualPosture(mode,commandInput)>0);
    const pressed=held&&!this.commandHeld;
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
