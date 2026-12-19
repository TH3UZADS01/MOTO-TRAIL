import type {PixRequest,PixResult} from './cloud-sync';

export function pixCents(text:string){
 const parts=/^(\d{1,13})(?:[,.](\d{1,2}))?$/.exec(text.trim());
 return parts?Number(parts[1])*100+Number((parts[2]??'').padEnd(2,'0')):0;
}
const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

export function showPix(root:HTMLElement,request:(r:PixRequest)=>Promise<PixResult>,balance:()=>string){
 root.className='phone-pix';
 root.innerHTML=`<small>MONETRA • MOTO TRAIL</small><h2>Pix</h2>
 <p role="status" aria-live="polite"></p><section></section>`;
 const status=root.querySelector('p')!,body=root.querySelector('section')!;
 let busy=false;
 function button(text:string,action:()=>void,primary=false){
  const b=document.createElement('button');b.textContent=text;b.onclick=action;
  b.className=primary?'phone-manage':'phone-row';body.append(b);
 }
 function line(text:string){
  const p=document.createElement('p');p.textContent=text;body.append(p);
 }
 function account(info:PixResult){
  body.innerHTML=`<div class="pix-card">Conta corrente<strong></strong>Minha chave<input readonly aria-label="Minha chave Pix"></div>`;
  body.querySelector('strong')!.textContent=balance();
  const own=body.querySelector('input')!;own.value=info.key;
  button('Copiar chave',async()=>{
   try{await navigator.clipboard.writeText(info.key);status.textContent='Chave copiada.'}
   catch{own.select();status.textContent='Chave selecionada. Copie para compartilhar.'}
  });
  line('Disponível para Pix · '+money(info.limit));
  const form=document.createElement('form');
  form.innerHTML=`<label>Chave do jogador<input required maxlength="24" placeholder="MT-…" autocomplete="off"></label>
   <label>Valor em reais do jogo<input required inputmode="decimal" placeholder="0,00"></label>
   <button class="phone-manage">Revisar Pix</button>`;
  body.append(form);
  form.onsubmit=e=>{
   e.preventDefault();
   const [destination,value]=Array.from(form.querySelectorAll('input'));
   const key=destination.value.trim().toUpperCase(),cents=pixCents(value.value);
   if(!/^MT-[A-F0-9]{16}$/.test(key)||key===info.key){status.textContent='Informe a chave de outro jogador.';return}
   if(!cents||cents>info.limit){status.textContent='Confira o valor e o limite disponível.';return}
   void run({mode:'lookup',key,cents});
  };
  line('Deposite no Banco. Cada entrega confirmada libera R$ 175 de limite, além dos Pix recebidos. Apenas dinheiro do jogo.');
  button('Atualizar e receber Pix',()=>void run({mode:'open'}));
  line('Últimas movimentações');
  if(!info.history.length)line('Nenhum Pix por enquanto.');
  for(const item of info.history){
   const row=document.createElement('div');row.className='pix-entry';
   const amount=document.createElement('b');amount.textContent=(item.amount>0?'+ ':'')+money(item.amount);
   const detail=document.createElement('small');
   detail.textContent=item.handle+' · '+new Date(item.sent).toLocaleString('pt-BR')+(item.received?'':' · Aguardando recebimento');
   row.append(amount,detail);body.append(row);
  }
 }
 async function run(input:PixRequest){
  if(busy)return;
  busy=true;body.inert=true;status.textContent='Consultando o Monetra…';
  try{
   const info=await request(input);
   if(!root.isConnected)return;
   if(input.mode==='lookup'){
    body.replaceChildren();
    status.textContent='Confira antes de enviar';
    line('Para '+info.name+' · '+input.key);
    line('O valor sai agora e entra na conta do jogador quando ele abrir ou atualizar o Pix. O envio é definitivo.');
    button('Confirmar envio de '+money(input.cents),()=>void run({...input,mode:'send'}),true);
    button('Cancelar',()=>void run({mode:'open'}));
   }else{
    status.textContent=info.delta<0?'Pix enviado · '+money(-info.delta):info.delta>0?'Pix recebido · '+money(info.delta):'';
    account(info);
   }
  }catch(error){
   status.textContent=(error instanceof Error?error.message:'Pix indisponível.')+
    (input.mode==='send'?' Confira o extrato antes de enviar novamente.':'');
   body.replaceChildren();button('Atualizar Pix',()=>void run({mode:'open'}));
  }finally{busy=false;body.inert=false;root.closest('dialog')?.scrollTo(0,0)}
 }
 void run({mode:'open'});
}
