const screenLoader=document.getElementById('loading')!;
const bar=screenLoader.querySelector('progress')!;
const app=document.getElementById('app')!;
function progress(value:number){
 bar.value=Math.max(bar.value,value);
 screenLoader.style.setProperty('--loaded',bar.value+'%');
}

async function start(){
 const {boot}=await import('./main');
 progress(15);
 await boot(progress);
 progress(100);
 await new Promise(resolve=>setTimeout(resolve,230));
 app.inert=false;
 screenLoader.remove();
}

void start().catch(error=>{
 console.error(error);
 screenLoader.querySelector('strong')!.textContent=
  error instanceof Error && error.message==='WebGL unavailable'
   ? 'Não foi possível abrir o cenário 3D. Confira a aceleração gráfica.'
   : 'Não foi possível iniciar o jogo.';
 screenLoader.querySelector('.load-road')!.remove();
 const retry=screenLoader.querySelector('button')!;
 retry.hidden=false;
 retry.onclick=()=>location.reload();
});
