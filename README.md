# Pé na Estrada

## Celular

Durante o passeio, pressione **N**, toque no ícone ao lado da pausa ou escolha **Celular** no menu de pausa. Use **Esc** para voltar. O banco, o GPS e o guincho usam os mesmos dados e serviços do passeio.

Em **Câmera**, use **W/S** para avançar e recuar, **A/D** para ir aos lados e **E/Q** para subir e descer. Também é possível segurar os botões na tela. Use **Centralizar** para voltar ao ponto inicial. Arraste o visor, selecione 1×, 2× ou 3× e toque em **Tirar foto**. Use **Baixar foto** antes de sair para guardar o JPEG sem o HUD.

Em **Monetra → Pix**, o Monetra permite enviar dinheiro do jogo entre contas Cloud. Abra o app para receber, copiar a chave ou consultar o extrato. O recurso exige a [migração 019](supabase/migrations/019_monetra_pix.sql) após a 018. Consulte os limites em [CLOUD.md](CLOUD.md).

Em **Trabalhos**, escolha uma profissão para traçar a rota até o ponto mais próximo. Aceite o serviço no local. Também dá para gerenciar entregas e expedições pelo celular. **Classificados** mostra as mesmas ofertas da aba **Usadas** da concessionária. A cada 30 minutos, chegam até cinco veículos com quilometragens e defeitos diferentes.

Abra **Ver laudo e orçamento** para avaliar o investimento. O lucro estimado é a oferta de revenda com motor, freios e pneus restaurados a 100% menos o preço de compra e os três reparos sem seguro. Rodar com a moto, fazer outros serviços ou usar o seguro pode alterar o resultado. Compre à vista, retire a moto na garagem e faça os reparos na oficina. Depois, guarde a moto, troque de veículo e abra **Concessionária → Vender**.

**Tempo** mostra as próximas seis horas do jogo na sua localização.

## Banco e calendário

Em **Celular → Monetra → Conta**, deposite dinheiro da carteira para pagar parcelas e seguros. Use **Sacar** para voltar a ter dinheiro em espécie. As compras e entradas saem da carteira. O saldo anterior continua nela.

O calendário começa em 1º de janeiro de 2026. O dia vai das 06h às 18h em 40 minutos reais. A noite vai das 18h às 06h em 20 minutos. O ciclo completo dura uma hora de passeio. A pausa e o jogo fechado não avançam a data. Dormir no solo adianta seis horas. No multiplayer, a data financeira acompanha seu tempo de jogo e o horário do cenário continua compartilhado.

- Na concessionária de motos novas ou na entrada de uma casa à venda, abra **Financiar**. A entrada é de 20%. Escolha 4, 8 ou 12 parcelas semanais com juros simples de 5% por semana sobre o valor financiado.
- Em **Calendário**, selecione um dia sublinhado para ver os compromissos. Na agenda abaixo do mês, pague manualmente ou adiante parcelas. Parcelas em atraso impedem novos financiamentos. Quite a moto antes de vendê-la.
- Em **Conta** ou **Calendário**, ative o débito automático separadamente para cada financiamento. O banco paga as parcelas no vencimento e tenta quitar as atrasadas assim que houver saldo suficiente, incluindo multas. A carteira não é usada. Desative a opção para voltar ao pagamento manual.
- Casas não geram contas de água ou luz. Em **Monetra → Patrimônio**, alugue casas mantendo pelo menos uma livre. A garagem continua disponível. A cada sete dias do jogo, o banco deposita automaticamente 2% do preço da casa ou R$ 200 pela Vila do Ipê. O contrato continua até o despejo. Os depósitos entram antes dos débitos automáticos do dia.
- O seguro custa R$ 120 por moto por sete dias. A cobertura dá 50% de desconto no guincho e nos reparos de componentes.
- Em **Celular → Guincho**, escolha a bomba ou a oficina do posto mais próximo e confirme o preço. O transporte imediato leva você e a moto, com o motor desligado. A carteira paga R$ 80 mais R$ 6 por km em linha reta, com arredondamento para cima após o desconto. Abastecimento e reparos são cobrados à parte. Fique perto da moto, sem garupa, encerre trabalhos ativos e pause a expedição antes de chamar.

