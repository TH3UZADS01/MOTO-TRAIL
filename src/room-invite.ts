export function bindRoomInvite(el:(id:string)=>HTMLElement){
 const tab=el('settings-tab-room');
 const status=el('pause-invite-status');
 const fields=['invite-link','pause-invite-link'].map(id=>el(id) as HTMLInputElement);
 function bindCopy(button:string,input:HTMLInputElement,feedback:HTMLElement){
  input.onclick=()=>input.select();
  el(button).onclick=async()=>{
   const link=input.value;
   if(!link)return;
   feedback.textContent='';
   try{
    await navigator.clipboard.writeText(link);
    if(input.value===link)feedback.textContent='Link copiado! Envie para seus amigos.';
   }catch{
    if(input.value!==link)return;
    input.focus();input.select();
    feedback.textContent='Link selecionado. Use Ctrl+C ou a opção Copiar do dispositivo.';
   }
  };
 }
 bindCopy('copy-invite',fields[0],el('online-status'));
 bindCopy('pause-copy-invite',fields[1],status);
 tab.addEventListener('click',()=>{status.textContent=''});
 return (code:string)=>{
  // Share only the room code, never the current URL's session or login parameters.
  const url=new URL(location.href);
  url.search='';url.hash='';
  url.searchParams.set('room',code);
  for(const field of fields)field.value=code?url.href:'';
  status.textContent='';
  el('pause-room-code').textContent=code;
  el('invite-area').classList.toggle('hidden',!code);
  if(!code&&tab.getAttribute('aria-selected')==='true')el('settings-tab-graphics').click();
  tab.hidden=!code;
 };
}
