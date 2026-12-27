import {defineConfig,loadEnv,type Plugin} from 'vite';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {isPublicCloudKey} from './src/cloud-key';

// Compress the original model bytes losslessly. Keep each model separately
// cacheable, and stream the decoder instead of compiling 100+ MB of JS.
function packedBikes():Plugin{
 const names=new Map<string,string>();
 return {
  name:'packed-bikes',apply:'build',enforce:'pre',
  buildStart(){names.clear()},
  resolveId(id,importer){
   if(!importer||!/^\.\/assets\/[\w-]+-model\.json$/.test(id))return;
   const path=resolve(importer,'..',id);
   if(!names.has(path)){
    this.addWatchFile(path);
    const data=gzipSync(readFileSync(path),{level:6});
    const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
    const file=id.split('/').pop()!.replace('.json','-'+hash+'.js');
    const binary=file.replace(/\.js$/,'.bin');
    this.emitFile({type:'asset',fileName:'assets/'+binary,source:data});
    const source=`const response=await fetch(new URL('./${binary}',import.meta.url));
if(!response.ok)throw Error('Model ${binary}: '+response.status);
export default await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();`;
    this.emitFile({type:'asset',fileName:'assets/'+file,source});
    names.set(path,file);
   }
   return {id:'prepacked:'+names.get(path),external:true};
  }
 };
}

export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'VITE_');
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(key && !isPublicCloudKey(key) || Object.entries(env).some(([name,value])=>
  value && (/SUPABASE.*(SECRET|SERVICE_ROLE)/i.test(name)||value.startsWith('sb_secret_')))){
  throw new Error('O frontend só pode receber a chave pública do Supabase. Confira as variáveis VITE_ antes de publicar.');
 }
 return {plugins:[packedBikes()],build:{reportCompressedSize:false,rollupOptions:{output:{
  paths:(id:string)=>id.startsWith('prepacked:')?'./'+id.slice('prepacked:'.length):id
 }}}};
});
