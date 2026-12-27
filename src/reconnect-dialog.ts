import type {RideNetwork} from './network';

export function reconnectDialog(network:RideNetwork, hasFreight:()=>boolean, solo:()=>void){
 const dialog=document.createElement('dialog');
 dialog.className='career-dialog';
 dialog.setAttribute('aria-labelledby','recovery-title');
 dialog.innerHTML=`<h2 id="recovery-title">Conexão perdida</h2>
 <p>O passeio está pausado. Ao reconectar, você continua de onde parou.</p>
 <p role="status"></p><p data-freight>Seu frete está reservado até o fim do prazo.</p>
 <label>Tempo restante <strong></strong><progress max="300" aria-label="Tempo restante para reconexão"></progress></label>
 <button type="button">Reconectar ao servidor</button><button type="button">Voltar ao modo solo</button>`;
 document.body.append(dialog);
 const [retry,back]=Array.from(dialog.querySelectorAll('button'));
 const status=dialog.querySelector<HTMLElement>('[role=status]')!;
 const freight=dialog.querySelector<HTMLElement>('[data-freight]')!;
 const progress=dialog.querySelector('progress')!, clock=dialog.querySelector('strong')!;
 let timer:ReturnType<typeof setInterval>|undefined;
 let hadFreight=false;
 dialog.oncancel=e=>e.preventDefault();
 retry.onclick=()=>network.retry();
 back.onclick=solo;
 function draw(){
  const recovery=network.recovery;
  if(!recovery)return;
  const seconds=recovery.end?0:Math.ceil(network.remaining/1000);
  clock.textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  progress.value=seconds;
  retry.disabled=!!recovery.end||network.connecting||!seconds;
  retry.textContent=network.connecting?'Reconectando...':network.retryScheduled?'Reconectar agora':'Reconectar ao servidor';
  freight.hidden=recovery.end?!hadFreight:!hasFreight();
  freight.textContent=recovery.end?'Frete cancelado devido à mudança de sessão.':'Seu frete está reservado até o fim do prazo.';
  status.textContent=recovery.end==='expired'?'O prazo para reconexão expirou.':
   recovery.end==='closed'?'A sala não está mais disponível.':
   recovery.end==='invalid'?'A reserva deste jogador não está mais disponível.':
   navigator.onLine===false?'Sem internet. Vamos reconectar quando a rede voltar.':
   network.connecting?'Retomando sua sessão…':
   network.retryScheduled?'Tentaremos reconectar automaticamente.':
   recovery.message?recovery.message:
   recovery.attemptFailed?'A tentativa falhou. Você pode reconectar novamente.':
   recovery.cause==='timeout'?'O servidor não respondeu a tempo.':'';
 }
 return ()=>{
  clearInterval(timer);
  if(!network.recovery){hadFreight=false;if(dialog.open)dialog.close();return}
  hadFreight ||= hasFreight();
  draw();
  if(!dialog.open)dialog.showModal();
  if(!network.recovery.end)timer=setInterval(draw,250);
 };
}
