import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createClient} from '@supabase/supabase-js';
import {isPublicCloudKey} from '../src/cloud-key';
import {CloudAccount,cloudClient} from '../src/cloud-account';
import {accountChangeBlock,bootProfile,InitialLink,preferredProfile,type Snapshot} from '../src/cloud-progress';
import {profileKey,profileStore,progressKey} from '../src/save-store';

test('sunday: guest retains the spare part when creating a Cloud account',async()=>{
 const disk=memory(),owner=crypto.randomUUID(),guest=profileStore(disk,null);
 guest.read();
 guest.update(d=>{d.career.sunday={step:3,paused:true}});
 const link=new InitialLink(disk,{read:async()=>null,insert:async(_,document)=>({document,linkedAt:new Date().toISOString(),cloudRevision:1})});
 const {local}=await link.inspect(owner);
 const snapshot=await link.upload(owner,local);
 link.activate(owner,local,snapshot);
 assert.deepEqual(profileStore(disk,owner).read().data.career.sunday,{step:3,paused:true});
});

function memory(){
 const values=new Map<string,string>();
 return {values,getItem:(key:string)=>values.get(key)??null,setItem:(key:string,v:string)=>{values.set(key,v)},
  removeItem:(key:string)=>{values.delete(key)}};
}
function identityService(){
 const disk=memory(),sent:string[]=[],id=crypto.randomUUID(),email='piloto@example.test';
 let registered=false,verified=false,offline=false,password='',refreshes=0,expired=false;
 const user=()=>({id,email,role:'authenticated',aud:'authenticated',email_confirmed_at:verified?new Date().toISOString():null,user_metadata:{username:'Piloto'}});
 const part=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const session=()=>({user:user(),access_token:[part({alg:'HS256'}),part({sub:id,iat:Date.now()/1000,exp:Date.now()/1000+3600}),part('fixture')].join('.'),
  refresh_token:'fixture-refresh-'+refreshes,token_type:'bearer',expires_in:3600});
 const fetcher:typeof fetch=async(input,opts)=>{
  const url=new URL(String(input)),action=url.pathname.split('/').pop()!,args=JSON.parse(String(opts?.body??'{}'));
  sent.push(action);
  if(offline)throw new TypeError('Offline');
  const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','x-supabase-api-version':'2024-01-01'}});
  if(action==='signup'){
   if(registered)return response({...user(),identities:[]});
   registered=true;password=args.password;return response({...user(),identities:[{}]});
  }
  if(action==='recover'||action==='resend'||action==='logout')return response({});
  if(action==='verify'){
   if(args.token!=='123456')return response({code:'otp_expired',message:'Expired'},403);
   verified=true;return response(session());
  }
  if(action==='token'){
   if(url.searchParams.get('grant_type')==='refresh_token'){
    if(expired)return response({code:'refresh_token_not_found',message:'Session expired'},400);
    refreshes++;return response(session());
   }
   if(!verified||args.password!==password)return response({code:'invalid_credentials',message:'Invalid credentials'},400);
   return response(session());
  }
  if(action==='user'){if(opts?.method==='PUT')password=args.password;return response(user())}
  throw new Error('Unexpected endpoint '+url.pathname);
 };
 const connect=()=>new CloudAccount(createClient('https://unit-test.supabase.co','public-test-key',{
  auth:{storage:disk,storageKey:'auth',autoRefreshToken:false,detectSessionInUrl:false,flowType:'pkce'},
  global:{fetch:fetcher},
 }));
 return {connect,disk,sent,id,email,network:(available:boolean)=>{offline=!available},expire:()=>{expired=true}};
}

test('SDK sign-up requires confirmation, handles existing addresses and failed sign-up without touching progress',async()=>{
 const service=identityService(),auth=service.connect();
 service.disk.setItem(progressKey,'original');
 await assert.rejects(auth.signUp(service.email,'12345678','different','Ana'),/iguais/);
 await assert.rejects(auth.signUp('invalid','12345678','12345678','Ana'),/válido/);
 assert.deepEqual(service.sent,[]);
 service.network(false);
 await assert.rejects(auth.signUp(service.email,'password1','password1','Ana'));
 service.network(true);
 assert.equal((await auth.signUp(service.email,'password1','password1','Ana')).session,null);
 assert.equal((await auth.signUp(service.email,'password1','password1','Ana')).session,null);
 assert.equal(await auth.user(),null);
 await assert.rejects(auth.verify(service.email,'888888','email'),/Código/);
 await auth.verify(service.email,'123456','email');
 assert.equal((await auth.user())?.id,service.id);
 assert.equal(service.disk.getItem(progressKey),'original');
 assert.ok(!JSON.stringify([...service.disk.values]).includes('password1'));
 await auth.logout();
});

test('SDK restores and refreshes a session, rejects wrong credentials, changes password via e-mail and logs out locally',async()=>{
 const service=identityService(),auth=service.connect();
 await auth.signUp(service.email,'password1','password1','Ana');
 await auth.verify(service.email,'123456','email');
 const reopened=service.connect();
 assert.equal((await reopened.user())?.id,service.id);
 assert.equal((await reopened.client.auth.refreshSession()).error,null);
 await reopened.logout();
 assert.equal(await reopened.user(),null);
 await assert.rejects(reopened.login(service.email,'wrong'),/incorretos/);
 await reopened.recover(service.email);
 await reopened.reset(service.email,'123456','new-password','new-password');
 await reopened.logout();
 assert.equal((await reopened.login(service.email,'new-password')).id,service.id);
 assert.ok(service.sent.includes('recover'));assert.ok(service.sent.includes('verify'));
 await reopened.logout();
});

