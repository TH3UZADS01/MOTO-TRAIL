# Moto Trail Cloud · Contas e sincronização do progresso

O menu principal e o menu de pausa abrem **Moto Trail Cloud**. O visitante pode começar o passeio diretamente. No controle, Y ou triângulo abre o painel a partir desses menus, o direcional percorre os campos, A ou X seleciona e Start fecha. A entrada de texto usa o teclado do dispositivo.

## Ativar o serviço

1. Crie um projeto Supabase dedicado ao jogo. Em **Project Settings → API Keys**, copie a chave **publishable**. Copie a URL HTTPS do projeto no painel **Connect**.
2. Abra o **SQL Editor** desse projeto e aplique, em ordem, `supabase/migrations/001_initial_progress.sql` e `supabase/migrations/002_progress_sync.sql`. Em um projeto que já usa a Fase 2, execute somente a segunda migração antes de publicar o frontend. A transação guarda uma cópia das linhas existentes e atribui a revisão inicial de servidor. Mantenha a Data API habilitada para o esquema `public`.
3. Em **Authentication → Sign In / Providers**, habilite o provedor **Email**, o cadastro e a confirmação de e-mail. Configure o mínimo de oito caracteres. O e-mail identifica a conta. O nome de usuário é um nome de exibição e pode se repetir.
4. Em **Authentication → URL Configuration**, defina a Site URL com a origem HTTPS do jogo. Para desenvolvimento, use uma instância de teste com a origem local. Os dois fluxos do jogo usam códigos digitados pelo jogador.
5. Em **Authentication → Email Templates**, edite **Confirm signup** e **Reset password**. Inclua o código numérico em ambos os corpos. Por exemplo, use `<p>Seu código do Moto Trail é <strong>{{ .Token }}</strong>.</p>`. Remova o link padrão desses dois modelos para o jogador seguir o fluxo do painel. Configure o SMTP do projeto com remetente verificado para entrega aos jogadores. [Senhas e recuperação](https://supabase.com/docs/guides/auth/passwords) · [Modelos de e-mail](https://supabase.com/docs/guides/auth/auth-email-templates)
6. Na raiz do jogo, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Preserve o valor de `VITE_MULTIPLAYER_URL` do seu ambiente. Instale com `npm ci` e execute `npm run dev`. Na Vercel, cadastre as duas variáveis públicas e gere um novo build. As credenciais de SMTP ficam no Supabase. Chaves secretas e `service_role` devem ficar fora de variáveis `VITE_*`.
7. Para conferir a instalação, use uma caixa de e-mail de teste. Crie a conta com um visitante que já tenha progresso, confirme o código e confira a data da cópia no painel. Teste sair, entrar novamente e redefinir a senha com um segundo código. Em outro perfil do navegador, confirme que o saldo local e a cópia remota são apresentados separadamente. O multiplayer continua usando o servidor Node e seu endpoint WebSocket.

## Progresso local e remoto

O visitante conserva as chaves de salvamento da Fase 1. Cada conta tem chaves locais próprias com o prefixo `moto-trail-account:<id>:`. A sessão de autenticação é gerenciada pelo SDK do Supabase, separada do save. O SDK persiste a sessão no navegador e renova as credenciais. Senhas e códigos de confirmação só são usados nos formulários e nas chamadas ao Auth. [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)

Antes da vinculação, o jogo guarda o documento original em uma chave de backup identificada pelo progresso e pela revisão. A confirmação do cadastro pode iniciar a primeira cópia. Ao entrar em uma conta ainda sem cópia, o jogador confirma a vinculação no painel. Uma segunda conta no mesmo navegador tem progresso próprio quando o save de visitante já foi vinculado. Sair da conta volta ao visitante e preserva as gravações locais de ambos.

## Salvamento automático

O jogo grava localmente primeiro. Enquanto houver alterações, o sincronizador envia o documento persistente a cada 60 segundos. Compras, vendas, entregas, missões, descobertas, personalizações e serviços que alteram a carreira antecipam o envio. Uma janela de 1,8 segundo agrupa eventos próximos. Voltar ao menu também solicita uma gravação. Ao sair da conta, o jogo solicita o envio antes de encerrar a autenticação.

Cada perfil mantém a última cópia confirmada, o documento enviado que ainda aguarda resposta e o registro das alterações econômicas pendentes no dispositivo. Um perfil sem mudanças dispensa consultas periódicas. O botão **Sincronizar agora** também verifica se há uma versão de outro dispositivo. Uma falha de comunicação inicia novas tentativas após 5, 10, 20 segundos e assim por diante, até 5 minutos. O retorno da rede antecipa a consulta. O horário exibido como confirmado vem do banco.

## Banco e recuperação

`public.moto_progress` mantém uma linha por conta. A linha contém o proprietário e o identificador do progresso, o documento completo da Fase 1, a origem `local_unverified`, a data de vinculação, a revisão do servidor e a data da última gravação. O contador opcional `career.completedFreights` é atualizado junto com o pagamento. Entregas anteriores à atualização não têm contagem histórica recuperável.

A Data API valida o JWT. A RLS restringe a leitura ao proprietário. A gravação usa a função `save_moto_progress`, que confere `auth.uid()`, bloqueia a linha na transação e compara a revisão esperada com a atual. O banco valida o formato do documento, a identidade do progresso, limites de dados, a evolução das conclusões e a compatibilidade de créditos com a atividade registrada. Reenviar um documento já confirmado devolve a confirmação existente. O saldo é um valor absoluto, e a gravação nunca soma pagamentos. A tabela privada `moto_progress_history` retém as cinco revisões anteriores para recuperação administrativa.

Ao abrir um perfil, o jogo lê o remoto antes de decidir se deve enviar ou carregar. Um dispositivo novo pode recuperar a cópia da conta. Quando há um convidado com progresso próprio, o painel compara as versões e preserva esse visitante. Uma falha de leitura permite tentar novamente. Quem já tem uma cópia local pode continuar o passeio. Em navegadores com Web Locks, somente uma aba mantém o perfil da conta aberto para jogar por vez.

## Conflitos e modo offline

A decisão usa a última versão confirmada em comum, o identificador do progresso, os documentos e as revisões. Uma cópia local que corresponde à base pode avançar para a versão remota. Uma continuação local pode ser enviada se a revisão do servidor ainda corresponder à base. Uma escrita concorrente exige uma nova leitura. Datas servem para comparação visual.

Em caso de divergência, o painel apresenta saldo, quantidade de motos, quilometragem, fretes registrados e data. O jogador pode manter preferências locais quando os demais dados coincidem. Pode usar a nuvem quando a troca preserva os dados protegidos ou quando a ramificação local apenas alterou preferências. Antes da substituição há um backup local, e a escolha é revalidada na inicialização seguinte. Uma divergência de patrimônio ou de recompensa que não possa ser conciliada conserva as duas versões.

Fretes ativos, cargas temporárias, credenciais, identificadores de sala e posições multiplayer continuam no sistema temporário existente. O carregamento de outra cópia fica bloqueado durante uma sala, uma reconexão ou um frete. A economia ganha durante o período offline fica pendente no dispositivo quando há diferenças protegidas. O login identifica o titular e o banco verifica a compatibilidade entre versões. A prova independente da origem e do valor de cada transação, o processamento das operações econômicas offline e a resolução dessas divergências são trabalhos da Fase 4.

## Verificação em um projeto real

Use um projeto de homologação com as duas migrações aplicadas. Crie e confirme uma conta descartável com o progresso remoto vazio. Em um arquivo local ignorado pelo Git, por exemplo `.env.staging.local`, configure as duas variáveis públicas da instalação, `MOTO_CLOUD_TEST_STAGING=1`, `MOTO_CLOUD_TEST_EMAIL` e `MOTO_CLOUD_TEST_PASSWORD`. Essas duas credenciais são exclusivas do processo de teste Node.

```sh
node --env-file=.env.staging.local --import tsx --test tests/cloud-staging.test.ts
```

O teste entra com o SDK, insere um documento, grava uma atualização, repete a confirmação e verifica a leitura em uma segunda sessão. Ele deixa a cópia na conta de teste para inspeção e recusa contas que já possuam progresso. A suíte comum usa PostgreSQL embarcado, com migração sobre dados existentes e reabertura do banco em disco.

## Arquivos da Fase 3

| Responsabilidade | Arquivos |
| --- | --- |
| Sincronização, revisão esperada, pendências e conflitos | `src/cloud-sync.ts`, `src/cloud-progress.ts`, `src/cloud-account.ts` |
| Inicialização, painel, eventos de gravação e retorno ao menu | `src/cloud-menu.ts`, `src/main.ts`, `src/save-store.ts` |
| Estatística permanente de entregas | `src/career.ts`, `src/save-schema.ts` |
| Banco, testes e configuração | `supabase/migrations/002_progress_sync.sql`, `tests/cloud-sync.test.ts`, `tests/cloud-rls.test.ts`, `tests/cloud-staging.test.ts`, `CLOUD.md` |

