# Moto Trail — pausas em multiplayer

Comparação local com a base f8f0b64 instrumentada. Os dois arquivos JSON preservam os oito maiores intervalos de cada janela, duração da CPU, atividade e contadores. A meta de 50 ms não foi atingida.

| Cenário | Máximo antes (ms) | Máximo depois (ms) | P99 antes (ms) | P99 depois (ms) | Frames > 50 ms antes → depois |
|---|---:|---:|---:|---:|---:|
| Entrar | 666,9 | 150,0 | 83,3 | 34,1 | 4 → 2 |
| Segundo cliente | 66,7 | 66,5 | 33,3 | 33,5 | 1 → 1 |
| Aproximar | 17,3 | 33,5 | 17,1 | 17,0 | 0 → 0 |
| Primeiro engate | 17,4 | 300,2 | 17,1 | 66,8 | 0 → 9 |
| Percurso de 10 minutos | 516,8 | 165,5 | 17,1 | 17,0 | 5 → 10 |

## Como foram medidos

- Chrome headless com aceleração ANGLE/Direct3D 11, AMD Radeon Graphics 0x1506, janela 1280 × 720, Vite em desenvolvimento, configurações iniciais. O PC do relato não foi identificado. Uma execução completa válida por versão, sem controle do cache de shaders do driver ou da carga de outros processos.
- Intervalos do requestAnimationFrame entre apresentações do jogo. O painel usa percentil de posto mais próximo em décimos de milissegundo e associa o intervalo ao trabalho anterior. A primeira apresentação entra em assetMs. O tempo da CPU dentro do render pode incluir esperas do driver. Os relógios da CPU e do navegador não são idênticos.
- Entrada solo pelo menu, 5 s de observação a partir do fim do boot. Depois, o cliente gráfico cria uma sala local. O segundo cliente usa WebSocket real com CG 150 a 200 m. A janela da entrada termina 5 s após a confirmação do piloto na cena. O simulador aproxima o remoto até 5 m em uma janela de 7 s. O engate solicita a primeira marcha a partir de neutro com o motor ligado e observa 5 s. Estes são picos da janela, sem atribuição automática ao evento.
- A rota usa posições programadas, contato com o terreno e recuperação automática de quedas. Foram 49 células, 319 novas tarefas concluídas em cada execução e 35/34 recuperações. O jogo apresentou 35.871/35.761 frames. Uma tentativa exploratória anterior, com só 14 tarefas novas, foi descartada. Não houve exceções JS nas duas execuções válidas. Não houve avaliação auditiva humana ou dois clientes gráficos.
- Para repetir, use um perfil descartável de Chrome com depuração local, uma aba about:blank e CDP_PORT configurado. O script limpa o armazenamento local do jogo nesse perfil. Inicie o Vite em 127.0.0.1:5173 com VITE_MULTIPLAYER_URL=ws://127.0.0.1:18788/ws e execute `node scripts/stutter.mjs after`. O servidor usa dados temporários. FAST=1 encurta a rota para diagnóstico, sem validade para aceitação.

## Evidências e limites

- A CG 150 demorou 29,2 ms para ser construída na referência. Agora o cliente prepara três vagas por modelo e separa a moto da autoescola. Compartilha atributos estáticos iguais e mantém índices, transformações e materiais independentes. O pior intervalo de entrada da sala no final teve 9,5 ms de CPU. A criação do piloto ficou fora dos oito maiores intervalos. Não há medição isolada do ganho no novo caminho.
- O primeiro desenho exigia trabalho além de compileAsync. Foram aquecidos o mundo, o tráfego próximo e distante, viaturas, motos, pilotos, sombras e retrovisor. Em uma rodada intermediária, picos de 466,8 e 383,4 ms coincidiram com novos programas physical. O diagnóstico em rota acelerada identificou mossy-rock instanciado sem cores individuais em sRGB e linear. Após preparar os lotes de pedra, a contagem de programas permaneceu em 159 durante todo o percurso final, contra 150 → 156 na referência.
- O carregamento inicial de desenvolvimento passou de 6,9 para 40,0 s nesta comparação. A preparação online medida separadamente levou mais 12,3 s. O heap JS informado pelo Chrome passou de 504 MiB na entrada para 883 MiB na sala e 821 MiB ao fim da rota. Essa medição inclui o restante do jogo. Sem perfil de GC não se pode atribuir as pausas à coleta ou dizer que ela foi eliminada.
- O áudio ativo usa src/audio.ts. Não há WAV de engate. Sons de motor, marcha lenta, buzina, partida, passos e ambiente são preparados antes de jogar. Os marcadores de carga acumulados até o primeiro frame incluem o boot. A rota de tráfego solo também é preparada antes da partida.
- No pior intervalo da janela de engate, o render consumiu 302,7 ms, a física 0,9 ms e a fila 0 ms. Não houve aumento líquido de programas nem marcador de decode nessa janela. A causa exata da espera gráfica permanece indeterminada. Na rota, o pior render levou 167,1 ms com a fila ociosa. O maior passo da fila passou de 3,3 para 25,4 ms, acima da meta de 8 ms. A fila cooperativa não interrompe uma chamada JS em curso.
- Foram reduzidas alocações em diagnósticos de física, sol e lua, busca de posto, áudio de tráfego, mistura de motor, controle de jogadores e interpolação de acidentes. Os ajustes não alteram calibração, protocolo nem formato dos saves.

## Validação

- Node 22.19, suíte TypeScript completa com quatro processos concorrentes. Dos 1.256 testes, 1.254 passaram, um falhou e um foi ignorado. A gravação autenticada em Supabase staging exige conta descartável e não foi habilitada.
- A única falha foi reproduzida em uma cópia limpa de f8f0b64, em tests/jump-contact.test.ts, linha 172. No cenário tap, a Africa Twin cai depois de seis frames de freio, embora o teste espere que ela não caia. O teste e a calibragem foram preservados. Publicação autorizada com essa exceção.
- Os 34 testes de tests/online.test.mjs e tests/traffic-beams.test.mjs passaram. npm run build passou com prebuild, TypeScript e Vite. Permanecem avisos sobre o tamanho dos bundles e os atributos de importação de road-event-config.json.
- stutter-before.json e stutter-after.json contêm a comparação principal. stutter-smoke.json registra a busca de variantes em uma revisão intermediária acelerada, fora da tabela de aceitação.
- Sem alteração de backend. O Dockerfile copia server, os módulos mjs de src, a configuração de eventos e os manifestos de dependências, todos inalterados.
