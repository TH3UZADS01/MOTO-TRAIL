import {defineConfig,loadEnv,type Plugin} from 'vite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {isPublicCloudKey} from './src/cloud-key';

// The packed geometry is already compact. Avoid parsing and minifying tens
// of MB of base64 a second time when building the garage and rider models.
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
    const json=readFileSync(path,'utf8');
    const hash=createHash('sha256').update(json).digest('hex').slice(0,12);
    const file=id.split('/').pop()!.replace('.json','-'+hash+'.js');
    this.emitFile({type:'asset',fileName:'assets/'+file,source:'export default '+json});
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