function snapshots(){
 const rows=new Map<string,Snapshot>();
 return {rows,read:async(id:string)=>rows.get(id)??null,insert:async(id:string,document:Snapshot['document'])=>{
  if(rows.has(id)||[...rows.values()].some(row=>row.document.progressId===document.progressId))throw new Error('duplicate');
  const row={document:structuredClone(document),linkedAt:new Date().toISOString()};rows.set(id,row);return row;
 }};
}
test('guest and two accounts keep separate money, garage and checkpoints after legacy linking',async()=>{
 assert.equal(cloudClient(),undefined);
 const disk=memory(),db=snapshots(),link=new InitialLink(disk,db);
 disk.setItem('moto-trail-career-v2',JSON.stringify({money:123,owned:['pop','sahara']}));
 const {local}=await link.inspect('ana'),original=local.raw;
 const stored=await link.upload('ana',local);link.activate('ana',local,stored);
 assert.ok([...disk.values].some(([k,v])=>k.includes('cloud-backup')&&v===original));
 profileStore(disk,'ana').update(data=>{data.career.money=200});
 const second=await link.inspect('beto');assert.equal(second.local.document.data.career.money,0);
 link.activate('beto',second.local,await link.upload('beto',second.local));
 assert.equal(disk.getItem(progressKey),original);
 assert.equal(profileStore(disk,'ana').read().data.career.money,200);
 assert.equal(profileStore(disk,'beto').read().data.career.money,0);
 assert.deepEqual(stored.document.data.career.owned,local.document.data.career.owned);
});

test('failed upload, stale backups, and saves from another device never replace or merge local progress',async()=>{
 const disk=memory(),db=snapshots(),link=new InitialLink(disk,db);
 const {local}=await link.inspect('ana');
 const failed=new InitialLink(disk,{...db,insert:async()=>{throw new Error('offline')}});
 await assert.rejects(failed.upload('ana',local),/offline/);
 assert.equal(disk.getItem(progressKey),local.raw);assert.equal(disk.getItem(preferredProfile),null);
 const remote=profileStore(memory(),null).read();remote.data.career.money=541;
 const confirmed=await db.insert('ana',remote);
 const comparison=await link.inspect('ana');assert.notEqual(comparison.local.document.progressId,comparison.remote!.document.progressId);
 assert.equal(disk.getItem(profileKey(progressKey,'ana')),null);
 profileStore(disk,null).update(data=>{data.career.money=33});
 assert.throws(()=>link.activate('ana',local,confirmed,true),/mudou/);
 link.activate('ana',(await link.inspect('ana')).local,confirmed,true);
 assert.equal(profileStore(disk,null).read().data.career.money,33);
 assert.equal(profileStore(disk,'ana').read().data.career.money,541);
});

test('guests start offline, expired credentials cannot select an account, and a room keeps its profile across a reload',async()=>{
 const disk=memory(),tab=memory(),offline=async():Promise<string>=>{throw new Error('unexpected auth request')};
 assert.equal(await bootProfile(disk,tab,offline),null);
 disk.setItem(preferredProfile,'ana');
 assert.equal(await bootProfile(disk,tab,async()=>'beto'),null);
 assert.equal(await bootProfile(disk,tab,async()=>undefined),null);
 assert.equal(await bootProfile(disk,tab,async()=>'ana'),'ana');
 tab.setItem('ride-room-v2','reservation');disk.setItem(preferredProfile,'beto');
 assert.equal(await bootProfile(disk,tab,offline),'ana');
 tab.removeItem('ride-room-v2');
 assert.equal(await bootProfile(disk,tab,async()=>'beto'),'beto');
 const solo={active:false,connecting:false};
 for(const session of [{...solo,connecting:true},{...solo,active:true},{...solo,recovery:{deadline:300000}}])
  assert.ok(accountChangeBlock(session,false));
 assert.ok(accountChangeBlock(solo,true));assert.equal(accountChangeBlock(solo,false),'');
});

test('expired access and refresh credentials clear the SDK session and leave the save intact',async()=>{
 const service=identityService(),auth=service.connect();
 await auth.signUp(service.email,'password1','password1','Piloto');
 await auth.verify(service.email,'123456','email');
 service.disk.setItem(progressKey,'checkpoint');service.expire();
 const stored=JSON.parse(service.disk.getItem('auth')!);
 service.disk.setItem('auth',JSON.stringify({...stored,expires_at:Math.floor(Date.now()/1000)-5}));
 assert.ok((await auth.client.auth.refreshSession()).error);
 assert.equal(await auth.user(),null);
 assert.equal(service.disk.getItem(progressKey),'checkpoint');
});

test('browser builds accept public keys and reject administrative or malformed values',()=>{
 const key=(role:string)=>'header.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.signature';
 assert.ok(isPublicCloudKey('sb_publishable_test'));
 assert.ok(isPublicCloudKey(key('anon')));
 for(const invalid of ['sb_secret_test',key('service_role'),key('authenticated'),'bad.value.here','unknown']){
  assert.equal(isPublicCloudKey(invalid),false);
  assert.equal(cloudClient('https://example.test',invalid),undefined);
 }
});