Cada parcela de financiamento vencida recebe uma multa única de 2% a partir do dia seguinte ao vencimento. O banco mostra o total com multa. O próximo vencimento mantém a data original, então confira se ainda há parcelas atrasadas.

A partir do primeiro dia de atraso, parar em uma blitz com a moto financiada leva à apreensão. No sétimo dia de atraso do calendário do jogo, o recolhimento é automático, inclusive ao dormir ou abrir um save atrasado. O trabalho com a moto é cancelado, mas o contrato, o seguro e as melhorias são preservados. Pague as parcelas vencidas e as respectivas multas no Monetra para liberar a moto na garagem. Casas, bicicleta e Saveiro ficam fora dessa regra.

### Publicação de mudanças no Moto Trail Cloud

Antes de publicar o cliente, confira no Supabase de destino as migrações e os limites efetivos das funções alteradas. Aplique as migrações pendentes na ordem e valide os limites com consultas sem gravação. Registre o resultado junto com o deploy. O push do cliente não aplica SQL.

A [migração 045](supabase/migrations/045_ml125.sql) mantém a chave `urban` da ML 125 e eleva a capacidade para 12 litros em `moto_valid_data` e `settled_purchase`. Verifique se 3 e 12 litros são aceitos e 12,01 é recusado. Para testar o reenvio de um abastecimento pendente em banco local, rode `node --import tsx --test --test-name-pattern="045:" tests/cloud-offline.test.ts`.

Para contas do Moto Trail Cloud, aplique a [migração 006](supabase/migrations/006_finance.sql) após a 005, seguida da [007](supabase/migrations/007_overdue_loans.sql), da [008](supabase/migrations/008_economy.sql), da [009](supabase/migrations/009_ktm450.sql), da [010](supabase/migrations/010_ktm450_price.sql), da [011](supabase/migrations/011_home_rentals.sql), da [012](supabase/migrations/012_autopay.sql), da [013](supabase/migrations/013_recurring_rent.sql), da [014](supabase/migrations/014_parking.sql), da [015](supabase/migrations/015_double_rent.sql), da [016](supabase/migrations/016_shared_freight.sql), da [017](supabase/migrations/017_harley.sql) e da [018](supabase/migrations/018_conflict_recovery.sql). Consulte [CLOUD.md](CLOUD.md).


Jogo de exploração solo e multiplayer em navegador, TypeScript + Three.js + Vite. Projeto independente, sem vínculo com os fabricantes das referências.

## Executar

Node.js 22.12+ e npm:

```sh
npm install
npm run dev
```

Abra o endereço indicado pelo Vite. `npm run build` gera `dist/` para servir por HTTP. `npm test` executa os testes. Sons são locais e acompanham o build; o jogo não depende de hotlinks de áudio.

## Pilotagem e câmeras

O Simcade é o único modelo de pilotagem. A aderência de cada roda, a transferência de peso e a curva de torque da moto influenciam as curvas, a frenagem e a aceleração. O câmbio pode ser manual ou automático. Segure Shift ou RB para acionar a embreagem. Os saves antigos mantêm a escolha de câmbio e descartam os antigos seletores de física.

| Ação | Teclado / mouse | Controle padrão Xbox / equivalente |
| --- | --- | --- |
| Acelerar | W / ↑ | RT / R2 |
| Frear | S / ↓ | LT / L2 |
| Virar | A/D ou ←/→ | Analógico esquerdo |
| Empurrar para trás | Segurar Q | Segurar B / círculo |
| Alternar primeira/terceira pessoa | C | Y / triângulo |
| Olhar | Arrastar cenário | Analógico direito |
| Interagir (abastecer, oficina, conveniência, conversas, carona e assistência) | F | A (Xbox) / ✕ (PlayStation) |
| Lavar a moto junto à mangueira | Segurar F | Segurar A / ✕ |
| Buzina | H | LB / L1 |
| Farol na moto (segure para ligar ou desligar, toque para alternar alto e baixo) | L | Direcional → |
| Empurrar ou soltar a moto a pé | P | Direcional → |
| Subir / reduzir marcha (câmbio manual) | PageUp / PageDown | Direcional ↑ / ↓ |
| Pausa | Esc ou botão da tela | Start / Options |
| Continuar | Botão do menu | A / cruz |
| Escolher moto na pausa | Seletor | Direcional ←/→ |
| Recuperar na estrada | R | Botão do menu pela interface |
| Celular | Toque nas setas, freio e acelerador na tela | — |

