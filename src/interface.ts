import {needsPanel} from './needs-hud';
import {defaultTrafficDensity,trafficDensities} from './traffic-density.mjs';
import {commandReference} from './command-reference';
import {cameraControls,type CameraControl} from './camera-preferences';

const trafficOptions='<option value="off">Desligado</option>'+Object.entries(trafficDensities)
 .map(([id,preset])=>`<option value="${id}"${id===defaultTrafficDensity?' selected':''}>${preset.label}</option>`).join('');

const settingsGroups = [
 ['graphics','Gráficos','Qualidade visual, escala de resolução e desempenho.'],
 ['camera','Câmera','Enquadramento, posição e retrovisores.'],
 ['controls','Controles','Sensibilidade, botões e comandos de pilotagem.'],
 ['gameplay','Jogabilidade','Câmbio, assistências de pilotagem e tráfego.'],
 ['audio','Áudio','Volumes do motor, dos efeitos e do ambiente.'],
 ['other','Outros','Escolha seu estilo, capacete e companheiro de viagem.'],
 ['room','Sala','Compartilhe o link ou o código para convidar amigos sem sair da partida.'],
] as const;

function settingsSection(id:typeof settingsGroups[number][0], content:string){
 const [,title,description]=settingsGroups.find(group=>group[0]===id)!;
 return `<section id="settings-${id}" role="tabpanel" aria-labelledby="settings-tab-${id}"${id==='graphics'?'':' hidden'}>
 <h3>${title}</h3><p class="settings-description">${description}</p>${content}</section>`;
}

function cameraSlider(name:CameraControl){
 const {label,min,max,step,initial,unit}=cameraControls[name];
 return `<label class="camera-slider" for="${name}"><span>${label}</span><output id="${name}-value" for="${name}">${initial}${unit}</output><input id="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${initial}"></label>`;
}

export function roomDetails(type:'create'|'join'){
 const field=(id:string)=>(document.getElementById(id) as HTMLInputElement).value.trim();
 const name=field('nickname'),code=field('room-code'),choice=field('room-traffic');
 const error=!name?'Informe seu apelido.':type==='join'&&!/^[A-Fa-f0-9]{8}$/.test(code)?'O código tem oito letras/números.':'';
 document.getElementById('online-status')!.textContent=error;
 return error?undefined:{name,code,choice,type};
}

