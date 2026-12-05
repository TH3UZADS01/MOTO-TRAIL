import {defineConfig,loadEnv} from 'vite';
import {isPublicCloudKey} from './src/cloud-key';

export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'VITE_');
 const key=env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if(key && !isPublicCloudKey(key) || Object.entries(env).some(([name,value])=>
  value && (/SUPABASE.*(SECRET|SERVICE_ROLE)/i.test(name)||value.startsWith('sb_secret_')))){
  throw new Error('O frontend só pode receber a chave pública do Supabase. Confira as variáveis VITE_ antes de publicar.');
 }
 return {};
});
