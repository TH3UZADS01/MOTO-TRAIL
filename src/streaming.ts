export const STREAMING_TUNING={radius:3,retainRadius:4,maxCached:100,budgetMs:2,maxSteps:48};
export type ChunkState='unloaded'|'loading'|'ready'|'active'|'unloading';
type Task={work:Generator<void,void,void>;priority:number};
// Each next() must be a small, bounded unit. The budget cannot preempt JavaScript.
export class WorkQueue{
 private tasks=new Map<string,Task>();
 lastMs=0;maxStepMs=0;completed=0;
 get pending(){return this.tasks.size}
 has(id:string){return this.tasks.has(id)}
 add(id:string,work:Generator<void,void,void>,priority=0){
  if(this.tasks.has(id))return false;
  this.tasks.set(id,{work,priority});return true;
 }
 prioritize(id:string,priority:number){const task=this.tasks.get(id);if(task)task.priority=priority}
 cancel(id:string){const task=this.tasks.get(id);if(!task)return;this.tasks.delete(id);task.work.return()}
 run(frameMs=16.7,budget=STREAMING_TUNING.budgetMs,limit=STREAMING_TUNING.maxSteps){
  const start=performance.now(),allowance=frameMs>25?Math.max(.35,budget*.35):budget;
  let steps=0;
  while(this.tasks.size&&steps++<limit){
   let id='',selected:Task|undefined;
   for(const [key,task] of this.tasks)if(!selected||task.priority<selected.priority){id=key;selected=task}
   const before=performance.now();
   try{if(selected!.work.next().done){this.tasks.delete(id);this.completed++}}
   catch(error){this.cancel(id);throw error}
   this.maxStepMs=Math.max(this.maxStepMs,performance.now()-before);
   if(performance.now()-start>=allowance)break;
  }
  this.lastMs=performance.now()-start;
 }
 clear(){for(const id of this.tasks.keys())this.cancel(id)}
}
