import {receiptId} from '../src/assistance-rules.mjs';

// Only the Render process needs the service role key. User JWTs stay out of
// room snapshots, logs and persistent room state.
export function assistanceCloud(url,key){
 if(!url||!key)return;
 const origin=new URL(url);
 if(origin.protocol!=='https:')throw Error('A nuvem da assistência exige HTTPS.');
 const request=(path,options)=>fetch(new URL(path,origin),{...options,signal:AbortSignal.timeout(6000)});
 return {
  async authorize(token){
   const response=await request('/auth/v1/user',{headers:{apikey:key,authorization:'Bearer '+token}});
   if(!response.ok)return;
   const user=await response.json();
   return receiptId(user.id)&&!user.is_anonymous?user.id:undefined;
  },
  async register(id,moves){
   const response=await request('/rest/v1/rpc/moto_register_battery_assist',{
    method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{authorization:'Bearer '+key}),
     'content-type':'application/json'},
    body:JSON.stringify({p_transfer:id,p_moves:moves.filter(move=>move.user)}),
   });
   if(!response.ok||await response.json()!==true)throw Error('Recibo da assistência recusado.');
  },
  async registerMotocross(claim,owner,room,result){
   const response=await request('/rest/v1/rpc/moto_register_motocross_result',{
    method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{authorization:'Bearer '+key}),
     'content-type':'application/json'},
    body:JSON.stringify({p_claim:claim,p_owner:owner,p_room:room,p_day:result.winner.day,p_ms:result.ms??null,p_rank:result.rank}),
   });
   if(!response.ok||await response.json()!==true)throw Error('Resultado do motocross recusado.');
  },
 };
}
