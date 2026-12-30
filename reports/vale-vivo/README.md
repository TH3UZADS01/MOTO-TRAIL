# Vale do Horizonte

Ipês amarelos, rosas e brancos na [Vila do Ipê](depois-vila.jpg), na [rua da concessionária](depois-rua.jpg) e em trechos das estradas. As folhas se soltam das copas a até 40 m do jogador. O material de rodagem das estradas de terra é uniforme. A praia e as vias pavimentadas continuam com suas próprias superfícies.

## Comparação com 893b134

Mesmas câmeras às 11h, tempo limpo, qualidade média e resolução de 1088 × 612.

| Trecho | Antes | Depois |
|---|---|---|
| Vale do Milho | ![Antes](antes-rural.jpg) | ![Depois](depois-rural.jpg) |
| Rodovia do Poente | ![Antes](antes-ipes.jpg) | ![Depois](depois-ipes.jpg) |
| Caatinga | ![Antes](antes-caatinga.jpg) | ![Depois](depois-caatinga.jpg) |
| Pedra Furada | ![Antes](antes-pedra.jpg) | ![Depois](depois-pedra.jpg) |
| São Bento | ![Antes](antes-praca.jpg) | ![Depois](depois-praca.jpg) |

## Desempenho no Vale do Milho

Chrome com AMD Radeon, qualidade média, 640 × 360 e ?debug-performance. Três passagens de 240 quadros por versão, pontos 1100 a 1179, avançando um ponto a cada três quadros. [Dados das seis passagens](desempenho.json).

| Versão | FPS por passagem | Pior quadro | Maior etapa de geração | Quadros acima de 50 ms |
|---|---|---:|---:|---:|
| Antes | 59,94 / 60,06 / 59,95 | 17,4 ms | 0,8 ms | 0 |
| Depois | 59,71 / 60,01 / 60,01 | 33,3 ms | 1,1 ms | 0 |

O pior quadro aumentou na primeira passagem. O painel registrou 0,1 ms de geração nesse quadro. Versões intermediárias tiveram picos de 83,3 e 50,1 ms que não se repetiram nas três passagens. Estes resultados cobrem apenas o trecho rural e o equipamento testado.

## Outros marcos

[Capela e cruzeiro](final-cruzeiro.jpg) · [Engenho](final-engenho.jpg) · [Mercado](final-mercado.jpg) · [Ferrovia](final-ferrovia.jpg)

A ponte usa o corte ferroviário existente. O espelho de água é cenográfico e não altera a física. O mercado mantém a área de colisão da loja. O alcance da vista no cruzeiro depende da distância de renderização.

## Validação

O build passou, assim como os 29 testes online e as 61 simulações de percurso. A rodada geral teve 1.322 aprovações, nove falhas e um teste de Supabase externo pulado. Quatro das falhas passaram na repetição dos arquivos afetados. Os testes agora verificam terra uniforme, areia na praia, conservação da posição salva na água e carregamento das texturas no ambiente de teste.

Cinco falhas também foram reproduzidas no commit 893b134. As de bagagem, descanso e pé na pedaleira ocorrem na Caloi. As de postura em curvas e acessórios ocorrem na Urban. A revisão de paisagem não alterou essas motos.
