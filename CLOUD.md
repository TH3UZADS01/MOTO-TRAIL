# Moto Trail Cloud · Contas e sincronização do progresso

O menu principal e o menu de pausa abrem **Moto Trail Cloud**. O visitante pode começar o passeio diretamente. No controle, Y ou triângulo abre o painel a partir desses menus, o direcional percorre os campos, A ou X seleciona e Start fecha. A entrada de texto usa o teclado do dispositivo.

## Ativar o serviço

1. Crie um projeto Supabase dedicado ao jogo. Em **Project Settings → API Keys**, copie a chave **publishable**. Copie a URL HTTPS do projeto no painel **Connect**.
2. Faça backup e aplique, em ordem, `001_initial_progress.sql`, `002_progress_sync.sql` e `003_writer_and_transactions.sql` de `supabase/migrations/`. Em instalações existentes aplique somente as migrações pendentes. Mantenha a Data API habilitada para `public`. O esquema `moto_private` é interno. Publique o frontend correspondente imediatamente após a migração 003. Clientes anteriores continuarão com gravação local até serem atualizados.
3. Em **Authentication → Sign In / Providers**, habilite o provedor **Email**, o cadastro e a confirmação de e-mail. Configure o mínimo de oito caracteres. O e-mail identifica a conta. O nome de usuário é um nome de exibição e pode se repetir.
4. Em **Authentication → URL Configuration**, defina a Site URL com a origem HTTPS do jogo. Para desenvolvimento, use uma instância de teste com a origem local. Os dois fluxos do jogo usam códigos digitados pelo jogador.
5. Em **Authentication → Email Templates**, edite **Confirm signup** e **Reset password**. Inclua o código numérico em ambos os corpos. Por exemplo, use `<p>Seu código do Moto Trail é <strong>{{ .Token }}</strong>.</p>`. Remova o link padrão desses dois modelos para o jogador seguir o fluxo do painel. Configure o SMTP do projeto com remetente verificado para entrega aos jogadores. [Senhas e recuperação](https://supabase.com/docs/guides/auth/passwords) · [Modelos de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates)
6. Na raiz do jogo, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Preserve o valor de `VITE_MULTIPLAYER_URL` do seu ambiente. Instale com `npm ci` e execute `npm run dev`. Na Vercel, cadastre as duas variáveis públicas e gere um novo build. As credenciais de SMTP ficam no Supabase. O build recusa uma chave administrativa na configuração pública. Mantenha segredos fora de todas as variáveis `VITE_*`. [Chaves da API Supabase](https://supabase.com/docs/guides/api/api-keys)
7. Para conferir a instalação, use uma caixa de e-mail de teste. Crie a conta com um visitante que já tenha progresso, confirme o código e confira a data da cópia no painel. Teste sair, entrar novamente e redefinir a senha com um segundo código. Em outro perfil do navegador, confirme que o saldo local e a cópia remota são apresentados separadamente. O multiplayer continua usando o servidor Node e seu endpoint WebSocket.

## Progresso local e remoto

O visitante conserva as chaves de salvamento da Fase 1. Cada conta tem chaves locais próprias com o prefixo `moto-trail-account:<id>:`. A sessão de autenticação é gerenciada pelo SDK do Supabase, separada do save. O SDK persiste a sessão no navegador e renova as credenciais. Senhas e códigos de confirmação só são usados nos formulários e nas chamadas ao Auth. [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)

Antes da vinculação, o jogo guarda o documento original em uma chave de backup identificada pelo progresso e pela revisão. A confirmação do cadastro pode iniciar a primeira cópia. Ao entrar em uma conta ainda sem cópia, o jogador confirma a vinculação no painel. Uma segunda conta no mesmo navegador tem progresso próprio quando o save de visitante já foi vinculado. Sair da conta volta ao visitante e preserva as gravações locais de ambos.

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

A cópia local continua disponível para o perfil previamente autorizado. O jogo registra operações importantes com UUID, revisão remota de origem e estado necessário para conferência. Os checkpoints comuns são agrupados. O salvamento periódico ocorre a cada 60 segundos com alterações. Uma operação importante antecipa o envio após uma janela de 1,8 segundo. A fila sobrevive ao fechamento da página. O retorno da rede aciona uma leitura da conta. Falhas disparam novas tentativas com espera crescente de 5 segundos a 5 minutos. O painel mostra a data do servidor somente após confirmação.

| Operação | Regra aplicada na nuvem |
| --- | --- |
| Compra de moto nova | Tabela de preço, saldo suficiente, titularidade e requisitos da Cub. |
| Venda | Posse, pelo menos uma moto restante, moto em uso e avaliação pela quilometragem e conservação já registradas. |
| Compra de usada | O servidor emite até três ofertas por 30 minutos com os preços, conservação e quilometragem do jogo. A compra usa uma oferta vigente e consome o anúncio na mesma transação. Ofertas geradas somente no dispositivo ou que já expiraram ficam na cópia solo. |
| Baú, pneus, pintura e preparação | Componente compatível, peças já compradas, preço do serviço e efeito sobre a garagem. |
| Reparos e combustível | Preço do componente por modelo e ganho de condição, ou preço por litro e capacidade do tanque. O resgate de combustível exige o nível mínimo já registrado. |
| Uso normal | Quilometragem pode subir, peças podem se desgastar e combustível pode ser consumido. |
| Frete, expedição, prêmio de exploração e anúncio de usada gerado no cliente | A simulação atual não emite comprovante independente do percurso, da descoberta ou da oferta. A operação e as alterações seguintes ficam disponíveis na cópia solo. Isso também se aplica a uma recompensa local obtida com a internet conectada. |

Quando o banco recusa uma alteração, o jogador pode continuar no solo. Para jogar com a versão confirmada, abra **Moto Trail Cloud → Guardar cópia solo e usar a nuvem**. O jogo guarda o documento e a fila antes de trocar de versão, na próxima inicialização. O painel permite baixar a cópia e abrir um passeio solo separado. A conta, o visitante e o passeio arquivado usam espaços locais distintos. Para voltar ao progresso confirmado, encerre o frete e use o botão da conta. O backup local contém dados do jogo e pode revelar o apelido e a última posição solo. Guarde-o em local privado.

A fila tem um orçamento de aproximadamente 1,2 milhão de caracteres e 96 entradas antes de reter a continuação no save local. O banco limita a 90 gravações confirmadas por conta por minuto. Configure também os limites de autenticação no painel e a proteção de tráfego na borda para o volume real, incluindo tentativas recusadas. [Limites do Supabase Auth](https://supabase.com/docs/guides/auth/rate-limits)

## Multiplayer e limites de confiança

A entrada em sala usando a conta consulta a nuvem. Uma cópia com patrimônio divergente continua disponível para passeios solo. O visitante ainda pode criar e entrar em salas. O servidor WebSocket conserva a própria reserva de 300 segundos para reconectar à mesma sala. O Cloud não transporta frete ativo, carga, token da sala nem posição multiplayer. A troca de cópia ocorre antes de iniciar a simulação solo e fica bloqueada durante frete ou sala. Ao perder a autorização de escrita para outro dispositivo, o cliente que recebe o aviso sai da sala.

Os saves históricos são privados e têm origem local declarada. As verificações de preço e revisão protegem as alterações posteriores à importação. A simulação WebSocket ainda aceita visitantes e não é uma autoridade de identidade ou de pagamentos da nuvem. Para promover fretes e missões a créditos verificados será necessário vincular a identidade da sala à conta e emitir recibos a partir de contratos e marcos observados pelo servidor. O funcionamento offline da página já carregada e a persistência do save independem da internet. Um primeiro carregamento ou a recuperação dos arquivos do jogo após a limpeza do cache ainda exige rede.

## Deploy, backup e recuperação

1. Faça backup conjunto de usuários, progresso, histórico, autorizações e recibos antes da migração. Guarde o backup fora do frontend. Selecione a retenção e a recuperação pontual conforme o plano do projeto. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups)
2. Restaure primeiro em homologação, aplique as migrações e verifique a leitura de uma conta antiga. Confirme que o papel autenticado pode executar os novos RPCs e que o esquema privado não está exposto pela Data API.
3. Configure SMTP e a origem do site, execute o teste abaixo e publique com `npm run build`. Use dois dispositivos e duas contas para verificar transferência de escrita, isolamento e recuperação por e-mail.
4. Em um incidente, preserve cópias locais e suspenda gravações durante a restauração. Restaure primeiro em um projeto isolado e compare a revisão, o titular e os recibos posteriores ao ponto recuperado. Recupere conjuntamente o progresso e os recibos. Reabra a escrita somente após reconciliar as operações posteriores e invalidar autorizações antigas. Uma reversão isolada da carteira ou da garagem pode reintroduzir uma compra ou recompensa já liquidada.

## Verificação em um projeto real

Use um projeto de homologação com as três migrações aplicadas. Crie e confirme uma conta descartável com o progresso remoto vazio. Em um arquivo local ignorado pelo Git, por exemplo `.env.staging.local`, configure as duas variáveis públicas da instalação, `MOTO_CLOUD_TEST_STAGING=1`, `MOTO_CLOUD_TEST_EMAIL` e `MOTO_CLOUD_TEST_PASSWORD`. Essas duas credenciais são exclusivas do processo de teste Node.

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
| Permissões, autorizações, mercado e recibos | `supabase/migrations/003_writer_and_transactions.sql` |
| Testes | `tests/cloud-accounts.test.ts`, `tests/cloud-offline.test.ts`, `tests/cloud-rls.test.ts`, `tests/cloud-save.test.ts`, `tests/cloud-sync.test.ts`, `tests/cloud-staging.test.ts`, `tests/freight-session.test.ts` |
| Configuração, limitações e operação | `CLOUD.md` |

## Auditoria local de 5 de dezembro de 2026

- A suíte completa executou 414 testes. Passaram 377, falharam 35, um foi cancelado e um foi pulado. Todos os resultados negativos já constavam nas execuções de referência do projeto.
- A verificação final de Cloud, concessionária, frete, multiplayer e preferências passou nos 71 testes executados. O único teste pulado foi o de homologação no Supabase hospedado.
- Os testes de banco usaram PostgreSQL embarcado. Cobriram preços dos dez modelos, compras novas e usadas, revenda, oficina, combustível, escrita concorrente, repetição de operação, credenciais de sessão revogadas, reinício e recuperação. Os testes de frete cobriram as fronteiras de sessão entre a Vila do Ipê e o Sítio do Milharal com perfil de conta.
- Chrome e Edge usaram perfis separados e as funções reais do banco local, com autenticação de teste. O segundo navegador assumiu a escrita e recuperou a mesma compra. A janela estreita com toque simulado não substitui um teste em Android físico.
- O build de produção passou. Uma configuração de teste contendo um valor fictício de chave privada foi recusada antes da geração dos arquivos.
- O deploy público, a entrega real de e-mails, o ganho de FPS em aparelhos móveis e a recuperação a partir de um backup hospedado não foram medidos nesta auditoria. A aprovação para produção continua pendente da homologação no projeto de destino.
