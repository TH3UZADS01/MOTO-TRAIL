# Moto Trail | Além da Rodovia

**Relatório local de 12 de dezembro de 2026** · Referência do código anterior `dee02bf`

O interior do anel ganhou **115,07 km de vias**, distribuídos por 39 traçados. A lista de locais de exploração passou de 23 para 39. Permanecem os limites externos e os 100,07 km do anel. Na comparação com a versão anterior, as 29.803 amostras das vias antigas mantiveram as coordenadas horizontais e a altitude. Os nomes e as coordenadas das 23 localidades também coincidiram.

## Como explorar

Abra o mapa com **M**, selecione o destino e escolha **Mais curto**, **Priorizar asfalto** ou **Priorizar trilhas**. O GPS considera o tipo de via no cálculo da preferência e mostra a distância da rota em quilômetros. O modo de asfalto usa uma estimativa pela superfície e categoria da via, sem previsão de trânsito em tempo real. No percurso da Vila do Ipê ao Mirante do Alto da Pedra, as três escolhas resultaram em 36,62 km, 37,95 km e 38,60 km, respectivamente.

![Mapa do Horizonte com a rota da barragem até São Bento](alem-da-rodovia/mapa.png)

| Região | Acesso e pontos para explorar |
| --- | --- |
| [São Bento do Horizonte](alem-da-rodovia/praca.png) | Avenida São Bento e Avenida do Agreste. Praça com coreto, Igreja Matriz, prefeitura, mercado, terminal, comércio e bairros. Posto São Bento e Posto dos Tropeiros têm abastecimento, oficina e lava-jato. A Concessionária Horizonte usa a compra de motos do jogo. |
| [Zona Rural do Horizonte](alem-da-rodovia/rural.png) | Vicinal do Baixio, Caminho da Roça e Estrada do Pé da Serra. Sítio do Feijão, Fazenda Angico, Comunidade do Milho Verde, plantações, açudes, porteiras e passagem molhada. |
| [Serra das Águias](alem-da-rodovia/serra.png) | Estrada da Serra, Trilha da Crista e Trilha do Lajedo. Dois mirantes e o Acampamento da Campina. O ponto mais alto das vias secundárias chega a 427,68 m de altitude no jogo. |
| [Barragem do Horizonte](alem-da-rodovia/barragem.png) | Travessia de 840 m na Rodovia do Agreste. Caminho das Águas, Vila dos Pescadores, recanto e Prainha das Caraíbas com varas de pesca decorativas. |
| [Ferrovia Abandonada](alem-da-rodovia/ferrovia.png) | Caminho da Estação e acessos à estação e ao Armazém da Linha. Cerca de 8,26 km de trilhos em planta, ponte e cruzamentos. O zoom mostra os trilhos com dormentes. O GPS usa as vias de manutenção. |
| [Complexo Off-road](alem-da-rodovia/motocross.png) | Estrada dos Vaqueiros e acesso ao parque. Estacionamento, descanso, motocross com costelas, saltos e curvas inclinadas, enduro com pedras, subidas e descidas. Exploração livre. |

## Medição das vias

Cada segmento entre duas amostras consecutivas foi medido em três dimensões uma vez, independentemente do sentido do tráfego. Os acessos às propriedades e aos pontos turísticos entram na classe correspondente. Os trilhos ficam fora da soma.

| Categoria | Traçados | Meta aproximada | Medição | Maior inclinação absoluta por segmento |
| --- | ---: | ---: | ---: | ---: |
| Rodovia central | 2 | 25 km | 25,25 km | 14,1% |
| Asfalto secundário | 2 | 20 km | 23,79 km | 15,2% |
| Vicinais e acessos de terra | 18 | 35 km | 39,58 km | 20,7% |
| Trilhas e circuitos | 7 | 15 km | 16,52 km | 20,9% |
| Ruas urbanas | 10 | 10 km | 9,93 km | 1,3% |
| **Total** | **39** | **105 km** | **115,07 km** | |

O acréscimo de 10,07 km sobre a referência vem sobretudo das ligações secundárias e dos acessos às propriedades. As conexões externas à nova rede usam a Rodovia do Poente, o Vale do Milho, a Estrada da Capela e o Caminho dos Currais. A malha urbana tem 25 cruzamentos compartilhados. Uma varredura geométrica dos segmentos novos contra as demais vias não encontrou cruzamentos fora dos entroncamentos previstos.

## Integração e desempenho

