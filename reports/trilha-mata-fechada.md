# Trilha da Mata Fechada

A trilha tem **6,51 km** de extensão e **3,1 m** de largura. Saindo de São Bento pela Estrada da Serra das Águias, procure a abertura à direita na curva antes da Trilha da Crista. Do outro lado, a saída fica no Caminho das Águas, na margem oeste da região da barragem, antes da Prainha das Caraíbas para quem vem de São Bento.

| Ponto | X | Z |
| --- | ---: | ---: |
| Estrada da Serra das Águias | -20950 | -9910 |
| Riacho | -18800 | -11520 |
| Pontilhão da Mata Fechada | -17800 | -11840 |
| Caminho das Águas | -16350 | -12350 |

O pontilhão aparece como ponto desconhecido a 400 m. Ao chegar a menos de 24 m, o jogador descobre o local e revela a trilha no mapa e no minimapa. O GPS pode então usar o atalho. O jogador que já entrou na trilha consegue traçar uma rota para sair dela mesmo antes de descobrir o pontilhão. A descoberta é opcional e usa os marcadores do save. Os 40 locais da Honda Cub e o cálculo de fretes permanecem os mesmos.

## Desempenho

Chrome em modo headless, AMD Radeon integrada via ANGLE e Direct3D 11, janela de 960 × 540, modo solo, câmera da moto, horário do jogo às 10h e `?debug-performance=1`. Foram medidos 240 quadros por ponto com a moto parada após o carregamento dos chunks. A tabela usa FPS médio por tempo decorrido e mediana das chamadas de desenho por quadro, contando os passes do renderizador.

| Cena | Antes, FPS | Antes, chamadas | Final, FPS | Final, chamadas |
| --- | ---: | ---: | ---: | ---: |
| Riacho, olhando para leste | 59,7 | 216 | 59,2 | 245 |
| Pontilhão, olhando para leste | 41,5 | 195 | 59,3 | 219 |
| São Bento, X -17800 e Z -8000, rumo +Z | 42,3 | 388 | 51,7 | 472 |

A referência usa os fontes de `da4e095`. A primeira versão da mata marcou 37,6 FPS no riacho contra 44,2 FPS na cidade na comparação sequencial. A densidade das copas externas e das margens foi reduzida. Na rodada final, o aquecimento foi mais longo nos três pontos para estabilizar a renderização. O FPS também variou no cenário de controle. A diferença entre rodadas não mede isoladamente o efeito de cada mudança. Na rodada final, os dois pontos da trilha ficaram acima da cidade em FPS e abaixo dela em chamadas. Os números são locais e não representam todos os dispositivos ou a velocidade durante o carregamento.

## Arquivos do jogo

- `src/alem-da-rodovia.ts` define o traçado, as duas conexões e o ponto opcional.
- `src/interior-terrain.ts`, `src/terrain.ts` e `src/horizon-roads.ts` ajustam o relevo, as superfícies, a largura dos acostamentos e a passagem sobre o vão.
- `src/interior-scenery.ts` monta a mata, os paredões, o riacho e o pontilhão com os recursos de cenário existentes.
- `src/riding.ts` aplica resistência local na água rasa. A calibração dos pneus e das superfícies permanece intacta.
- `src/main.ts`, `src/navigation.ts` e `src/world-map.ts` integram umidade e sujeira, descoberta, GPS e mapas.
- `tests/forest-trail.test.ts` verifica as bordas dos chunks, a pista livre, a travessia guiada nos dois sentidos, o comportamento da moto nos dois marcos, a persistência e a distância dos fretes.

A comparação de todas as rotas anteriores, com seus pontos e respectivas alturas, produziu o mesmo SHA-256 antes e depois de excluir apenas a trilha nova da comparação. O trecho usa a malha de estradas existente, os grupos de detalhes próximos dos chunks e os marcadores já aceitos pelo banco. Nenhuma migração é necessária.

## Validação local

- `npm test` aprovou 1.122 testes. A suíte pulou a gravação autenticada no Supabase de staging. Nenhum teste falhou.
- `node --test tests/online.test.mjs tests/traffic-beams.test.mjs` aprovou 34 testes.
- `npm run build` aprovou os 286 testes de pré-build, a checagem de tipos e a compilação pelo Vite.
- O teste guiado usou a física da moto nos dois sentidos, controlando direção e velocidade. O teste de percurso do projeto também completou a trilha com aceleração, frenagem, direção e carregamento dos chunks em movimento.
