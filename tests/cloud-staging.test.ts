import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createClient} from '@supabase/supabase-js';
import {CloudAccount} from '../src/cloud-account';
import {profileStore} from '../src/save-store';

// Explicit opt-in: this writes one save in a dedicated, previously empty staging account.
const enabled=process.env.MOTO_CLOUD_TEST_STAGING==='1';
test('Supabase staging persists an authenticated write and restores it in a separate client', {skip:!enabled},async()=>{
 const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:key,MOTO_CLOUD_TEST_EMAIL:email,MOTO_CLOUD_TEST_PASSWORD:password}=process.env;
 assert.ok(url && key && email && password,'Configure uma conta de homologação descartável.');
 const connect=()=>new CloudAccount(createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}));
 const sender=connect(),receiver=connect();
 try{
  const {id}=await sender.login(email,password);
  assert.equal(await sender.read(id),null,'A conta de homologação já contém um save. Use uma conta vazia.');
  const doc=profileStore({getItem:()=>null,setItem:()=>{}},null).read();
  const initial=await sender.insert(id,doc);
  const next={...doc,revision:doc.revision+1,data:{...doc.data,nickname:'Teste Cloud'}};
  const operation=crypto.randomUUID();
  const saved=await sender.commit(id,initial.cloudRevision!,next,false,operation,{kind:'checkpoint'});
  assert.ok(saved);assert.equal(saved.cloudRevision,2);
  assert.equal((await sender.commit(id,1,next,false,operation,{kind:'checkpoint'}))?.cloudRevision,2);
  await receiver.login(email,password);
  assert.deepEqual(await receiver.read(id),saved);
  await assert.rejects(receiver.claim(),/outro dispositivo/);
  await receiver.claim(true);
  await assert.rejects(sender.commit(id,2,{...next,revision:next.revision+1},false,crypto.randomUUID(),{kind:'checkpoint'}),/outro dispositivo/);
  await receiver.release();
 }finally{await Promise.allSettled([sender.logout(),receiver.logout()])}
});
