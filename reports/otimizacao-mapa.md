# MOTO TRAIL — desempenho em movimento

Comparação local com o commit `c27f187` no Chrome, Radeon integrada, 1088 × 612, escala 1, qualidade média, céu limpo às 11h. Usei `?debug-performance`, uma câmera à frente da moto e 360 quadros por trecho após 35 quadros de aquecimento. A posição avança um quarto de segmento por quadro. O teste cobre a apresentação da cena e o carregamento do mapa, sem simular uma corrida completa.

| Trecho e índice inicial | Versão | FPS | CPU do mundo (ms) | CPU de renderização (ms) | Pior quadro do painel (ms) | Quadros acima de 50 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Rodovia do Poente, 2100 | Anterior | 60,0 | 1,36 | 4,60 | 17,2 | 0 |
| | Otimizada | 59,8 | 1,13 | 4,22 | 33,4 | 0 |
| | Repetição | 60,0 | 1,21 | 4,12 | 17,3 | 0 |
| São Bento, bento-rua-2, 4 | Anterior | 60,0 | 1,04 | 8,40 | 17,2 | 0 |
| | Otimizada | 58,2 | 0,93 | 8,39 | 116,9 | 2 |
| | Repetição | 60,0 | 0,89 | 8,14 | 17,3 | 0 |
| | Segunda repetição | 60,0 | 0,80 | 7,54 | 16,9 | 0 |
| Estrada do Horizonte, 504 | Anterior | 60,0 | 0,84 | 5,36 | 16,9 | 0 |
| | Otimizada | 59,4 | 0,69 | 4,19 | 33,4 | 0 |
| | Repetição | 59,2 | 0,73 | 4,35 | 33,4 | 0 |

Os tempos de CPU são médias por quadro. A atualização do mundo consumiu menos tempo nos três percursos. O FPS ficou perto do limite de 60, sem ganho consistente. Houve dois quadros lentos em São Bento na primeira medição otimizada. Não foi possível isolar a causa. Em todas as passagens, as regiões necessárias para colisão estavam prontas. Tráfego e carga do sistema podem variar entre execuções.

Comparação de integridade com a versão anterior — 30 mil alturas e seis malhas de terreno com posições, índices, normais, cores, regiões e coordenadas de textura idênticos.