Empurrar primeiro freia se estiver em movimento e depois recua a cerca de 4 km/h. Soltar interrompe o recuo suavemente. Não é marcha à ré motorizada. É possível sair de uma colisão recuando, inclusive de uma pequena sobreposição com um obstáculo.

No celular, segure Ré para empurrar a moto para trás; solte para interromper. O botão de abastecimento aparece apenas próximo a um posto e exige que a moto esteja parada. A interface touch reduz os controles e indicadores conforme o tamanho da tela.

O retrovisor virtual mostra a estrada atrás da moto durante o passeio. Ative ou desative em Configurações; a atualização inicial é de 20 FPS em 512 × 256, com opções de 10–30 FPS e 256 × 128 a 768 × 384. A captura usa uma câmera traseira e `WebGLRenderTarget`, composta no canvas principal para evitar outro contexto WebGL.

Controle usa Gamepad API com `mapping=standard`, gatilhos analógicos, zona morta e sensibilidade ajustáveis em Configurações → Controle e comandos. Pressione um botão para o navegador reconhecer o controle. Na primeira abertura, clique em Pegar a estrada para autorizar áudio; alguns navegadores não tratam um botão do gamepad como autorização de áudio. Desconexão durante o passeio pausa o jogo. Controles sem mapeamento padrão ainda não têm remapeamento manual.

Em Configurações, escolha câmbio automático ou manual e ative opcionalmente a inclinação automática para frente; as preferências são salvas localmente. Com a inclinação automática, a postura avança progressivamente conforme a velocidade aumenta. No automático, as marchas são controladas pelo RPM e pela velocidade. No manual, use PageUp/PageDown ou direcional ↑/↓ no controle; reduções que excederiam o limite de RPM são recusadas. Inclinar o corpo para frente reduz progressivamente o arrasto do ar, sem aumentar o limite individual de velocidade da moto.

Para pegar no tranco numa moto compatível, desça com o motor desligado e use **P** para empurrar. No câmbio automático, segurar a embreagem engata a segunda marcha. No manual, selecione a segunda primeiro. Ganhe a velocidade indicada no HUD e solte a embreagem para tentar a partida.

## Cinco opções de moto

Seletores no menu inicial e na pausa; escolha salva localmente. Trocar de moto preserva o local e zera a velocidade.

