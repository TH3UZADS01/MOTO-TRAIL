# Moto Trail | Ponte do Horizonte e inclinação dos veículos

[Testar a Africa Twin na entrada da ponte com tráfego](http://127.0.0.1:5286/?inspect=ponte-barragem&vehicle=africaTwin&hour=12&traffic=on) no servidor de desenvolvimento local. Selecione **Pegar a estrada** e segure **B** para ligar a moto.

[Vista da curva](ponte-e-inclinacoes/panorama.png) · [Pilares](ponte-e-inclinacoes/pilares.png) · [Entrada](ponte-e-inclinacoes/chegada.png) · [Tabuleiro](ponte-e-inclinacoes/meio.png) · [Caminhão e carro na rampa](ponte-e-inclinacoes/caminhao.png)

## Localização e causa

Na Rodovia do Agreste, sentido barragem, a curva depois do Caminho das Águas passava pela margem da represa. A checagem anterior considerava o eixo da estrada e o limite de água profunda. A água ficava na cota de 46 m e a base da pista chegava a 45,7 m no centro e 45,0 m no acostamento. A borda já ficava submersa antes de o detector de água profunda sinalizar o problema no centro.

O novo tabuleiro segue os 395,2 m do traçado existente entre os pontos 1562 e 1658 da via. São 10 m de pista e dois acostamentos de 1,3 m. A superfície fica a 51,102 m, com 5,102 m de folga acima do nível da água. A obra tem longarinas, travessas, pilares, muretas, defensas, corrimãos, refletores, juntas, placas nas duas entradas e faixa dupla amarela. As proteções têm colisões contínuas e os apoios inferiores têm limites próprios de altura.

As cabeceiras receberam transições locais. O recorte do asfalto segue os triângulos do terreno nas rampas. O leito e a água continuam sob a ponte. O GPS usa a mesma estrada e as alturas das faixas de tráfego foram recalculadas.

## Contato com o piso

- **Tráfego.** O servidor já fornecia a inclinação longitudinal entre dois pontos da faixa. A apresentação mantinha o ângulo lateral em zero, inclusive em acostamentos inclinados. A correção usa a posição de cada cubo do modelo, amostra quatro ou seis pontos, calcula inclinações longitudinal e lateral e compensa diferenças em cada roda. A direção continua vindo do tráfego. A suavização tem tempo de resposta de 45 ms e limite de atraso em função da bitola e do entre-eixos. Não houve mudança na IA de frenagem ou ultrapassagem.
- **Moto.** A altura da carroceria era determinada pelo apoio mais alto enquanto uma mola lenta corrigia o ângulo. Ao entrar numa descida, a roda livre podia ficar suspensa por vários segundos. As rodas agora têm apoios independentes e o alcance horizontal considera a projeção do entre-eixos. A integração vertical continua em passos de até 1/120 s. Na perda de apoio, a gravidade determina a trajetória. O amortecedor absorve a aterrissagem.
- **Suspensão e força.** A variação de altura por avanço em rampa é descontada da excitação da suspensão. A carga depende da aceleração e da componente longitudinal da gravidade. A inclinação transversal fica separada do comando de curva. Cada roda usa o raio medido na montagem para sua rotação. A potência, as relações de marcha e o raio de transmissão calibrado foram preservados.

## Medições

Em uma transição abrupta do plano para uma descida de 24%, a 7,2 m/s com entre-eixos de 1,575 m, comparei o integrador anterior e o atual durante seis segundos. A tabela mostra o tempo acumulado de perda de contato dianteiro.

| Atualizações por segundo | Antes | Depois |
| --- | ---: | ---: |
| 30 | 5,33 s | 0,33 s |
| 60 | 5,32 s | 0,33 s |
| 120 | 5,31 s | 0,33 s |

A folga máxima dianteira caiu de 46,6 cm para 13,6 cm nessa quebra brusca. A roda ainda pode sair do chão. O teste de rampa em alta velocidade verifica que a moto mantém o impulso ao saltar.

Velocidade após dois segundos de aceleração máxima a partir do repouso, em asfalto simulado, com câmbio automático, motor realista e condução simcade.

| Moto | Plano | Subida de 14% |
| --- | ---: | ---: |
| Pop 110 | 26,3 km/h | 15,7 km/h |
| Sahara 300 | 46,8 km/h | 37,5 km/h |
| Africa Twin | 70,0 km/h | 59,6 km/h |

São resultados do simulador, sem pretensão de representar tempos de veículos reais. Os testes também cobrem aceleração e desaceleração em declive, frenagem, parada, retomada, curva com inclinação transversal e travessia nos dois sentidos. Os raios lançados contra o asfalto da ponte verificaram diferença inferior a 2 mm nos pontos amostrados.

## Custo de processamento

Em seis séries com 4.000 passos cada no mesmo conjunto de posições, o valor central superior do integrador vertical passou de 10,5 para 12,3 microssegundos por atualização, com a mesma função de piso. O cálculo de apoio de um caminhão com seis rodas consumiu 28,3 microssegundos por quadro nesse ensaio. A medição em Node exclui desenho, IA, rede e carregamento. Os apoios dos veículos são calculados apenas dentro da distância de exibição dos modelos.

No navegador, reproduzi o roteiro de 90 quadros com qualidade baixa, resolução de 800 × 450, AMD Radeon e Direct3D 11. A referência anterior vem do [relatório da expansão](alem-da-rodovia.md).

| Posição | FPS anterior | FPS atual | Quadro p95 atual | Memória JS anterior | Memória JS atual |
| --- | ---: | ---: | ---: | ---: | ---: |
| São Bento | 60,0 | 59,3 | 16,9 ms | 316,2 MiB | 315,8 MiB |
| Barragem | 58,1 | 60,0 | 16,8 ms | 466,0 MiB | 501,3 MiB |

A amostra de memória aumentou 35,3 MiB na barragem. É uma medição breve com a moto parada, sujeita à coleta de lixo. Não mede o pico de uma viagem longa nem o desempenho em outros equipamentos.

## Verificação e limitações

- A compilação de produção passou, com avisos de tamanho do pacote e atributos de importação do JSON de eventos. O teste de navegador também traçou e cancelou a rota de 9,4 km até São Bento.
- Os 35 testes da última rodada sequencial passaram, cobrindo aderência, frenagem, inclinações, suspensão, ponte e caminhões. A rodovia de acesso também passou na simulação de percurso com cenário carregado.
- A primeira rodada geral em TypeScript teve 417 aprovações, 38 falhas e um teste pulado. Houve falta de memória em execuções simultâneas. Repeti os arquivos afetados e os testes alterados, incluindo as verificações locais de multiplayer. Contando o último resultado de cada caso pelo nome, foram 485 aprovações, 22 falhas e um teste de Supabase em ambiente externo pulado. É um consolidado de rodadas, sem uma segunda execução integral do zero.
- As [22 falhas restantes](ponte-e-inclinacoes/pendencias.txt) já aparecem no [registro anterior](alem-da-rodovia/falhas-preexistentes.txt). Entre elas, a frenagem com o motor apagado mediu aproximadamente 7,21 m/s² antes e depois, abaixo dos 8 m/s² exigidos por esse teste. Mantive a calibração do freio. O teste de descida com o motor funcionando e as comparações de frenagem por inclinação passaram.
- Corrigi três situações de teste. O teste de obstáculos agora distingue pilares abaixo da pista de bloqueios na via. A comparação de frenagem usa um plano inclinado durante o percurso inteiro. A calibração de distância continua na estrada original. Em uma simulação adicional de 80 km/h em plano perfeitamente horizontal, a Pop parou em 28,5 m, meio metro abaixo da faixa usada para a estrada original. O teste de grau agora mede a desaceleração a partir da queda, antes de a moto parar. Na simulação em plano contínuo, as duas versões caíram na mesma atualização e a 5,70 m/s.
- A orientação do tráfego é calculada no cliente. A simulação compartilhada mantém o formato dos pacotes, a trajetória, os limites e as decisões de condução. O teste de multiplayer foi local. Não publiquei em servidor externo.

## Arquivos desta revisão

| Área | Arquivos |
| --- | --- |
| Superfície e ponte | `src/reservoir-bridge.ts`, `src/interior-terrain.ts`, `src/terrain.ts`, `src/horizon-roads.ts`, `src/interior-scenery.ts` |
| Tráfego | `src/traffic-suspension.ts`, `src/traffic-car.ts`, `src/traffic-truck.ts`, `src/traffic-view.ts`, `server/traffic-lanes.json` |
| Moto e ponto de teste | `src/vertical-physics.ts`, `src/suspension.ts`, `src/riding.ts`, `src/vehicle-models.ts`, `src/main.ts` |
| Verificação | `tests/grade-contact.test.ts`, `tests/reservoir-bridge.test.ts`, `tests/alem-da-rodovia.test.ts`, `tests/traction.test.ts`, `tests/update01.test.ts` |
