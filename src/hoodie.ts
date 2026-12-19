import {Color,MathUtils,ShapeUtils,Vector2} from 'three';
import {surface} from './female-rider';

type Point=[number,number,number];

// Coordinates in millimetres. Split long edges to follow the rounded chest.
function chestPrint(g:ReturnType<typeof surface>){
 function print(path:number[][],ink:number,depth:number){
  const points=path.map(([x,y])=>new Vector2(x,y));
  const project=({x,y}:Vector2):Point=>[x/1000,y/1000,
   (.151-.00008*Math.abs(90-y))*Math.sqrt(1-(x/(188+.18*y))**2)+depth];
  function face(a:Vector2,b:Vector2,c:Vector2){
   const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
   if(Math.max(ab,bc,ca)<400){
    g.triangle(project(a),project(b),project(c),ink);
    return;
   }
   if(bc>ab&&bc>=ca)[a,b,c]=[b,c,a];
   else if(ca>ab)[a,b,c]=[c,a,b];
   const mid=a.clone().lerp(b,.5);
   face(a,mid,c);face(mid,b,c);
  }
  for(const [a,b,c] of ShapeUtils.triangulateShape(points,[]))face(points[a],points[b],points[c]);
 }
 const gold=0xffcc00,red=0xe71b36;
 print(Array.from({length:28},(_,i)=>{
  const a=i*Math.PI/14;
  return [46*Math.cos(a),48+46*Math.sin(a)];
 }),gold,.004);
 const bull=[[3,31],[9,45],[8,53],[16,51],[23,63],[39,70],[58,63],[86,59],
  [102,53],[111,63],[103,74],[115,70],[117,62],[105,48],[115,32],
  [131,22],[128,17],[107,23],[91,38],[81,29],[90,20],[84,17],[69,26],
  [67,37],[47,35],[55,26],[49,19],[34,20],[31,24],[42,28],[32,36],
  [21,29],[25,41],[13,28],[7,26]];
 for(const sign of [-1,1]){
  print(bull.map(([x,y])=>[sign*x,y]),red,.008);
  print([[sign*14,40],[sign*20,42],[sign*16,38]],0xffffff,.009);
 }
 print([[69,153],[120,153],[114,122],[94,108],[75,122]],0xf6f5ec,.008);
 print([[76,147],[113,147],[110,138],[79,138]],red,.01);
 print([[84,130],[94,137],[104,130],[94,118]],gold,.011);
}