- Harley-Davidson Seventy-Two 2015, com cinco marchas e som da Africa Twin quatro semitons mais grave. Modelo [Harley-davidson_2015](https://sketchfab.com/3d-models/harley-davidson-2015-c77d0f5f45ae43f3a2cc4abbe8a3b16d) de [Dakta.Grower.Nzl](https://sketchfab.com/Dakta.Grower.Nzl), sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Conversão, escala, materiais e articulação adaptados para o jogo com tools/pack_harley.py.
- KTM 450 EXC de enduro com seis marchas e som provisório da Sahara.
- Honda CG 150 2008: placeholder de rua com tanque, farol redondo e rodas raiadas; ajuste de jogo até 132 km/h.
- Pop 110i ES: aproximação estilizada, ajuste de jogo até 115 km/h.
- Cub clássica: amarela, escudo creme, banco curto marrom, bagageiro, rodas raiadas e farol redondo; até 82,8 km/h.
- Honda ML 125 de 1987 com motor OHV de 124 cm³, 11 cv, cinco marchas e tanque de 12 L. Atinge cerca de 115 km/h na simulação.
- Vespa com câmbio automático, 42 kg e velocidade máxima original de cerca de 65 km/h.

Todos são modelos procedurais estilizados, não réplicas dimensionais certificadas. Valores de desempenho e transmissão são ajustes de jogo, não fichas técnicas dos veículos fotografados. Não foi inferido um ano específico para as três referências novas. Os modelos possuem geometria distinta e recursos GPU são descartados ao trocar.

## Estilos do personagem

Em **Personagem e capacete** ou **Configurações → Outros**, escolha um dos quatro tons de pele, a parte de cima, a parte de baixo, os calçados, as luvas e o capacete. Os shorts têm barra até o joelho e a personagem feminina também pode usar shorts curtos. Use **Girar** para ver o caimento e ajuste as cores por peça. As escolhas ficam salvas no perfil.

Em **Mochila**, escolha **Pequena**, **Média**, **Grande**, **Entregador**, **Viajeiro** ou **Sem mochila**, com qualquer parte de cima. A prévia mostra as costas ao trocar o modelo. As mochilas são cosméticas e não alteram a capacidade de carga. Para que outros jogadores vejam os estilos, use a versão atualizada do cliente e do servidor. Clientes antigos enviam apenas os campos anteriores e recebem o visual original por padrão.

## Fretes simultâneos

Nos depósitos, aceite documentos (2 kg), ferramentas (4 kg) e caixas de mantimentos (8 kg) até preencher a capacidade da moto. Um baú de 12 kg comporta, por exemplo, uma caixa e um pacote de ferramentas. Cada entrega libera espaço e paga separadamente. Pare em qualquer destino para entregar ou abra **Pausa → Viagens e carga** para priorizar uma rota no GPS ou cancelar apenas uma entrega. Profissões e pedidos de motociclistas continuam individuais. A troca de sessão cancela toda a carga.

## Filtros do GPS

Abra o mapa com **M** e use **Filtrar** para exibir uma categoria na lista, no mapa e no minimapa. Escolha um destino e um percurso e clique em **Traçar rota**. Trocar o filtro preserva a rota ativa. Selecione **Todos** para voltar a marcar pontos livres.

## Profissões e necessidades

Abra **M** e procure a profissão pelo local. O ponto de mototáxi, o restaurante, os Correios e a agência de turismo ficam nas vilas. Para trabalhar como mecânico, vá à oficina e escolha **Trabalhar como mecânico**. Pare na frente do estabelecimento e pressione **F** (ou **A / ✕** no controle). Os depósitos oferecem fretes e expedições. Siga os marcadores dourados do GPS. A recompensa entra depois da última etapa. Para cancelar, abra **Viagens e carga** no menu de pausa.

- **Mototáxi** leva um passageiro até a vila. A garupa precisa estar livre e o Caramelo sai do banco durante a corrida.
- **Entregador de comida** ganha 5% de bônus por pontualidade. O prazo continua correndo durante a pausa.
- **Carteiro** entrega cartas em três endereços.
- **Mecânico** retira uma peça na oficina. No destino, desça da moto e use **F** para escolher o reparo de acordo com o defeito.
- **Guia de expedições** faz três paradas turísticas. Desça da moto em cada uma.

No menu de pausa, abra **Mochila e necessidades** para consumir itens ou desativar o sistema. A mochila comporta oito itens. Compre água, marmitas e café nas conveniências dos postos e no cardápio dos restaurantes das vilas. O café alivia o cansaço por cinco minutos de jogo ativo. Fome ou sede acima de 85% e energia abaixo de 15% reduzem o ritmo da caminhada.

Use **F** na sala de uma casa sua para comer, beber, descansar no sofá ou tomar banho e limpar a roupa. No modo solo, descansar no sofá adianta 4 horas e garante pelo menos 70% de energia. Dormir na cama adianta 6 horas e recupera toda a energia.

Abaixo de 25% de energia, a visão começa a fechar. O café suspende a sonolência por cinco minutos. Com energia zerada, você perde até R$ 1.000 e acorda com 100% de energia, 90% de fome e 90% de sede. A moto acompanha você até a casa mais próxima. Se ela estiver à venda, você acorda na entrada. No modo solo, passam seis horas. Durante uma carona entre jogadores, o apagão aguarda o fim da carona.

## Costa da Brisa

Use **Mapa → Cidades e vilas → Costa da Brisa**. A cidade tem três acessos pela Estrada da Brisa, a Avenida Beira-Mar, a Rua das Palmeiras e um calçadão na Praia da Brisa. Procure os quatro pontos de trabalho nas fachadas da avenida.

A casa de praia custa **R$ 75.000**. Compre na entrada usando **F**. O portão externo e o portão da garagem abrem automaticamente. As duas vagas aceitam duas motos suas ou uma de cada jogador da sala.

## Casas e garagens

A casa da Vila do Ipê já é sua. Em São Bento do Horizonte, há uma casa com garagem na Avenida do Agreste, perto da praça, por R$ 36.000. Abra o mapa com **M** para encontrar as outras casas à venda. Vá a pé até a fachada e pressione **F** (ou **A / ✕** no controle) para consultar o preço e comprar. A compra libera as duas entradas e fica salva na carreira.

No modo solo, aproxime-se da cama no quarto, pressione **F** e escolha **Dormir 6 horas**. Cama e sofá só funcionam no modo solo. A concessionária compra e vende motos.

No multiplayer, você pode visitar a casa de outro jogador da sala enquanto ele estiver dentro e as portas estiverem abertas. A placa mostra **VISITA**. Use **F** na sala para comer, beber água ou tomar banho. Na garagem, cada jogador pode guardar, puxar e trocar apenas as próprias motos. Quando o último dono presente sair ou desconectar, os visitantes voltam à entrada e as motos estacionadas dos visitantes voltam às respectivas coleções.

Entre a pé na garagem, pressione **F** (ou **A / ✕** no controle) e escolha **Puxar moto**. A moto aparece na primeira vaga livre. As casas comuns têm uma vaga e a Costa da Brisa tem duas. Para devolver uma moto, pare dentro da faixa amarela e desça ou solte a moto depois de empurrá-la. O cavalete baixa automaticamente. Aproxime-se e use **V** para montar ou **P** para empurrar. Use **Guardar moto** na vaga ou a até 8 m dela para devolver a moto à coleção. **Trocar moto** coloca outra moto guardada na mesma vaga, mesmo com a garagem cheia.

A coleção mostra a localização de cada moto. **Transportar para esta garagem** custa R$ 10 mais R$ 4 por quilômetro em linha reta, com o total arredondado para cima em reais. Confira o preço antes de confirmar o débito na carteira. Conclua o serviço ativo antes de mover a moto do trabalho pelo menu.

As posições do solo ficam no save. Cada sala online tem sua própria distribuição de motos. As vagas são compartilhadas e o menu identifica o dono. A desconexão libera os espaços. Se outra moto ocupar a vaga antes da reconexão, a sua volta para a coleção. A identidade de cada moto combina o dono e o modelo, pois a coleção permite uma unidade de cada modelo.

## Mundo e áudio

### Clima dinâmico

O tempo muda automaticamente no solo e no multiplayer. Cada intervalo de 14 minutos reais tem uma frente de chuva com início, duração e intensidade variáveis. A chuva dura de 2min35s a 4min50s. A sala usa o relógio do servidor, inclusive para quem entra com a chuva em andamento. A neblina da madrugada depende da altitude.

Observe o ícone ao lado do relógio. Depois que a chuva passa, as poças diminuem e a aderência volta aos poucos. Na terra molhada, a moto enfrenta mais resistência e acumula sujeira mais rápido. Em primeira pessoa, a cobertura das bombas de combustível protege a viseira das gotas. O controle **Ambiente** regula chuva e trovões. A preferência de movimento reduzido do sistema desativa os clarões.

Para conferir no servidor de desenvolvimento em solo, use `?weather=storm&hour=12`, `?weather=rain&hour=22`, `?weather=fog&hour=6`, `?weather=drying` ou `?weather=clear`. Remova os parâmetros para voltar ao ciclo automático. Os testes específicos ficam em `tests/weather.test.ts`.

### Estradas e exploração

Circuito contínuo de aproximadamente 20,1 km, medido em metros no terreno, em um vale de 16 × 16 km. Curvas em S, serra com subidas e descidas, quatro vilas e cinco postos. Quatro ligações asfaltadas atravessam o interior; cinco trilhas de terra somam aproximadamente 8,6 km. Fazenda, camping, cachoeira cenográfica, lago e três pontes sobre um rio contínuo. O traçado parte do conceito aprovado em artifacts/map-v5/conceito-aprovado.png. Terreno em trechos de 256 m carregados ao redor da moto; vegetação instanciada, estrada dividida para descarte de trechos fora da câmera. Edificações com fundações, áreas niveladas e acessos; sinalização legível dos dois lados. Minimapa com asfalto, terra tracejada, rio, postos e posição. O HUD identifica a estrada atual; a distância ao posto mais próximo é em linha reta. Terra tem menos aderência, frenagem mais longa e resistência maior. A recuperação procura a estrada mais próxima de toda a rede. Água profunda bloqueia a moto, mas os tabuleiros das pontes permitem atravessar.

Exploração: o botão **Locais** no topo lista todos os pontos de interesse, marcando os descobertos e os que faltam. A primeira descoberta é salva localmente e toca um breve sinal musical apenas no próprio jogo; revisitar locais ou conectar-se a outros jogadores não retransmite o áudio.

Gasolina: tanques separados por moto, salvos a cada cinco segundos e ao pausar/sair. Um circuito consome aproximadamente metade do tanque em ritmo normal. Velocidade, aceleração e subida aumentam o consumo; empurrar não gasta. Pare perto da bomba, desça da moto e aperte F ou A / ✕. Escolha R$ 10, R$ 20, R$ 50 ou **Completar tanque** para conferir o volume antes de confirmar o pagamento. Você também pode digitar o valor em reais ou ajustar com o direcional em passos de R$ 1,00. A bomba mostra o volume com duas casas decimais e limita a compra pelo saldo da carteira e pelo espaço no tanque. Postos separados por cerca de 4 km. Se esvaziar, o menu de pausa oferece 0,7 L de emergência; não é necessário resetar a posição. Recuperar ou trocar de moto não enche o tanque.

Partículas leves saem do pneu traseiro em movimento: poeira marrom na terra e fragmentos verdes na grama. A emissão acompanha a velocidade, cessa ao parar e é limitada a um pool reutilizável de 96 partículas; ao trocar de superfície, o efeito anterior é limpo.

Áudio gravado CC0 da BigSoundBank: motor, aceleração, vento e buzina. Loops editados localmente em mono 22.050 Hz, com remoção de DC, filtragem, normalização e emendas suavizadas. Duas camadas por motor; crossfade por carga, reprodução suavizada por rotação/marcha e perfis de timbre por moto. Vespa usa gravação-base diferente. Não há oscilador sintetizando motor, vento ou buzina. Os sons não são gravações autênticas de cada modelo. Veja CREDITS.md.

## Organização

- `terrain.ts`, `world.ts`: superfície e cenário.
- `vehicles.ts`: cadastro e ajustes; `vehicle.ts`: Pop; `vehicle-models.ts`: demais modelos e descarte.
- `riding.ts`: movimento, recuo e colisão; `input.ts`: gamepad.
- `camera.ts`: primeira/terceira pessoa; `audio.ts`: reprodução e mixagem.
- `main.ts`, `interface.ts`, `style.css`: integração e menus; `exploration.ts`: progresso e lista de locais; `audio.ts`: efeitos locais e mixagem; `rear-view-mirror.ts`: câmera e captura traseira; `tire-particles.ts`: partículas reutilizáveis por superfície; `persistence.ts`: preferências locais.
- `network.ts`, `remote-riders.ts` e `server/`: salas e sincronização multiplayer.
- `tools/prepare_audio.py`: reproduz o processamento a partir de `tools/audio-originals/`. Originais não entram no build público.

## Limitações

Sem suspensão independente rígida, quedas, garagem de acessórios ou diário persistente. Faróis automáticos e ciclo dia/noite estão disponíveis no UPDATE 01. O retrovisor virtual reflete a cena; o painel 3D é ilustrativo e a velocidade real do jogo está no HUD. Na primeira pessoa, apenas a cabeça e o pescoço do próprio piloto ficam ocultos; braços e pernas permanecem visíveis. Sons e ergonomia ainda precisam de avaliação humana. Gamepad físico e FPS no Vivobook de referência não foram medidos.

TESTING.md registra o que efetivamente foi validado. Para vistoria local, `?inspect=posto`, `?inspect=mirante`, `?inspect=ponte`, `?inspect=terra`, `?inspect=centro`, `?inspect=camping` e `?inspect=cachoeira` no servidor de desenvolvimento; pontos de início de teste são eliminados do build de produção.

## Multiplayer

Salas reais para quatro pessoas, convite, apelidos, modelos remotos interpolados, reconexão e servidor persistente. Execute `npm run server` junto com `npm run dev`. Para compartilhar pela internet, siga **ONLINE.md**: frontend Vercel + backend Node com armazenamento persistente. Enviar somente o frontend à Vercel não publica o servidor. `npm run test:online` testa sessões WebSocket independentes e reinício do servidor.


## Revisão gráfica

Terreno carregado por trechos, estradas, motos e construções recebem sombras. Sol quente com luz ambiente mais equilibrada e céu em degradê. Texturas procedurais locais de grama, asfalto, terra e água, com relevo de material e UVs em metros para não esticar ao longo das estradas. Nenhum download de textura nem dependência de hotlink.

Todos os presets mantêm sombras próximas: Baixo 1024/32 m, Médio 2048/55 m, Alto 4096/80 m (resolução limitada à capacidade da GPU). O volume das sombras acompanha a moto. A revisão atual usa protocolo v7; publique frontend e servidor juntos.

## Revisão v6: piloto, motos e litoral

Veja [REVISAO-V6.md](REVISAO-V6.md) para as sete melhorias, parâmetros ajustáveis, testes manuais, arquivos e placeholders. Agora são cinco motos (incluindo a CG 150 2008), pintura por moto, piloto animado, primeira pessoa com reações, biomas e a Estrada da Brisa até a praia. Essa revisão anterior usava `vale-horizonte-v6`; o UPDATE 01 abaixo usa v7.

## UPDATE 01 — postura, giro e dia/noite

Veja [UPDATE-01.md](UPDATE-01.md) para comandos, limites, ajustes e roteiro de testes. Analógico esquerdo vertical (ou I/K) controla a postura: inclinar para frente reduz o arrasto aerodinâmico; para empinar, incline para trás, acelere com a embreagem apertada (Shift, RB ou EMB) e solte a embreagem de uma vez. Nas motos fortes, basta inclinar para trás e acelerar com torque suficiente. O limite de velocidade é fixo por moto. Há câmbio manual ou automático, corte de giro integrado às marchas, ciclo de 24 minutos com faróis automáticos e consumo 10% maior. Cliente e servidor usam `vale-horizonte-v7`.

### Drift

Segure Espaço ou R3 para travar a roda traseira. Esterce em movimento para derrapar. Solte para liberar o freio e voltar a acelerar. Se R3 controla a postura, use L3. No touch, segure Derrapar.

### Lava-jato e oficina

No mapa (M), escolha **Lava-jato** seguido do nome do posto. Estacione na área sinalizada, desça (V) e caminhe até a mangueira. Segure **F** no teclado, **A / ✕** no controle ou **Lavar** na tela. O jato percorre a moto automaticamente e você pode arrastar para mirar. Soltar o comando interrompe a lavagem sem perder a limpeza feita. O lava-jato limpa apenas a moto. Para limpar a roupa, use **Tomar banho e lavar a roupa** na sala de casa.

Pare na **Oficina**, pressione **F** ou toque no botão da oficina e escolha **Personalizar**. Gire a prévia para conferir a pintura, o acabamento, os frisos e a cor do baú instalado. O preço mostrado cobre o pacote visual e só é cobrado ao aplicar a pintura. Para instalar um baú, abra **Serviços**.