- O traçado, o relevo e a posição dos objetos são determinísticos. O terreno, as rodas e os circuitos usam as mesmas alturas. A textura de contato inclui paralelepípedo, terra, cascalho, areia e lama. Foram mantidos os parâmetros globais de física, desgaste, combustível e preços.
- Os fretes incluem oito localidades da expansão, o Mercado Público, o Armazém Industrial e os pontos dos postos. A distância de referência continua usando a rota curta, independentemente da preferência do GPS. Permanecem as verificações de sessão e de carga.
- O exportador gerou 115.409 amostras em 200 trechos direcionais para 36 vias públicas do mapa inteiro. As trilhas, os acessos particulares e as pistas ficam fora da malha de carros e caminhões. O gerador preserva a posição das amostras do tráfego antigo pelas coordenadas das faixas. As vicinais têm limite local de geração reduzido pela metade, arredondado para cima.
- O tráfego mantém os intervalos de cruzeiro de 80–130 km/h para carros e 60–80 km/h para caminhões. Na zona urbana os limites são 60 e 50 km/h, respectivamente. As vias de terra têm teto de 55 km/h. Curvas, declives, conversões e filas podem reduzir esses valores.
- A cena usa blocos de 256 m, fila de geração, cache limitado, descarte de geometria local, materiais e geometrias compartilhados, instâncias, colisões simplificadas e níveis de detalhe conforme a distância. Os letreiros distantes acompanham o descarte dos detalhes da vegetação. As luminárias reutilizam o conjunto de três luzes próximas.
- Um save em posição ainda livre preserva a posição. Se uma construção ou o reservatório passou a ocupar o ponto da moto, a restauração tenta a via nova mais próxima. O teste cobriu uma posição livre e uma posição antiga agora submersa. O formato dos saves foi mantido.

### Medições comparáveis

As duas versões foram compiladas para produção e abertas no Chrome local com perfis temporários, GPU AMD Radeon integrada via Direct3D 11, 800 × 450, qualidade baixa, ajuste automático desligado, horário diurno e as mesmas coordenadas, moto e orientação. Cada medição cobre 90 intervalos de animação após aquecimento. A memória é o heap JavaScript observado no Chrome. A barragem foi a segunda cena em ambas as execuções.

| Posição | FPS antes → depois | Tempo de quadro p95 antes → depois | Heap antes → depois |
| --- | ---: | ---: | ---: |
| Praça de São Bento | 60,0 → 60,0 | 16,8 → 16,9 ms | 288,8 → 316,2 MiB |
| Travessia da barragem | 60,0 → 58,1 | 16,8 → 17,0 ms | 430,3 → 466,0 MiB |

A tabela usa a última compilação. Na rodada imediatamente anterior à correção dos lotes ferroviários e da vegetação da barragem, o mesmo roteiro registrou 59,3 FPS e 331,3 MiB na praça e 60,0 FPS e 471,1 MiB na barragem. Os resultados variam entre execuções curtas.

O teste de CPU em Node fez duas passagens por cinco zonas, com 360 atualizações por passagem. A montagem do mundo passou de 506,5 para 593,4 ms e o heap ao final de 255,7 para 272,6 MiB. Em São Bento, o p95 da primeira passagem passou de 2,84 para 2,85 ms. Na barragem, de 2,90 para 2,47 ms. O pico do cache foi de 100 blocos em ambas as versões. Nenhuma das 3.600 atualizações por versão excedeu 50 ms. Essa medição cobre a atualização do mundo em CPU, sem renderização.

## Validação

| Verificação | Resultado |
| --- | --- |
| Compilação de produção | `npm.cmd run build` passou com TypeScript e Vite. Avisos de tamanho do pacote principal e atributos de importação do JSON de eventos. |
| Terreno, percursos, GPS e cenário | 63 de 63 passaram. Incluem 55 percursos com a Pop padrão e colisões ativas, cobrindo os 39 traçados novos e 16 ramais anteriores. A simulação usa cerca de 6 m/s em terra e 9 m/s no asfalto. |
| Tráfego, faróis e salas locais | 62 de 62 passaram, incluindo conflitos de caminhões, filas, ultrapassagens, bloqueios e reconexão. |
| Interface no Chrome | Abertura por M, seleção de São Bento a partir da barragem, prioridade de trilha, zoom, centralização, visão geral, traçado de 9,4 km e cancelamento do GPS. |
| Suíte consolidada | 498 casos únicos, com 463 aprovações, 34 falhas reproduzidas no código anterior e um teste de homologação remota ignorado. Os grupos acima estão contidos no total. |

Uma interrupção do ambiente durante a primeira execução exigiu dividir a suíte TypeScript em lotes. O consolidado considera o resultado mais recente de cada caso. O teste PostgreSQL local com PGlite passou isoladamente após uma falha na execução concorrente. As [34 falhas restantes](alem-da-rodovia/falhas-preexistentes.txt) também ocorreram na referência anterior e abrangem gravações e mixagem, torque, marchas, frenagem, postura, câmeras, luzes, controles, menus, acessórios, preços e recompensas.

Na inspeção da ferrovia, uma casa e um galpão ocupavam parte da faixa de dormentes. O gerador agora reserva essa faixa ao escolher os lotes e conserva os dois galpões. Uma nova verificação de colisões percorreu a linha e os cinco percursos próximos à ferrovia e à barragem passaram novamente depois dos ajustes finais.

