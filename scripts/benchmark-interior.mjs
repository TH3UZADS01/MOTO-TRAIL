// Compare two production builds with the same saved position and fresh browser profiles.
import {spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {basename,dirname,extname,join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const [directory,output]=process.argv.slice(2);
if(!directory||!output)throw Error('Use node scripts/benchmark-interior.mjs dist resultado.json [--check-map]');
const tour=process.argv.find(a=>a==='--tour'||a.startsWith('--tour='));
const selected=tour?.split('=')[1]?.split(',').map(Number);
const shots=[['São Bento',-17789,-8198,Math.PI/2],['Barragem',-13500,-11950,-1.2]];
// Optional visual inspection of the six regions. Use node --import tsx for
// these surveyed positions. Keep it separate from the matched FPS samples.
if(tour){
 const {interior}=await import('../src/map-layout.ts');
 function approach(name,id,index){
  const {points}=interior.roads.find(t=>t.id===id);
  const p=points.at(index),q=points.at(index+3);
  return [name,p.x,p.z,Math.atan2(q.x-p.x,q.z-p.z)];
 }
 const plaza=interior.sites[0];
 shots.splice(0,2,['São Bento',plaza.x-43,plaza.z,Math.PI/2],
  approach('Zona rural','acesso-baixio',-6),approach('Serra das Águias','aguias-serra',-1280),
  approach('Ferrovia','acesso-estacao',-6),approach('Motocross','motocross-ida',-99),
  ['Barragem',-13552,-11950,1.91]);
}
const root=resolve(directory);
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 const path=resolve(root,'.'+(new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html')));
 try{
  if(!path.startsWith(root+sep)||!(await stat(path)).isFile())throw Error();
  res.setHeader('Content-Type',types[extname(path)]??'application/octet-stream');
  createReadStream(path).on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(join(tmpdir(),'mototrail-fps-'));
const chrome=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless=new','--use-angle='+(process.env.MOTO_BENCH_ANGLE??'swiftshader'),'--enable-unsafe-swiftshader','--remote-debugging-port=0',
 '--disable-background-networking','--no-first-run','--user-data-dir='+profile,'about:blank'
],{windowsHide:true,stdio:'ignore'});
let socket;
try{
 let port;
 for(let i=0;i<120&&!port;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{await delay(250)}}
 const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>socket.onopen=r);
 let seq=0;const pending=new Map();
 socket.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id){pending.get(msg.id)(msg);pending.delete(msg.id)}};
 const send=(method,params={})=>new Promise(r=>{pending.set(++seq,r);socket.send(JSON.stringify({id:seq,method,params}))});
 const evaluate=async(expression)=>{
  const answer=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(answer.result?.exceptionDetails)throw Error(JSON.stringify(answer.result.exceptionDetails));
  return answer.result?.result?.value;
 };
 await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:tour?1280:800,height:tour?720:450,deviceScaleFactor:1,mobile:false});
 const result=[];
 for(const [index,[name,x,z,heading]] of shots.entries()){
  if(selected&&!selected.includes(index+1))continue;
  const save={id:'pop',bx:x,bz:z,bh:heading,x,z,side:1,walking:false};
  const settings=tour?{quality:'medio',adaptiveQuality:false,rearMirror:false,thirdPersonFov:61,cameraTilt:9}
   :{quality:'baixo',adaptiveQuality:false};
  const known=process.argv.includes('--check-map')
    ? "localStorage.setItem('explored-places-v2',JSON.stringify(['São Bento do Horizonte']));" : '';
  const script=await send('Page.addScriptToEvaluateOnNewDocument',{source:
   "const clock=Date.now.bind(Date),epoch=clock();Date.now=()=>epoch-epoch%3600000+2850000+clock()-epoch;localStorage.clear();"+known+"localStorage.setItem('moto-trail-travel-v1',"+JSON.stringify(JSON.stringify(save))+");localStorage.setItem('pe-na-estrada',"+JSON.stringify(JSON.stringify(settings))+");"});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?fps='+result.length});
  await delay(1000);
  let ready=false;
  for(let i=0;i<360&&!ready;i++){ready=await evaluate("document.querySelector('#start')?.disabled===false && !!document.querySelector('#start').onclick");if(!ready)await delay(500)}
  if(!ready)throw Error('Tempo excedido ao carregar '+name);
  if(tour)await send('HeapProfiler.collectGarbage');
  await evaluate("document.getElementById('start').click()");
  await delay(tour?4200:1500);
  result.push({name,...await evaluate(`(async()=>{
   const next=()=>new Promise(requestAnimationFrame);for(let i=0;i<18;i++)await next();
   const times=[];let prev=await next();
   for(let i=0;i<90;i++){const now=await next();times.push(now-prev);prev=now}
   const gl=document.querySelector('#scene canvas')?.getContext('webgl2');
   const extension=gl?.getExtension('WEBGL_debug_renderer_info');
   times.sort((a,b)=>a-b);return {fps:90000/times.reduce((a,b)=>a+b),frameP95:times[85],heapMiB:performance.memory.usedJSHeapSize/1048576,renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):'indisponível'}
  })()`)});
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile(output+'.'+(index+1)+'.png',Buffer.from(shot.result.data,'base64'));
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.result.identifier});
 }
 if(process.argv.includes('--check-map')){
  const toggle=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,code:'KeyM',key:'m'});await delay(250)};
  await toggle();
  const route=await evaluate(`(()=>{
   const dialog=document.querySelector('.world-chart'),destination=dialog.querySelector('[data-site]');
   if([...destination.options].some(o=>o.text==='Costa da Brisa'))throw Error('Destino não descoberto na lista');
   const option=[...destination.options].find(o=>o.text==='São Bento do Horizonte');
   if(!dialog.open||!option)throw Error('Mapa ou destino indisponível');
   destination.value=option.value;destination.dispatchEvent(new Event('change'));
   const preference=dialog.querySelector('[data-preference]');preference.value='trilha';preference.dispatchEvent(new Event('change'));
   for(const action of ['in','out','center','all'])dialog.querySelector('[data-'+action+']').click();
   const text=dialog.querySelector('output').textContent;
   if(dialog.querySelector('[data-go]').disabled||dialog.querySelector('.map-trip').hidden||!text.includes('km por estrada'))throw Error(text);
   return text;
  })()`);
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile(output+'.mapa.png',Buffer.from(shot.result.data,'base64'));
  await evaluate("document.querySelector('.world-chart [data-go]').click()");
  await toggle();
  const canceled=await evaluate("document.querySelector('.world-chart [data-clear]').click(),document.querySelector('.world-chart output').textContent");
  if(canceled!=='GPS cancelado')throw Error(canceled);
  console.log(route,canceled);
 }
 await writeFile(output,JSON.stringify(result,null,2));console.log(result);
}finally{
 socket?.close();chrome.kill();server.closeAllConnections();server.close();
 const dir=resolve(profile);
 if(dirname(dir)===resolve(tmpdir())&&/^mototrail-fps-[a-zA-Z0-9]{6}$/.test(basename(dir))){
  await rm(dir,{recursive:true,force:true,maxRetries:6,retryDelay:300}).catch(e=>console.warn(e.message));
 }
}
