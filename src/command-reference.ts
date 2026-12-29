const interaction = 'Abastecer, abrir oficina ou conveniência, conversar, trabalhar, encontrar caramelo, pegar carona ou pedir e aceitar ajuda. Segure para lavar a moto';
type CommandGroup = [title:string, commands:[keys:string[], action:string][]];

const keyboard:CommandGroup[] = [
 ['Movimentação e pilotagem', [
  [['W','/','↑'], 'Avançar a pé ou acelerar montado'],
  [['S','/','↓'], 'Recuar a pé ou frear montado'],
  [['A','/','←'], 'Virar à esquerda'],
  [['D','/','→'], 'Virar à direita'],
  [['Q'], 'Segurar para empurrar a moto para trás, montado'],
  [['Espaço'], 'Segurar para travar a roda traseira e derrapar ao virar'],
  [['W','+','S','/','↑','+','↓'], 'Fazer borrachão com a moto parada'],
  [['U'], 'Segurar para dar partida no pedal na Pop, ML 125, Vespa ou CG 150'],
  [['P','+','Shift'], 'Tranco em motos manuais · empurre em 2ª com Shift e solte ao atingir a velocidade indicada'],
  [['Shift'], 'Segurar a embreagem ou liberar a partida manual em marcha'],
  [['Page Up'], 'Subir marcha no câmbio manual'],
  [['Page Down'], 'Reduzir marcha no câmbio manual. Da 1ª, entra em neutro com a moto parada'],
  [['I'], 'Inclinar o corpo para frente'],
  [['K'], 'Inclinar o corpo para trás'],
  [['K','+','W','+','Shift'], 'Para empinar, incline para trás, acelere e solte a embreagem (opcional nas motos fortes)'],
  [['<kbd id="command-posture-key">T</kbd>'], 'Alternar entre sentado e em pé'],
  [['X'], 'Alternar o controle de cruzeiro'],
  [['B'], 'Toque para colocar ou tirar a chave e desligar. Segure para dar partida'],
  [['H'], 'Buzinar'],
  [['L'], 'Toque para alternar alto e baixo. Segure para ligar ou desligar o farol'],
 ]],
 ['Câmera', [
  [['C'], 'Alternar primeira e terceira pessoa'],
  [['Arrastar com o mouse'], 'Olhar ao redor'],
 ]],
 ['Interação', [
  [['V'], 'Montar, descer ou levantar a moto depois de uma queda'],
  [['Esc'], 'Recusar um pedido ou cancelar a assistência multiplayer'],
  [['P'], 'Pegar ou soltar a moto para empurrar a pé'],
  [['F'], interaction],
  [['R'], 'Reposicionar na estrada'],
 ]],
 ['Menus e mapa', [
  [['N'], 'Abrir ou fechar o celular'],
  [['Esc'], 'Pausar, continuar ou fechar o mapa ou painel de exploração'],
  [['M'], 'Abrir ou fechar o mapa'],
  [['Enter','/','Espaço'], 'Abrir o mapa com o minimapa em foco'],
  [['←','/','→'], 'Mudar de categoria com uma aba em foco'],
  [['Home','/','End'], 'Ir à primeira ou à última categoria com uma aba em foco'],
 ]],
];

const gamepad:CommandGroup[] = [
 ['Movimentação e pilotagem', [
  [['RT'], 'Acelerar montado ou avançar a pé'],
  [['LT'], 'Frear montado ou recuar a pé'],
  [['Analógico esquerdo ↔'], 'Virar à esquerda ou à direita'],
  [['Analógico esquerdo ↕'], 'Inclinar o corpo para frente e para trás ou andar a pé'],
  [['B'], 'Segurar para empurrar a moto para trás, montado'],
  [['<kbd id="command-drift-button">R3</kbd>'], 'Segurar para travar a roda traseira e derrapar ao virar'],
  [['RT','+','LT'], 'Fazer borrachão com a moto parada'],
  [['RB'], 'Segurar a embreagem ou liberar a partida manual em marcha'],
  [['Direcional ↑'], 'Subir marcha no câmbio manual'],
  [['Direcional ↓'], 'Reduzir marcha no câmbio manual. Da 1ª, entra em neutro com a moto parada'],
  [['Analógico esquerdo ↓','+','RT','+','RB'], 'Para empinar, incline para trás, acelere e solte a embreagem (opcional nas motos fortes)'],
  [['<kbd id="command-posture-button">L3</kbd>'], 'Alternar entre sentado e em pé'],
  [['<kbd id="command-starter-button">Voltar / View</kbd>'], 'Toque para colocar ou tirar a chave e desligar. Segure para dar partida'],
  [['LB'], 'Buzinar'],
 ]],
 ['Câmera', [
  [['Y'], 'Alternar primeira e terceira pessoa'],
  [['Analógico direito'], 'Olhar ao redor'],
 ]],
 ['Interação', [
  [['Direcional ←'], 'Montar, descer ou levantar a moto depois de uma queda'],
  [['Direcional →'], 'Empurrar ou soltar a moto a pé. Na moto, toque para alternar o farol ou segure para ligar e desligar'],
  [['A','/','✕'], interaction],
 ]],
 ['Mapa aberto', [
  [['Direcional ←','/','Direcional →'], 'Navegar entre os controles do mapa'],
  [['Direcional ↑','/','Direcional ↓'], 'Alterar a opção de filtro, destino ou percurso'],
  [['Analógico esquerdo'], 'Mover o mapa'],
  [['X','/','□'], 'Marcar o destino na mira central e selecionar Traçar rota'],
  [['RT','/','R2'], 'Aproximar o mapa'],
  [['LT','/','L2'], 'Afastar o mapa'],
  [['A','/','✕'], 'Confirmar ou avançar para a próxima opção'],
  [['B','/','○'], 'Fechar o mapa'],
 ]],
 ['Menus', [
  [['X','/','□'], 'Abrir ou fechar o celular'],
  [['Start / Menu'], 'Pausar, continuar ou fechar exploração, oficina ou abastecimento'],
  [['A'], 'Continuar, confirmar o abastecimento ou acionar o botão em foco na oficina'],
  [['B'], 'Cancelar o abastecimento'],
  [['Direcional ←','/','Direcional →'], 'Diminuir ou aumentar o valor em R$ 1,00 no abastecimento'],
  [['←','/','↑'], 'Selecionar o botão anterior na oficina'],
  [['→','/','↓'], 'Selecionar o próximo botão na oficina'],
 ]],
];

function commandTable(device:string, inputHeading:string, groups:CommandGroup[]){
 return `<table class="command-table">
 <caption>${device}</caption>
 <thead><tr><th scope="col">${inputHeading}</th><th scope="col">Função</th></tr></thead>
 ${groups.map(([title,commands])=>`<tbody>
  <tr class="command-group"><th colspan="2" scope="rowgroup">${title}</th></tr>
  ${commands.map(([keys,action])=>`<tr><td><div class="command-keys">${keys.map(key=>
   key==='+'||key==='/'?`<span>${key}</span>`:key.startsWith('<kbd ')?key:`<kbd>${key}</kbd>`
  ).join('')}</div></td><td>${action}</td></tr>`).join('')}
 </tbody>`).join('')}
 </table>`;
}

export const commandReference = `<details>
 <summary>Ver comandos</summary>
 ${commandTable('Teclado (PC)','Tecla / combinação',keyboard)}
 ${commandTable('Controle','Botão / combinação',gamepad)}
</details>`;