export function mountInterface(){
const app=document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML=`<div id="scene"></div><header><div class="region">VALE DO HORIZONTE <span><span id="world-time">☀ 17:00</span><span id="connection-badge">Solo</span></span></div><button id="pause" class="icon" aria-label="Pausar">Ⅱ</button></header><section id="intro" class="overlay" aria-label="Menu principal">
  <div class="menu-stack">
    <div class="game-logo">
      <h1 aria-label="Moto Trail">Moto<br><em>Trail</em></h1>
      <span>Vale do Horizonte</span>
    </div>
    <button type="button" id="tiger-gift" hidden>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5-2 10 4l2 4 2-4c5-6 8 4-2 4Z"/></svg>
      <span><strong>Ganhe a Tiger Sport 660</strong>
        Crie sua conta hoje, até as 23h59 (horário de Brasília).
        <b>Criar conta →</b>
      </span>
    </button>
    <div class="intro-actions">
      <button id="start"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 4v16l14-8z"/></svg>Jogar solo</button>
      <button id="online-open"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2M16 5a4 4 0 0 1 0 7m2 2q4 1 4 7"/></svg>Jogar online</button>
      <label class="traffic-menu">Tráfego no solo<select id="intro-traffic">${trafficOptions}</select></label>
    </div>
  </div>
  <button id="cloud-home" title="Abrir com Y / triângulo no controle"><svg viewBox="0 0 24 24"><path d="M6 19a5 5 0 1 1 0-10 6 6 0 0 1 12 1 4.5 4.5 0 0 1 0 9Z"/></svg>Moto Trail Cloud</button>
  <nav class="menu-tools" aria-label="Opções">
    <button id="helmet-open"><svg viewBox="0 0 24 24"><path d="M4 20a10 10 0 1 1 17-10H10l2 5 10 1v4Z"/><circle cx="6" cy="11" r="1"/></svg>Personagem</button>
    <button id="settings-open"><svg viewBox="0 0 24 24"><path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></svg>Configurações</button>
    <button id="credits-open"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-4v.5"/></svg>Créditos</button>
  </nav>
</section><section id="panel" class="overlay hidden" aria-labelledby="settings-title"><div class="sheet settings-sheet">
<h2 id="settings-title">Configurações</h2>
<div class="settings-tabs" role="tablist" aria-label="Categorias de configurações">
${settingsGroups.map(([id,title], index)=>
 `<button type="button" role="tab" id="settings-tab-${id}" aria-controls="settings-${id}" aria-selected="${index===0}" tabindex="${index===0?0:-1}"${id==='room'?' hidden':''}>${title}</button>`
).join('')}
</div>
<div class="settings-content">
${settingsSection('graphics', `
<label>Qualidade <select id="quality"><option value="ultra-baixo">Ultra baixo</option><option value="baixo">Baixa · sombras próximas</option><option value="medio">Média · sombras suaves</option><option value="personalizado">Personalizado</option><option value="alto">Alta · sombras detalhadas</option></select></label><label><input id="adaptive-quality" type="checkbox"> Ajuste dinâmico de resolução</label><label><input id="bloom" type="checkbox"> Brilho das luzes (Bloom)</label><label><input id="ambient-occlusion" type="checkbox"> Oclusão de ambiente (SSAO)</label><label><input id="motion-blur" type="checkbox"> Desfoque de movimento</label><label>Limite de FPS <select id="target-fps"><option value="60">60 FPS</option><option value="30">30 FPS</option></select></label><label>Resolução personalizada <input id="custom-pixel-ratio" type="range" min="0.5" max="2" step="0.05" value="1"></label>
`)}
${settingsSection('camera', `
<label>Modo <select id="camera-mode"><option value="third">Terceira pessoa</option><option value="first">Primeira pessoa</option></select></label><div id="camera-first-options" hidden>
${(['firstPersonFov','firstPersonDistance','firstPersonHeight','firstPersonTilt'] as const).map(cameraSlider).join('')}
<small>A posição é relativa aos olhos do piloto. A pé, o recuo e a descida têm limites menores para evitar o capacete.</small>
</div><div id="camera-third-options">
${(['thirdPersonFov','cameraDistance','cameraHeight','cameraTilt'] as const).map(cameraSlider).join('')}
</div><button type="button" id="camera-reset" class="settings-action">Restaurar padrão</button><label class="mirror-setting"><input id="bike-mirrors-enabled" type="checkbox"> Reflexos nos retrovisores da moto</label><label class="mirror-setting"><input id="rear-mirror-enabled" type="checkbox"> Retrovisor virtual</label><label>Atualização dos retrovisores <select id="rear-mirror-fps"><option value="10">10 FPS · menor custo</option><option value="15">15 FPS</option><option value="20">20 FPS · padrão</option><option value="30">30 FPS · mais fluido</option></select></label><label>Resolução dos retrovisores <select id="rear-mirror-resolution"><option value="256">256 × 128 · econômica</option><option value="512">512 × 256 · padrão</option><option value="768">768 × 384 · mais nítida</option></select></label>
`)}
${settingsSection('controls', `
<label>Sensibilidade <input id="sensitivity" type="range" min=".5" max="1.8" step=".05"></label><label>Zona morta <input id="deadzone" type="range" min=".05" max=".4" step=".01"></label><label>Sentar / ficar em pé · teclado<select id="posture-key"><option value="KeyT">T</option><option value="KeyU">U</option><option value="KeyO">O</option></select></label><label>Sentar / ficar em pé · controle<select id="posture-button"><option value="10">L3</option><option value="11">R3</option><option value="8">Voltar / View</option></select></label><label>Comando de postura aerodin&#xE2;mica <select id="aero-posture-mode"><option value="hold">Manter pressionado</option><option value="toggle">Alternar com um toque</option></select></label><small id="gamepad-status">Conecte o controle e pressione um botão.</small>
${commandReference}
`)}
${settingsSection('gameplay', `
<label class="bike-choice">Tráfego no solo <select id="solo-traffic">${trafficOptions}</select></label><label>Câmbio <select id="transmission"><option value="automatic">Automático</option><option value="manual">Manual</option></select></label><small id="transmission-controls">Automático: trocas gerenciadas pelo motor.</small><small>Simcade · Segure Shift ou RB para acionar a embreagem.</small><label class="mirror-setting"><input id="combined-brakes" type="checkbox"> Freios combinados (CBS)</label><small>Aciona os freios dianteiro e traseiro simultaneamente ao utilizar o comando de frenagem convencional.</small><label class="mirror-setting"><input id="auto-blip" type="checkbox"> Blip automático nas reduções</label><small>Uma breve acelerada ao reduzir a marcha, com movimento da mão.</small><label class="mirror-setting"><input id="auto-tuck" type="checkbox"> Inclinação automática para frente</label><small>Inclina progressivamente conforme a moto ganha velocidade.</small>
`)}
${settingsSection('audio', `
<small id="audio-status">O áudio inicia ao começar o passeio.</small><label>Motor <input id="motor" type="range" min="0" max="1" step=".05"></label><label>Efeitos e buzina <input id="effects" type="range" min="0" max="1" step=".05"></label><label>Ambiente <input id="ambient" type="range" min="0" max="1" step=".05"></label>
`)}
${settingsSection('other', `
<div class="outfit-panel"><button type="button" id="outfit-turn" aria-label="Girar personagem"><canvas width="300" height="448" id="outfit-view"></canvas><span>↻ Girar</span></button><div class="outfit-choices">
<label class="bike-choice">Personagem <select id="rider-pause"><option value="male">Masculino</option><option value="female">Feminino</option></select></label>
<div id="mix-parts"></div>
<label class="bike-choice">Capacete <select id="helmet-pause"><option value="open">Aberto</option><option value="jet">Jet Sport</option><option value="full">Integral</option><option value="storm">LS2 Storm III com óculos</option><option value="trail">Trilha</option></select></label><div id="rider-colors"></div></div></div><label><input type="checkbox" id="pet-active"> Levar caramelo desbloqueado</label><label>Marcadores dos caramelos <select id="caramelo-map-mode"><option value="exploration">Exploração · revelar ao chegar perto</option><option value="easy">Fácil · mostrar todos</option></select></label><label>Raio para revelar dica <select id="caramelo-discovery-radius"><option value="25">25 m</option><option value="35">35 m</option><option value="50">50 m</option></select></label><label class="mirror-setting"><input id="ground-route" type="checkbox"> Mostrar rota no chão (GPS sempre ativo)</label>
`)}
${settingsSection('room', `
<div class="room-invite">
 <small>Código da sala</small>
 <strong id="pause-room-code"></strong>
 <label for="pause-invite-link">Link de convite</label>
 <div><input id="pause-invite-link" readonly><button type="button" class="primary" id="pause-copy-invite">Copiar link</button></div>
 <p id="pause-invite-status" role="status"></p>
</div>
`)}
</div>
<div class="settings-actions"><button id="backpack">Mochila e necessidades</button><button id="journeys" class="primary">Viagens e carga</button><button id="resume" class="primary">Voltar ao passeio ↗</button><button id="recover">Reposicionar na estrada</button><button id="cloud-pause" type="button" title="Abrir com Y / triângulo no controle">Moto Trail Cloud</button><button id="home">Menu principal</button></div>
</div></section><section id="online" class="overlay hidden"><div class="sheet"><span class="eyebrow">A ESTRADA FICA MELHOR EM COMPANHIA</span><h2>Passeio com amigos</h2><p>Até quatro pessoas no mesmo vale. Os menus param só a sua moto.</p><label>Seu apelido <input id="nickname" maxlength="20" placeholder="Como seus amigos te chamam?"></label><label>Código da sala <input id="room-code" maxlength="8" placeholder="Ex.: A1B2C3D4" autocomplete="off"></label><label id="room-traffic-choice">Tráfego ao criar a sala <select id="room-traffic">${trafficOptions}</select></label><small>Ao entrar por código, vale a densidade escolhida pelo anfitrião.</small><div class="online-actions"><button id="room-create" class="primary">Criar sala</button><button id="room-join" class="primary">Entrar na sala</button></div><p id="online-status" role="status">Crie uma sala ou entre com o código de um amigo.</p><p id="online-members"></p><div id="invite-area" class="hidden"><label>Convite <input id="invite-link" readonly></label><button id="copy-invite">Copiar convite</button><button id="room-leave">Sair da sala</button></div><button id="online-close">Voltar</button></div></section><section id="credits" class="overlay hidden"><div class="sheet"><span class="eyebrow">VERSÃO EM CONSTRUÇÃO</span><h2>Feito para ir devagar.</h2><p>Etapa 1: exploração solo no Vale do Horizonte. Mundo e modelos procedurais originais; gravações CC0 adaptadas.</p><p>As motos são aproximações estilizadas das referências. A Honda ML 125 segue a ficha de 1987. Este é um projeto independente, sem vínculo ou licença da Honda.</p><p>Gravações CC0: DenisChardonnet e Joseph SARDIN / BigSoundBank. Adaptadas para o jogo; não são registros autênticos destes modelos.</p><p>Salas online reais para até quatro pessoas. Explore o circuito original e os 100 km de Horizontes Expandidos. A gasolina custa R$ 7,00 por litro. Desça da moto e escolha o valor em reais na bomba.</p><p><a href="https://sketchfab.com/3d-models/ktm-450-exc-d4a99a39c0ff48378ba47af8f8b74dea" target="_blank" rel="noopener">KTM 450 EXC</a> por Motocross 3D · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Alinhamento, articulações e materiais adaptados.</p><p>Super Cub: <a href="https://sketchfab.com/3d-models/honda-super-cub-9ce554228fc746c89f6d02b995f43c41" target="_blank" rel="noopener noreferrer">Honda Super cub</a>, de <a href="https://sketchfab.com/jintrim3" target="_blank" rel="noopener noreferrer">Aleksandr Sagidullin</a>, sob <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Adaptado: malha simplificada, materiais e peças móveis ajustados.</p><button id="credits-close" class="primary">Voltar</button></div></section><footer id="hud" class="hidden">${needsPanel}<div class="fuel-panel"><strong id="wallet"></strong><small id="job-target"></small><span>GASOLINA</span><strong id="fuel-level"></strong><meter id="fuel-meter" min="0" max="1" low=".2" optimum="1" value="1"></meter><small id="dirt-level"></small><small id="fuel-hint"></small></div><div class="route-panel"><canvas id="route-map" width="220" height="160" aria-label="Minimapa orientado pela direção do piloto. Quadrados indicam postos e círculos indicam caramelos. Abrir mapa completo (M)"></canvas><small id="route-progress"></small><small>— Asfalto · ┄ Terra · ■ Postos · ◆ Concessionárias · ● Caramelos</small></div><div class="destination"><span>EXPLORANDO</span><strong id="place">Vila do Ipê</strong><small id="trip">0,00 km de boas histórias</small></div><div class="speed"><strong id="speed">0</strong><span>km/h</span><small id="gear">1 · AUTO</small></div></footer><div id="rear-mirror" class="hidden" role="img" aria-label="Visão traseira da estrada"></div><div id="error" class="hidden"></div>`;
const tabs=Array.from(app.querySelectorAll<HTMLButtonElement>('.settings-tabs [role="tab"]'));
const settingsContent=app.querySelector<HTMLElement>('.settings-content')!;
const panels=Array.from(settingsContent.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
function selectTab(index:number){
 tabs.forEach((tab,i)=>{
  const selected=i===index;
  tab.setAttribute('aria-selected',String(selected));
  tab.tabIndex=selected?0:-1;
  panels[i].hidden=!selected;
 });
 settingsContent.scrollTop=0;
}
tabs.forEach((tab,index)=>{
 tab.onclick=()=>selectTab(index);
 tab.onkeydown=event=>{
  const visible=tabs.filter(t=>!t.hidden);
  const current=visible.indexOf(tab);
  const destinations:Record<string,number>={
   ArrowLeft:(current+visible.length-1)%visible.length,
   ArrowRight:(current+1)%visible.length,
   Home:0,
   End:visible.length-1,
  };
  if(!Object.hasOwn(destinations,event.key))return;
  event.preventDefault();
  event.stopPropagation();
  const next=visible[destinations[event.key]];
  next.click();
  next.focus();
 };
});
}
