# Moto Trail — validação da 031 antes da publicação

## Evidências

Na primeira leitura de produção, às 04:29 UTC de 21/12/2026, as 31 funções comparadas correspondiam à instalação local 001–030. O gatilho guard_sunday estava ativo, a restrição incluía sunday e biz e nenhum save continha manutenção. A tabela de histórico do Supabase CLI estava ausente. A comparação identifica o estado instalado, sem comprovar a data de execução de cada arquivo.

Na segunda leitura, às 10:45 UTC do mesmo dia, a função de versão retornou 31. A função moto_commit já chamava settle_maintenance. O gatilho guard_sunday continuava ativo. A tabela moto_private.ride_time tinha RLS ligado, zero políticas e nenhum privilégio direto de consulta, inserção, alteração ou exclusão para anon e authenticated. A função de versão estava liberada para authenticated e bloqueada para anon. Contagens de saves com maintenance e partsStock iguais a zero.

**Não repetir a migração.** O painel do plano Free não oferece backup agendado do projeto. Não há cópia externa confirmada. Uma exportação feita agora preserva o estado posterior à 031.

## Recuperação

1. Antes de liberar o cliente, obter uma exportação autorizada e protegida de papéis, esquema e dados. Guardar fora do repositório e registrar horário, versão e localização. Conferir a presença dos esquemas public e moto_private, vínculos com auth.users, históricos, recibos, funções, gatilhos, privilégios e políticas. Objetos de Storage exigem cópia separada se usados.
2. Ensaiar a restauração em um projeto isolado. Usar o [procedimento oficial do Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) na ordem papéis, esquema e dados, interrompendo no primeiro erro. Comparar contagens, revisões e recibos do instante da exportação e testar o login e o salvamento da conta de teste. Registrar o resultado antes de considerar a cópia recuperável.
3. Uma falha antes do COMMIT da 031 integral invalida a transação. Encerrar com ROLLBACK se a mesma sessão ainda estiver em transação. Se a conexão caiu, verificar o catálogo em nova sessão antes de decidir qualquer ação. [Transações no PostgreSQL](https://www.postgresql.org/docs/current/tutorial-transactions.html).
4. Após COMMIT, ROLLBACK não desfaz a 031. Em incidente, interromper a publicação, preservar as versões dos dispositivos e a base atual, identificar gravações posteriores e preferir uma correção compatível. Uma restauração integral pode perder progresso. Só considerar troca de banco após ensaio, reconciliação e autorização específica.

## Teste real pendente

Executar apenas após autorização para gravar em conta dedicada, usando uma versão controlada do cliente 031. Evitar dois dispositivos gravando ao mesmo tempo.

1. No dispositivo A, abrir um perfil antigo com Pop e saldo suficiente. Registrar revisão, saldo, estoque de velas, histórico, etapa do Domingo de Manhã e uma segunda moto, se houver. Confirmar que a nuvem está sincronizada.
2. Rodar até haver desgaste da vela. Parar e sincronizar. Comprar uma vela da Pop por R$ 25. Esperar confirmação e liberar a sessão. No dispositivo B, conferir revisão, saldo inicial menos R$ 25 e uma peça extra.
3. Em B, substituir a vela na bancada com o item comprado. Confirmar consumo de uma peça, saldo inalterado, desgaste e limpezas zerados e um único novo evento plugReplace. Com 16 registros, sai o mais antigo. Sincronizar e reabrir A com a versão da nuvem. Conferir que a segunda moto e a história permaneceram intactas.
4. Em A, após sincronizar, ficar offline e comprar mais uma vela. Reconectar, aguardar confirmação e reabrir o jogo duas vezes. B deve mostrar apenas uma peça adicional e uma única nova cobrança de R$ 25. Se surgir conflito, guardar as duas cópias antes de escolher qualquer versão.
5. Em sala, com frete ativo, interromper só a conexão, sem recarregar a página. Reconectar antes de 300 segundos. Verificar posição, frete, ausência de pagamento duplicado e preservação do serviço após o próximo checkpoint.
6. Conferir na conta de teste as revisões crescentes, recibos únicos e a ausência de erros persistentes 23514 ou 40001. Se houver divergência de saldo, peça, histórico, posição ou perda de progresso, interromper a liberação.

## Reversão do cliente

Manter o banco na 031. Se o cliente novo apresentar problemas, interromper a distribuição. Verificar novamente as contagens de maintenance e partsStock e as filas offline. Mesmo com ambas zeradas, podem existir serviços ainda não sincronizados. Uma versão anterior pode ter gravações recusadas ou falhar na compra de usadas. Preferir uma versão compatível com a 031 que preserve os campos e suspenda as ações afetadas. Não limpar armazenamento local nem forçar substituição integral. Só retomar após repetir o teste em dois dispositivos.

## Verificações antes da publicação

- O farol da R15 fica na carenagem quando o guidão vira. Para os retrovisores, a folga é medida até os triângulos visíveis do suporte, com a tolerância original de 2 mm. Os pontos de montagem da carenagem da R15 e do lado direito da Biz foram ajustados pela superfície real do modelo.
- A Biz tem mais espaço entre piloto e caramelo. Os testes de postura e acelerador verificam a posição da R15 esportiva e comparam a rotação da mão esquerda com a sua própria posição inicial.
- A suíte local inclui PGlite com RLS, testes de escrita e recuperação do mesmo progresso em clientes diferentes e repetição idempotente das operações de manutenção. O teste contra o Supabase externo requer uma conta e um projeto dedicados à homologação.
- Durante o smoke test de produção, use um perfil novo para conferir a entrada em solo e a caderneta. Para confirmar uma gravação real, use uma conta dedicada ao teste e anote saldo, estado e histórico antes e depois de um único serviço. Preserve recibos, fila e progresso local antes de reverter um cliente problemático.
