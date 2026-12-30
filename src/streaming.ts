export const STREAMING_TUNING={radius:3,retainRadius:4,maxCached:100,budgetMs:2,maxSteps:48};
export type ChunkState='unloaded'|'loading'|'ready'|'active'|'unloading';
type Task={id:string;work:Generator<void,void,void>;priority:number};
// Each next() must be a small, bounded unit. The budget cannot preempt JavaScript.
export class WorkQueue{
 private tasks=new Map<string,Task>();
 private next?:Task;
 lastMs=0;maxStepMs=0;completed=0;
 get pending(){return this.tasks.size}
 has(id:string){return this.tasks.has(id)}
 add(id:string,work:Generator<void,void,void>,priority=0){
  if(this.tasks.has(id))return false;
  this.tasks.set(id,{id,work,priority});this.next=undefined;return true;
 }
 prioritize(id:string,priority:number){const task=this.tasks.get(id);if(task&&task.priority!==priority){task.priority=priority;this.next=undefined}}
 cancel(id:string){const task=this.tasks.get(id);if(!task)return;this.tasks.delete(id);if(this.next===task)this.next=undefined;task.work.return()}
 run(frameMs=16.7,budget=STREAMING_TUNING.budgetMs,limit=STREAMING_TUNING.maxSteps){
  const start=performance.now(),allowance=frameMs>25?Math.max(.35,budget*.35):budget;
  let steps=0;
  while(this.tasks.size&&steps++<limit){
   // A chunk yields many times without changing the order of the queue.
   if(!this.next)for(const task of this.tasks.values())if(!this.next||task.priority<this.next.priority)this.next=task;
   const selected=this.next!;
   const before=performance.now();
   try{if(selected.work.next().done){this.tasks.delete(selected.id);this.next=undefined;this.completed++}}
   catch(error){this.cancel(selected.id);throw error}
   this.maxStepMs=Math.max(this.maxStepMs,performance.now()-before);
   if(performance.now()-start>=allowance)break;
  }
  this.lastMs=performance.now()-start;
 }
 clear(){for(const id of this.tasks.keys())this.cancel(id)}
}