### Revisão de São Bento do Horizonte

O [teste local da Africa Twin](http://127.0.0.1:5286/?inspect=sao-bento&vehicle=africaTwin&hour=12) começa ao lado da praça com o servidor de desenvolvimento na porta 5286. O minimapa acompanha a direção do piloto e aproxima as ruas da cidade. O mapa aberto com M mantém a orientação original.

- As estradas públicas entre regiões receberam uma placa por extremidade, fora das fachadas. Confira a [Casa de Ração](alem-da-rodovia/bento-loja.png) e a [saída para a barragem](alem-da-rodovia/bento-agreste-leste.png).
- O asfalto, o calçamento, a terra e os acostamentos agora se encontram sem pisos sobrepostos nas esquinas. Os pneus usam a mesma prioridade de superfície. As nove [faixas de pedestres](alem-da-rodovia/bento-faixa.png) ficam nos acessos das duas avenidas.
- Compare o minimapa no [cruzamento da Rua do Comércio](alem-da-rodovia/bento-misto.png) e [depois de virar a moto](alem-da-rodovia/bento-giro.png).

A revisão passou em 17 testes de cenário, geometria, minimapa e carregamento e em 19 simulações de percurso. As dez ruas de São Bento foram simuladas novamente após o ajuste final do contato dos pneus. Os arquivos adicionais são `src/road-junctions.ts`, `src/minimap.ts`, `src/interface.ts` e `tests/urban-junctions.test.ts`.

## Limitações e publicação

- O teste de FPS é curto e com a moto parada. A simulação de viagem percorreu a rede em CPU. Faltam medições longas de pilotagem renderizada, de memória de vídeo e em outras máquinas. O aumento do heap observado merece acompanhamento.
- Nas capturas separadas em 1280 × 720 e qualidade média, com retrovisor desligado e coleta de lixo solicitada entre recarregamentos, o motocross marcou 49,1 FPS. Os números do heap variaram com os recarregamentos completos de página. Uma rodada sem solicitar a coleta chegou a 1.153 MiB no sexto carregamento. Essa sequência mede páginas recarregadas no mesmo navegador e não permite concluir se há vazamento de memória durante uma viagem contínua.
- A validação online usou servidor local. O teste remoto do Supabase em homologação ficou sem execução. Cliente e servidor precisam chegar juntos à versão de mundo `vale-horizonte-v11`. Nenhuma publicação externa foi feita.
- A ferrovia permanece desativada. Há uma ponte sobre um corte no terreno. Túneis e novos riachos contínuos ligados à represa ficaram fora desta versão. Os itens de pesca são decorativos. Não há competição nem cronômetro nos circuitos.

## Arquivos de implementação e verificação

| Área | Arquivos |
| --- | --- |
| Malha, relevo e cenário | `src/alem-da-rodovia.ts`, `src/map-layout.ts`, `src/interior-terrain.ts`, `src/terrain.ts`, `src/biomes.ts`, `src/pavement.ts`, `src/horizon-roads.ts`, `src/interior-scenery.ts`, `src/world.ts` |
| Mapa, rotas, fretes e restauração | `src/main.ts`, `src/world-map.ts`, `src/style.css`, `src/navigation.ts`, `src/career-ui.ts`, `src/on-foot.ts` |
| Rede e tráfego | `src/network.ts`, `server/app.mjs`, `server/traffic-core.mjs`, `server/traffic-overtaking.mjs`, `scripts/export-traffic-lanes.ts`, `server/traffic-lanes.json` |
| Medições | `scripts/benchmark-streaming.ts`, `scripts/benchmark-interior.mjs` |
| Testes | `tests/alem-da-rodovia.test.ts`, `tests/canvas-stub.ts`, `tests/economy-engine.test.ts`, `tests/graphics.test.ts`, `tests/map-network.test.ts`, `tests/streaming.test.ts`, `tests/traffic-driving.test.ts`, `tests/traffic-overtaking.test.ts`, `tests/world.test.ts` |

## Reprodução local em PowerShell

Execute a partir da raiz do projeto, em sequência. Para repetir a comparação, use os mesmos scripts e coordenadas com o build de referência e com o build atual. As fotos em qualidade média usam uma configuração de câmera separada, com retrovisor desligado no perfil de teste.

```powershell
node --import tsx scripts/export-traffic-lanes.ts
npm.cmd run build
node --import tsx --test --test-concurrency=1 tests/*.test.ts
node --test tests/online.test.mjs tests/traffic-beams.test.mjs
node --import tsx scripts/benchmark-streaming.ts "$env:TEMP/mototrail-cpu.json"
$env:MOTO_BENCH_ANGLE='d3d11'
node scripts/benchmark-interior.mjs dist "$env:TEMP/mototrail-fps.json" --check-map
node --import tsx scripts/benchmark-interior.mjs dist "$env:TEMP/mototrail-fotos.json" --tour --check-map
```
