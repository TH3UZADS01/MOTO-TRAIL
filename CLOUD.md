# Moto Trail Cloud · Contas e sincronização do progresso

O menu principal e o menu de pausa abrem **Moto Trail Cloud**. O visitante pode começar o passeio diretamente. No controle, Y ou triângulo abre o painel a partir desses menus, o direcional percorre os campos, A ou X seleciona e Start fecha. A entrada de texto usa o teclado do dispositivo.

## Mercado de usadas

Aplique `supabase/migrations/060_used_motorcycle_market.sql` após a 059. A função gera até cinco ofertas por conta a cada 30 minutos. Os anúncios ativos mantêm os preços originais até vencerem. O servidor confere o preço, o estado do veículo e o consumo do anúncio na compra.

## Apreensão de motos

Aplique `supabase/migrations/059_motorcycle_impound.sql` após a 058 antes de publicar o cliente atualizado. A migração mantém os contratos e permite pagar parcelas com mais de 14 dias de atraso. Atualize também o servidor das salas para sincronizar o recolhimento dos veículos online.

## Compra de moto com cor da concessionária

Depois da 043, aplique `supabase/migrations/044_dealership_color.sql` no SQL Editor do Supabase. A migração permite que a compra de uma moto nova inclua a cor escolhida na prévia. Ela mantém a cobrança da oficina e não altera os saves existentes.

Se a compra ficou pendente, guarde o backup de recuperação e compare as duas versões. Quando a cópia deste dispositivo tiver o progresso desejado, escolha **Manter progresso deste dispositivo** após aplicar a migração. Confira o salvamento confirmado antes de trocar de dispositivo.

## Ativar o serviço

