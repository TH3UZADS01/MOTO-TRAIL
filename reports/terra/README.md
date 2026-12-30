# Estradas de terra

Vale do Milho, ponto 1100, 11h, qualidade média. Mesma câmera e previsão do jogo nas duas versões. O cenário de secagem usa umidade de 64%.

| Tempo | Antes · 786caa9 | Depois |
|---|---|---|
| Seco | ![Antes](antesPista-clear.jpg) | ![Depois](depoisPista-clear.jpg) |
| Chuva | ![Antes](antesPista-rain.jpg) | ![Depois](depoisPista-rain.jpg) |
| Secando | ![Antes](antesPista-drying.jpg) | ![Depois](depoisPista-drying.jpg) |

A malha ganhou sulcos, lombada, valetas e buracos. O relevo visual não muda a suspensão. O cascalho é visual. A água acompanha a umidade do clima, com reflexo aproximado do céu até 68 m do jogador. Cada pneu perde até 7,5% de aderência adicional nos pontos alagados.

## Desempenho

Chrome, AMD Radeon, 640 × 360, ?debug-performance. Cinco passagens com chuva de 240 quadros por versão. A câmera avança um ponto a cada três quadros, de 1100 a 1179. Esta medição cobre a renderização e a geração de trechos, sem pilotagem contínua.

| Versão | FPS mediano | Pior quadro | Maior etapa de geração |
|---|---:|---:|---:|
| Antes | 59,99 | 49,9 ms | 1,3 ms |
| Depois | 60,01 | 17,3 ms | 1,7 ms |

[Resultados por passagem](desempenho.json). As séries finais são antesPista e depoisPista. Em ensaios preliminares, o pior quadro foi de 83,4 ms na base, 666,4 ms durante o desenvolvimento e 83,6 ms na primeira série após otimizar os buffers. O painel registrou 0 ms de geração no pico de 666,4 ms. A causa não foi isolada.

## Validação

Build aprovado. Passaram os 63 testes específicos finais e os 29 online. Antes do ajuste do acostamento e dos buffers, a suíte geral teve 1.332 aprovações, um teste externo pulado e cinco falhas já registradas na Caloi e na Urban (bagagem, descanso, postura, acessórios e pedaleira).
