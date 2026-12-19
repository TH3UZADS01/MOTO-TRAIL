import type {BufferGeometry} from 'three';

// Only explicitly walkable surfaces belong here. Roofs, awnings and furniture
// can share the same XZ footprint and must never lift a rider.
type Sample=(x:number,z:number)=>number;
const cell=(v:number)=>Math.floor(v/8);
const key=(i:number,j:number)=>i*16384+j;

export class FloorIndex {
 private cells=new Map<number,Sample[]>();
 clear(){this.cells.clear()}
 private insert(x0:number,z0:number,x1:number,z1:number,sample:Sample){
  for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
   const k=key(i,j),list=this.cells.get(k);
   if(list)list.push(sample);else this.cells.set(k,[sample]);
  }
 }
 slab(x:number,top:number,z:number,width:number,depth:number,yaw=0){
  const c=Math.cos(yaw),s=Math.sin(yaw),w=width/2,d=depth/2;
  const ex=Math.abs(c)*w+Math.abs(s)*d,ez=Math.abs(s)*w+Math.abs(c)*d;
  this.insert(x-ex,z-ez,x+ex,z+ez,(px,pz)=>{
   const dx=px-x,dz=pz-z;
   return Math.abs(c*dx-s*dz)<=w&&Math.abs(s*dx+c*dz)<=d?top:-Infinity;
  });
 }
 // Sloped pads use the rendered triangles, in world coordinates.
 mesh(g:BufferGeometry){
  const p=g.attributes.position,index=g.index!;
  for(let i=0;i<index.count;i+=3){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
   const x=p.getX(a),y=p.getY(a),z=p.getZ(a);
   const bx=p.getX(b)-x,bz=p.getZ(b)-z,cx=p.getX(c)-x,cz=p.getZ(c)-z;
   const by=p.getY(b)-y,cy=p.getY(c)-y,det=bx*cz-bz*cx;
   if(Math.abs(det)<1e-9)continue;
   this.insert(x+Math.min(0,bx,cx),z+Math.min(0,bz,cz),x+Math.max(0,bx,cx),z+Math.max(0,bz,cz),(px,pz)=>{
    const u=((px-x)*cz-(pz-z)*cx)/det,v=(bx*(pz-z)-bz*(px-x))/det;
    return u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001?y+u*by+v*cy:-Infinity;
   });
  }
 }
 at(x:number,z:number,base:number){
  const list=this.cells.get(key(cell(x),cell(z)));
  if(list)for(const sample of list)base=Math.max(base,sample(x,z));
  return base;
 }
}
export const floors=new FloorIndex();