1. Crie um projeto Supabase dedicado ao jogo. Em **Project Settings → API Keys**, copie a chave **publishable**. Copie a URL HTTPS do projeto no painel **Connect**.
2. Faça backup do banco e aplique as migrações de `supabase/migrations/` em ordem. No SQL Editor do projeto correto, execute apenas os arquivos que faltam. Se já aplicou 001 a 005, execute uma única vez `006_finance.sql` e depois `007_overdue_loans.sql`. Após a 007, aplique `008_economy.sql` para os novos juros e pagamentos. Em seguida, aplique `009_ktm450.sql` para habilitar a KTM no catálogo e no salvamento. Depois, aplique `010_ktm450_price.sql` para atualizar o preço da KTM para R$ 30.000. Aplique `011_home_rentals.sql` antes de usar os novos contratos de aluguel e despejos. Sincronize as operações pendentes na versão anterior antes de aplicar `012_autopay.sql`. A 012 habilita o débito automático por financiamento e desativa as cobranças de água e luz, preservando o histórico dos saves. Para depósitos semanais automáticos de aluguel, aplique `013_recurring_rent.sql` depois da 012. Aplique `014_parking.sql` após a 013 e atualize cliente e servidor multiplayer juntos para habilitar a garagem e os transportes. Sincronize os pagamentos pendentes e aplique `015_double_rent.sql` após a 014 para dobrar os aluguéis. Antes de aceitar fretes simultâneos, aplique `016_shared_freight.sql` depois da 015 para validar entregas com trechos compartilhados. Para liberar a Harley-Davidson no catálogo, aplique `017_harley.sql` após a 016. Se estiver na 004, aplique primeiro `005_life_progress.sql`. Se estiver na 003, aplique primeiro `004_progress_rewards.sql` uma única vez. Mantenha a Data API habilitada para `public` e mantenha `moto_private` fora dos esquemas expostos.
3. Em **Authentication → Sign In / Providers**, habilite o provedor **Email**, o cadastro e a confirmação de e-mail. Configure o mínimo de oito caracteres. O e-mail identifica a conta. O nome de usuário é um nome de exibição e pode se repetir.
4. Em **Authentication → URL Configuration**, defina a Site URL com a origem HTTPS do jogo. Para desenvolvimento, use uma instância de teste com a origem local. Os dois fluxos do jogo usam códigos digitados pelo jogador.
5. Em **Authentication → Email Templates**, edite **Confirm signup** e **Reset password**. Inclua o código numérico em ambos os corpos. Por exemplo, use `<p>Seu código do Moto Trail é <strong>{{ .Token }}</strong>.</p>`. Remova o link padrão desses dois modelos para o jogador seguir o fluxo do painel. Configure o SMTP do projeto com remetente verificado para entrega aos jogadores. [Senhas e recuperação](https://supabase.com/docs/guides/auth/passwords) · [Modelos de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates)
6. Na raiz do jogo, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Preserve o valor de `VITE_MULTIPLAYER_URL` do seu ambiente. Instale com `npm ci` e execute `npm run dev`. Na Vercel, cadastre as duas variáveis públicas e gere um novo build. As credenciais de SMTP ficam no Supabase. O build recusa uma chave administrativa na configuração pública. Mantenha segredos fora de todas as variáveis `VITE_*`. [Chaves da API Supabase](https://supabase.com/docs/guides/api/api-keys)
7. Para conferir a instalação, use uma caixa de e-mail de teste. Crie a conta com um visitante que já tenha progresso, confirme o código e confira a data da cópia no painel. Teste sair, entrar novamente e redefinir a senha com um segundo código. Em outro perfil do navegador, confirme que o saldo local e a cópia remota são apresentados separadamente. O multiplayer continua usando o servidor Node e seu endpoint WebSocket.

## Progresso local e remoto

O visitante conserva as chaves de salvamento da Fase 1. Cada conta tem chaves locais próprias com o prefixo `moto-trail-account:<id>:`. A sessão de autenticação é gerenciada pelo SDK do Supabase, separada do save. O SDK persiste a sessão no navegador e renova as credenciais. Senhas e códigos de confirmação só são usados nos formulários e nas chamadas ao Auth. [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)

Ao entrar em uma conta com progresso, o jogo carrega a revisão da nuvem e tenta enviar a fila existente daquela conta. Na primeira vinculação de uma conta vazia, o jogo guarda um backup e envia o progresso inicial. Um visitante já vinculado a outra conta fica separado. Sair da conta volta ao visitante.

## Conflitos e recuperação

Mantenha a [018](supabase/migrations/018_conflict_recovery.sql) para clientes anteriores. Após a 022, aplique [023_replace_progress.sql](supabase/migrations/023_replace_progress.sql) antes de publicar o cliente atualizado. A migração adiciona a função `moto_replace_progress` sem modificar os saves existentes.

1. No dispositivo com a cópia pendente, abra **Moto Trail Cloud** no modo solo, fora de um frete. **Sincronizar agora** consulta a conta e tenta concluir a fila compatível. Se houver conflito, baixe uma cópia pendente e compare as datas, revisões, saldos e progresso. Os horários dos aparelhos servem apenas de referência.
2. Confirme **Manter progresso deste dispositivo** para substituir a nuvem pela cópia local inteira ou **Carregar progresso da nuvem** para abrir a cópia confirmada ao reiniciar. Uma alteração em qualquer lado exige nova conferência. O jogo guarda a versão substituída no navegador antes da troca.
3. Em **Restaurar backup de recuperação**, escolha uma cópia local ou importe um JSON do mesmo progresso. Confira os dados e confirme a restauração. A fila de operações pode estar incompleta ou ausente.

O servidor verifica a sessão de escrita, a revisão exibida, o identificador do progresso e o formato do save. A substituição explícita é uma importação em uma única revisão. Ela confia nos dados de jogo da cópia escolhida, inclusive dinheiro e inventário, sem revalidar a origem de cada ganho. Saldos e inventários não são somados. O histórico do Pix e os recibos permanecem no servidor. Fretes importados não geram limite de transferência e a distância pendente para validar entregas é zerada. O salvamento normal continua validando cada operação com `moto_commit`. Se a conexão cair após o envio, reabra o jogo conectado para conferir a confirmação antes de tentar de novo.

## Retrovisores na oficina

Após a 023, aplique [024_workshop_mirrors.sql](supabase/migrations/024_workshop_mirrors.sql) antes de publicar a oficina atualizada. A troca do par entra no serviço de personalização visual da moto. O campo opcional `mirrors` identifica o par da R 1200 GS. Sem esse campo, o jogo usa a configuração de fábrica. Atualize também o servidor multiplayer para que os outros pilotos vejam os retrovisores escolhidos.

## Pix do Monetra no celular

Após a 018, aplique [019_monetra_pix.sql](supabase/migrations/019_monetra_pix.sql). Cada conta com progresso recebe uma chave de jogo permanente. Somente o apelido do personagem e a chave aparecem na conferência. O Pix usa exclusivamente moeda fictícia.

Abra o celular com **N**. Em **Monetra → Conta**, deposite dinheiro na conta corrente. Em **Monetra → Pix**, copie a sua chave ou informe a chave do outro jogador e o valor. Confira o apelido antes de confirmar. A conta de destino pode estar offline. O valor entra quando o destinatário abre ou atualiza o Pix com o progresso sincronizado.

O saldo inicial importado tem origem não verificada. Cada entrega com recibo em `moto_private.deliveries` libera R$ 175 de limite. O limite aumenta com Pix recebidos, diminui com envios e nunca excede o saldo bancário. O servidor valida sessão, autorização de escrita e revisão antes de movimentar centavos inteiros. Se a conexão cair, confira o extrato antes de iniciar outro envio.

## Radares e multas

Após a 019, aplique [020_speeding.sql](supabase/migrations/020_speeding.sql) antes de publicar a atualização. A migração preserva as contas existentes. Um cliente antigo não consegue salvar por cima de um histórico de multas. Atualize o jogo nos demais dispositivos antes de continuar.

O jogo detecta a passagem pelo radar e registra a infração no progresso. O servidor confere a moto, a sequência do histórico e o débito do Monetra. A simulação da passagem e a velocidade medida ficam no cliente. O histórico conserva todas as pendências e até 20 multas pagas, priorizando as infrações mais recentes.

No celular, consulte o **DETRAN** e pague em **Monetra → Multas**. O valor tem 20% de desconto antes do vencimento e passa a ser integral no 14º dia após a infração.

## CNH e documentos

Após a 020, aplique [021_license.sql](supabase/migrations/021_license.sql) e a migração 022 abaixo. Atualize o jogo em todos os dispositivos da conta. Todos começam sem CNH, inclusive quem já tinha categoria A na versão anterior. A primeira aprovação na nova pista grava a habilitação de forma permanente. As multas antigas continuam no histórico.

Todos podem treinar gratuitamente em São Bento. A aprovação na primeira habilitação custa R$ 800 da carteira. O percurso é simulado no cliente. O servidor valida a transição da CNH, o débito e os pontos das multas novas. Aos 40 pontos, a suspensão dura sete dias do calendário do jogo ou até a aprovação na reciclagem gratuita. A pontuação volta a zero ao fim da suspensão. As dívidas continuam abertas até o pagamento.

O celular mostra a CNH e os documentos das motos em **DETRAN**. O jogo gera a foto com o modelo atual do piloto e a placa fictícia a partir do perfil e do modelo da moto. Esses dados visuais dispensam upload de imagens e cadastro adicional.

## Abordagens policiais

Após a 021, aplique [022_police.sql](supabase/migrations/022_police.sql) antes de jogar com a nova versão. Atualize todos os dispositivos. A migração mantém as multas de radar e acrescenta os tipos de autuação da polícia. O cliente simula a abordagem. O banco valida valores, pontos, suspensão e pagamentos.

Com o tráfego ativo, as viaturas usam os mesmos identificadores dos veículos da sala. As blitz alternam com os radares móveis conforme o dia do jogo, inclusive sem tráfego. A ordem de parada, a sirene e a conferência de documentos são individuais. O garupa não recebe a multa do condutor.

Cruzar um radar ativo por fora da pista até 16 m da borda gera multa de R$ 120 e 4 pontos para condutores habilitados, mesmo abaixo do limite. A infração substitui a de velocidade nessa passagem. Atualize também o servidor multiplayer com o novo código de tráfego e o arquivo de rotas para os veículos das salas reduzirem antes dos radares.

## Escrita e sessões simultâneas

A autenticação continua com o SDK do Supabase. A permissão para **gravar progresso** tem um ciclo próprio. O PostgreSQL associa o titular, o identificador do dispositivo e o `session_id` do JWT a uma autorização de 150 segundos. As operações de escrita também conferem se a sessão ainda existe em `auth.sessions`. O jogo a renova periodicamente enquanto está aberto. Se houver outro escritor, o painel oferece continuar neste dispositivo ou cancelar. A transferência explícita e cada gravação bloqueiam a mesma linha. Uma requisição do escritor anterior é recusada inclusive se já estava em trânsito. A notificação chega na próxima renovação ou tentativa de gravação. Dispositivos desconectados a recebem quando voltam. A saída da conta libera a autorização. O servidor reaproveita ou recolhe autorizações expiradas em lotes pequenos.

| Estrutura | Função |
| --- | --- |
| `public.moto_progress` | Uma cópia por titular, identificador único de progresso, revisão e data do banco. A origem do saldo importado permanece `local_unverified`. |
| `public.moto_progress_history` | Até cinco revisões anteriores para recuperação administrativa. |
| `moto_private.writers` | Autorização de escrita, prazo e limite de gravações. |
| `moto_private.used_market` | Lote vigente de motos usadas e prazo do banco. |
| `moto_private.receipts` | UUID da operação, titular, tipo e revisão confirmada. Os recibos econômicos persistem. Recibos de checkpoints antigos são podados. |

A RLS permite ler somente o próprio progresso. A vinculação inicial passa por `moto_link_progress` e exige uma sessão de e-mail. A chave primária por titular e a unicidade do identificador impedem uma segunda importação sobre o mesmo progresso. Os clientes usam `moto_commit` para atualizar a conta. O PostgreSQL valida sessão, revisão esperada, operação e resultado financeiro. A substituição da revisão, o histórico e o recibo fazem parte da mesma transação. O papel autenticado perdeu a gravação direta e a execução do RPC antigo. Mantenha os papéis administrativos e as credenciais do banco restritos à operação do serviço.

## Operações offline e economia

A conta mantém uma fila de recuperação no navegador. Mudanças são agrupadas por 1,8 segundo. Operações econômicas têm identificador único e são confirmadas na ordem. O navegador tenta enviar antes de sair e ao recuperar a conexão. Se a página fechar no meio da gravação, a próxima abertura compara a fila com o banco antes de repetir a operação. O horário de salvamento mostrado no painel só avança após confirmação.

| Operação | Regra aplicada na nuvem |
| --- | --- |
| Compra de moto nova | Tabela de preço, saldo suficiente, titularidade e requisitos da Cub. |
| Venda | Posse, pelo menos uma moto restante, moto em uso e avaliação pela quilometragem e conservação já registradas. |
| Compra de usada | O servidor emite até três ofertas por 30 minutos. A compra exige um anúncio válido e consome a oferta na mesma transação. |
| Baú, pneus, pintura e preparação | Componente compatível, peças já compradas, preço do serviço e efeito sobre a garagem. |
| Reparos e combustível | Preço do componente por modelo e ganho de condição, ou preço por litro e capacidade do tanque. O resgate de combustível exige o nível mínimo já registrado. |
| Uso normal | Quilometragem pode subir, peças podem se desgastar e combustível pode ser consumido. |
| Frete | O contador avança uma vez por entrega. O banco confere moto, distância, carga, valor, faixas de bônus e identificador da entrega. A distância tem margem para atalhos. |
| Expedição | O último ponto da expedição ativa permite receber o prêmio uma única vez. |
| Exploração | O banco confere os identificadores dos caramelos e a lista completa de locais para desbloquear a Cub. |

### Recuperar fretes pendentes da versão 003

Antes da migração 008, sincronize todas as operações pendentes com a versão anterior do jogo. Atualize o banco e o cliente juntos. A 008 preserva as parcelas e os aluguéis já registrados e altera os valores aceitos para novas compras, fretes, profissões e expedições. O frete mínimo passa a R$ 175 e as profissões mantêm os multiplicadores e bônus.

A migração 005 permite salvar necessidades, sono, casas, sujeira da roupa, personalização da moto e pagamentos das novas profissões. Para conferir a instalação, execute `select to_regclass('moto_private.delivery_progress') as tabela_004, to_regprocedure('public.moto_valid_life(jsonb)') as funcao_005, to_regprocedure('public.moto_valid_finance(jsonb)') as funcao_006, to_regprocedure('moto_private.settled_finance(jsonb,jsonb,jsonb,jsonb)') as funcao_007;`. Um resultado nulo indica que o objeto daquela migração está ausente.

Depois de atualizar o banco, abra a versão atualizada do jogo no mesmo endereço, navegador e perfil onde aparece a fila pendente. Se disponível, use **Baixar cópia do progresso pendente** para guardar uma cópia local do save. Entre na mesma conta. Se o jogo já estiver aberto, recarregue e selecione **Moto Trail Cloud → Sincronizar agora**. Confira a mensagem **Progresso sincronizado** e o saldo antes de mudar de dispositivo. Preserve os dados do navegador até essa confirmação.

A migração mantém os documentos atuais. A fila antiga não guardava comprovantes de rota. Para essas contas, a recuperação usa o contador, o valor inteiro e a quilometragem registrada desde a última entrega. O banco rejeita pagamentos sem distância ou fora do limite. Caso a fila permaneça pendente, preserve o navegador original para recuperação. As verificações usam dados da simulação do cliente e não comprovam cada ponto percorrido.

A fila tem um orçamento de aproximadamente 1,2 milhão de caracteres e 96 entradas antes de reter a continuação no save local. O banco limita a 90 gravações confirmadas por conta por minuto. Configure também os limites de autenticação no painel e a proteção de tráfego na borda para o volume real, incluindo tentativas recusadas. [Limites do Supabase Auth](https://supabase.com/docs/guides/auth/rate-limits)

## Multiplayer e limites de confiança

A entrada em sala usando a conta consulta a nuvem. O acesso à sala aguarda a confirmação do progresso. O visitante ainda pode criar e entrar em salas. O servidor WebSocket conserva a própria reserva de 300 segundos para reconectar à mesma sala. O Cloud não transporta frete ativo, carga, token da sala nem posição multiplayer. A troca de conta fica bloqueada durante frete ou sala. Ao perder a autorização de escrita para outro dispositivo, o cliente que recebe o aviso sai da sala.

Os saves históricos são privados e têm origem local declarada. As verificações de preço e revisão protegem as alterações posteriores à importação. A simulação WebSocket ainda aceita visitantes e não é uma autoridade de identidade ou de pagamentos da nuvem. Para promover fretes e missões a créditos verificados será necessário vincular a identidade da sala à conta e emitir recibos a partir de contratos e marcos observados pelo servidor. O funcionamento offline da página já carregada e a persistência do save independem da internet. Um primeiro carregamento ou a recuperação dos arquivos do jogo após a limpeza do cache ainda exige rede.

## Deploy, backup e recuperação

1. Faça backup conjunto de usuários, progresso, histórico, autorizações e recibos antes da migração. Guarde o backup fora do frontend. Selecione a retenção e a recuperação pontual conforme o plano do projeto. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups)
2. Restaure primeiro em homologação, aplique as migrações e verifique a leitura de uma conta antiga. Confirme que o papel autenticado pode executar os novos RPCs e que o esquema privado não está exposto pela Data API.
3. Configure SMTP e a origem do site, execute o teste abaixo e publique com `npm run build`. Use dois dispositivos e duas contas para verificar transferência de escrita, isolamento e recuperação por e-mail.
4. Em um incidente, preserve cópias locais e suspenda gravações durante a restauração. Restaure primeiro em um projeto isolado e compare a revisão, o titular e os recibos posteriores ao ponto recuperado. Recupere conjuntamente o progresso e os recibos. Reabra a escrita somente após reconciliar as operações posteriores e invalidar autorizações antigas. Uma reversão isolada da carteira ou da garagem pode reintroduzir uma compra ou recompensa já liquidada.

## Verificação em um projeto real

Use um projeto de homologação com as quatro migrações aplicadas. Crie e confirme uma conta descartável com o progresso remoto vazio. Em um arquivo local ignorado pelo Git, por exemplo `.env.staging.local`, configure as duas variáveis públicas da instalação, `MOTO_CLOUD_TEST_STAGING=1`, `MOTO_CLOUD_TEST_EMAIL` e `MOTO_CLOUD_TEST_PASSWORD`. Essas duas credenciais são exclusivas do processo de teste Node.

```sh
node --env-file=.env.staging.local --import tsx --test tests/cloud-staging.test.ts
```

O teste entra com o SDK, insere um documento, grava uma atualização, repete a confirmação e verifica a leitura em uma segunda sessão. Ele deixa a cópia na conta de teste para inspeção e recusa contas que já possuam progresso. A suíte comum usa PostgreSQL embarcado, com migração sobre dados existentes e reabertura do banco em disco.

## Arquivos alterados na Fase 4

| Responsabilidade | Arquivos |
| --- | --- |
| Sessão, sincronização, operações e recuperação local | `src/cloud-account.ts`, `src/cloud-progress.ts`, `src/cloud-sync.ts`, `src/cloud-operations.ts`, `src/save-store.ts` |
| Painel, entrada em sala e anúncios da concessionária | `src/cloud-menu.ts`, `src/main.ts`, `src/career-ui.ts` |
| Chaves públicas e configuração de build | `src/cloud-key.ts`, `vite.config.ts` |
| Permissões, autorizações, mercado, recibos e recuperação | `supabase/migrations/003_writer_and_transactions.sql`, `supabase/migrations/004_progress_rewards.sql` e as migrações 005 a 018 |
| Testes | `tests/cloud-accounts.test.ts`, `tests/cloud-offline.test.ts`, `tests/cloud-rls.test.ts`, `tests/cloud-save.test.ts`, `tests/cloud-sync.test.ts`, `tests/cloud-staging.test.ts`, `tests/freight-session.test.ts` |
| Configuração, limitações e operação | `CLOUD.md` |

## Auditoria local de 5 de dezembro de 2026

- A suíte completa executou 414 testes. Passaram 377, falharam 35, um foi cancelado e um foi pulado. Todos os resultados negativos já constavam nas execuções de referência do projeto.
- A verificação final de Cloud, concessionária, frete, multiplayer e preferências passou nos 71 testes executados. O único teste pulado foi o de homologação no Supabase hospedado.
- Os testes de banco usaram PostgreSQL embarcado. Cobriram preços dos dez modelos, compras novas e usadas, revenda, oficina, combustível, escrita concorrente, repetição de operação, credenciais de sessão revogadas, reinício e recuperação. Os testes de frete cobriram as fronteiras de sessão entre a Vila do Ipê e o Sítio do Milharal com perfil de conta.
- Chrome e Edge usaram perfis separados e as funções reais do banco local, com autenticação de teste. O segundo navegador assumiu a escrita e recuperou a mesma compra. A janela estreita com toque simulado não substitui um teste em Android físico.
- O build de produção passou. Uma configuração de teste contendo um valor fictício de chave privada foi recusada antes da geração dos arquivos.
- O deploy público, a entrega real de e-mails, o ganho de FPS em aparelhos móveis e a recuperação a partir de um backup hospedado não foram medidos nesta auditoria. A aprovação para produção continua pendente da homologação no projeto de destino.

## Presente de Ano Novo de 2027

Aplique as migrações 050, 051 e 052 nessa ordem. A 050 cadastra a Tiger Sport 660 por R$ 62.990. A 051 registra os beneficiários originais. A 052 estende o presente a todas as contas não anônimas criadas até o fim de 01/01/2027 no horário de Brasília. O prazo termina às 00h00 de 02/01/2027, sem incluir esse instante. Vale a data de cadastro no servidor, mesmo que o jogador sincronize pela primeira vez depois do prazo.

No próximo início solo conectado, o jogo conclui a sincronização antes de solicitar a entrega. A função verifica a sessão de escrita e a revisão do progresso. A moto entra na garagem com zero quilômetro, sem descontar dinheiro ou trocar a moto em uso. Quem já tem a Tiger conserva a própria moto e seus acessórios. O registro de entrega fica separado do save para impedir novas entregas após venda, troca de dispositivo ou restauração de backup. Visitantes e contas criadas a partir do corte seguem o fluxo normal de compra.
