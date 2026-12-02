import * as T from 'three';
type Car = [number,number,number,number,number,number,number,number];
type Frame = {at:number;cars:Car[]};

export class TrafficView {
 private pool:T.Group[]=[];
 private frames:Frame[]=[];
 private shapes:T.BufferGeometry[]=[];
 private paints:T.Material[]=[];
 constructor(private scene:T.Scene){}
 private prepare(){
  const box=new T.BoxGeometry(),wheel=new T.CylinderGeometry(.32,.32,.2,8);
  wheel.rotateZ(Math.PI/2);
  this.shapes.push(box,wheel);
  const paint=(color:number)=>new T.MeshStandardMaterial({color,roughness:.85});
  const bodies=[paint(0x9d4335),paint(0x56748b),paint(0xd4bd86)],glass=paint(0x354854),rubber=paint(0x282727);
  this.paints.push(...bodies,glass,rubber);
  for(let i=0;i<10;i++){
   const group=new T.Group();
   const body=new T.Mesh(box,bodies[0]);body.scale.set(1.75,.66,3.95);body.position.y=.65;group.add(body);
   const cabin=new T.Mesh(box,glass);cabin.scale.set(1.45,.57,2.15);cabin.position.set(0,1.25,-.15);group.add(cabin);
   for(const side of [-1,1])for(const axle of [-1,1]){
    const tyre=new T.Mesh(wheel,rubber);tyre.position.set(side*.84,.32,axle*1.24);group.add(tyre);
   }
   group.visible=false;this.pool.push(group);this.scene.add(group);
  }
 }
 receive(packet:{at?:unknown;cars?:unknown}){
  if(typeof packet.at!=='number'||!Number.isFinite(packet.at)||!Array.isArray(packet.cars)||packet.cars.length>10)return;
  const cars=packet.cars;
  if(!cars.every(c=>Array.isArray(c)&&c.length===8&&c.every(Number.isFinite)&&Number.isSafeInteger(c[0])&&c[0]>0&&Number.isInteger(c[1])&&c[1]>=0&&c[1]<3))return;
  if(new Set(cars.map(c=>c[0])).size!==cars.length)return;
  if(this.frames.length&&packet.at<=this.frames[this.frames.length-1].at)return;
  if(!this.pool.length)this.prepare();
  this.frames.push({at:packet.at,cars});if(this.frames.length>4)this.frames.shift();
 }
 render(clock:number,eye:T.Vector3){
  if(!this.frames.length)return;
  const time=clock-120;
  while(this.frames.length>2&&this.frames[1].at<=time)this.frames.shift();
  const a=this.frames[0],b=this.frames[1]??a;
  const t=T.MathUtils.clamp((time-a.at)/Math.max(1,b.at-a.at),0,1);
  this.pool.forEach((group,i)=>{
   const car=b.cars[i];group.visible=!!car&&Math.hypot(car[2]-eye.x,car[4]-eye.z)<650;
   if(!group.visible)return;
   const old=a.cars.find(c=>c[0]===car[0])??car;
   group.position.set(T.MathUtils.lerp(old[2],car[2],t),T.MathUtils.lerp(old[3],car[3],t),T.MathUtils.lerp(old[4],car[4],t));
   const delta=car[5]-old[5];
   group.rotation.set(T.MathUtils.lerp(old[6],car[6],t),old[5]+Math.atan2(Math.sin(delta),Math.cos(delta))*t,0,'YXZ');
   if(group.userData.variant!==car[1]){
    group.userData.variant=car[1];
    const body=group.children[0] as T.Mesh,cabin=group.children[1];
    body.material=this.paints[car[1]];
    // Sedan, compact hatch and estate share their chassis and wheels.
    cabin.scale.set(1.45,[.54,.65,.60][car[1]],[2.15,1.73,2.65][car[1]]);
    cabin.position.set(0,1.19,[-.15,-.36,-.32][car[1]]);
   }
  });
 }
 clear(){
  for(const group of this.pool)this.scene.remove(group);
  for(const asset of [...this.shapes,...this.paints])asset.dispose();
  this.pool=[];this.frames=[];this.shapes=[];this.paints=[];
 }
}