export function hoodie(piece:'torso'|'upperArm'|'forearm'|'hood',base:number,trim:number,redbull=false,fitted=false){
 const g=surface(),rib=new Color(base).multiplyScalar(.58).getHex();
 if(piece==='hood'){
  // The lip rolls inward to form a lined hollow. Pivot at the collar.
  g.loft([[-.219,.025,-.157,-.122],[-.188,.092,-.178,-.067],
   [-.116,.149,-.186,-.012],[-.047,.173,-.164,.029],
   [-.014,.166,-.149,.036],[.001,.153,-.133,.03],
   [-.009,.137,-.119,.014],[-.083,.102,-.132,-.037],
   [-.162,.026,-.138,-.102]],28,
   (band,s)=>band>=6?rib:redbull?(band===5?trim:base):s>=11?base:trim,
   (p,row,a)=>{
    p[1]-=.024*Math.cos(a)**2*Math.sin(row*Math.PI/8);
    p[2]+=.008*Math.sin(5*a+.4*row);
   });
 }else if(piece!=='torso'){
  const upper=piece==='upperArm';
  g.loft(upper?[[-.66,.53,-.55,.55],[-.56,1.19,-1.18,1.18],
   [-.38,1.38,-1.37,1.37],[.22,1.22,-1.22,1.22],[.41,1.29,-1.29,1.29],
   [.56,1.06,-1.06,1.06]]:[[-.58,1.08,-1.08,1.08],[-.4,1.28,-1.28,1.28],
   [.17,1.12,-1.12,1.12],[.29,1.17,-1.17,1.17],[.34,.88,-.88,.88],
   [.5,.82,-.82,.82]],16,(b,s)=>{
    if(!upper&&b===4)return redbull?trim:rib;
    if(redbull)return base;
    return (upper&&b<2)||(s>=2&&s<=6)?trim:base;
   });
 }else{
  const panels:Parameters<typeof g.loft>[0]=[[-.282,.176,-.145,.149],[-.231,.175,-.146,.148],
   [-.217,.189,-.151,.151],[-.185,.192,-.14,.145],
   [-.053,.185,-.135,.146],[-.034,.186,-.135,.147],[-.023,.187,-.135,.148],
   [-.01,.188,-.135,.149],[.104,.208,-.137,.152],[.159,.214,-.127,.142],
   [.196,.183,-.109,.116],[.217,.117,-.092,.098],[.24,.093,-.081,.084]];
  if(fitted)panels.splice(8,0,[.017,.193,-.136,.15],[.05,.199,-.136,.151],[.077,.203,-.137,.151]);
  g.loft(panels,32,
   (b,s)=>{
    if(fitted&&b>7)b=Math.max(7,b-3);
    if(redbull)return b===0||b===11?trim:base;
    if(!b)return rib;
    const panel=s>=(b>=9?5:4)&&s<=11;
    return panel&&(b===2||b===3||b===5||b===9||b===10)?trim:base;
   },(p,row,a)=>{
    if(row>=4&&row<=7)p[1]+=.108*Math.sin(a)**6;
    if(row===2||row===3)p[2]+=.005*Math.sin(7*a+row);
   });

  // Keep the details in the same vertex-coloured mesh as the jacket.
  function stripe(points:Point[],width:number,color:number){
   for(let i=1;i<points.length;i++){
    const [x,y,z]=points[i-1],[u,v,w]=points[i];
    if(fitted&&Math.hypot(u-x,v-y)>.022){
     // Follow the convex front panel instead of cutting across it.
     const mid:Point=[(x+u)/2,(y+v)/2,(z+w)/2+.48*(u-x)**2];
     stripe([points[i-1],mid,points[i]],width,color);
     continue;
    }
    const k=width/(2*Math.hypot(u-x,v-y)),dx=(y-v)*k,dy=(u-x)*k;
    const a:Point=[x-dx,y-dy,z],b:Point=[u-dx,v-dy,w],
     c:Point=[u+dx,v+dy,w],d:Point=[x+dx,y+dy,z];
    g.triangle(a,b,c,color);g.triangle(a,c,d,color);
   }
  }
  if(redbull){
   g.loft([[-.223,.128,.073,.155],[-.206,.148,.072,.166],
    [-.175,.144,.072,.17],[-.09,.106,.085,.165],[-.062,.1,.094,.16],
    [-.056,.098,.094,.156]],24,b=>b===4?trim:base);
   chestPrint(g);
  }
  for(const sign of [-1,1]){
   if(redbull){
    stripe([[sign*.02,.232,.096],[sign*.03,.165,.146],[sign*.033,.109,.16],
     [sign*.041,.039,.167]],.008,trim);
    continue;
   }
   const x=sign*.061;
   g.loft([[-.224,.051,.081,.148,x],[-.207,.065,.08,.156,x],
    [-.166,.063,.08,.158,x],[-.086,.039,.095,.154,sign*.042],
    [-.081,.037,.095,.15,sign*.042]],16,b=>b===3?rib:base);
   stripe([[sign*.03,.215,.099],[sign*.035,.164,.149],[sign*.041,.077,.163],
    [sign*.044,.018,.166]],.007,0x55545a);
   stripe([[sign*.044,.019,.166],[sign*.045,-.005,.167]],.006,0xc3283b);
  }
  if(!redbull){
  const zip:Point[]=[[0,-.282,.152],[0,-.231,.151],[0,-.215,.154],
   [0,-.08,.151],[0,.101,.155],[0,.16,.146],[0,.197,.119],[0,.239,.088]];
  stripe(zip,.013,0x101014);
  stripe(zip.map(([x,y,z])=>[x,y,z+.001]),.003,0x58565b);
  const emblem:Point[]=[[-.093,.071,.14],[-.024,.105,.155],[-.014,.137,.151],
   [.008,.113,.154],[.099,.143,.133],[.022,.099,.155],[.03,.073,.155],
   [-.008,.085,.156],[-.061,.062,.15],[-.093,.071,.14]];
  stripe(emblem.map(([x,y,z])=>[x,y,z+(fitted?.004:0)]),.007,trim);
  }
 }
 const result=g.geometry();
 if(fitted&&piece==='torso'){
  // Shape the cloth, print, zip and cords together, keeping the fabric loose at the hem.
  const pos=result.getAttribute('position');
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   const waist=MathUtils.smoothstep(y,-.27,-.09)*(1-MathUtils.smoothstep(y,-.09,.145));
   const chest=MathUtils.smoothstep(y,-.055,.05)*(1-MathUtils.smoothstep(y,.05,.159));
   const front=MathUtils.smoothstep(z,0,.123);
   pos.setXYZ(i,x*(1-.12*waist),y,z*(1-.05*waist)+front*chest*(.032+.008*Math.sin(Math.abs(x)*22)));
  }
  result.computeVertexNormals();
 }
 result.name=(redbull?'Red Bull ':'Moletom ')+piece;
 return result;
}
