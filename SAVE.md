# Moto Trail Cloud · Fase 1

A Fase 2 reutiliza este formato para a primeira cópia vinculada à conta. A configuração do Supabase, a separação de perfis no navegador e os limites da vinculação estão no [guia de contas](CLOUD.md).

O progresso é compartilhado entre solo e multiplayer dentro do mesmo navegador. O navegador carrega o progresso ao abrir o jogo e atualiza o save ao concluir operações de carreira, mudar preferências, descobrir lugares ou gravar a viagem. Combustível, sujeira, posição solo e desgaste têm checkpoints periódicos. Saldo e abastecimento são gravados na mesma revisão.

Antes desta fase, a carreira, as preferências, a pintura, a sujeira, a exploração, os caramelos, o apelido e a posição solo eram gravados em chaves separadas. Versões antigas também mantinham combustível em uma chave própria. A migração copia os valores originais para `moto-trail-progress-legacy-backup` e grava a estrutura consolidada somente depois do backup. O tanque da carreira tem precedência sobre o valor legado da mesma moto.

## Formato local

A chave `moto-trail-progress` contém `version`, `progressId`, `updatedAt` em ISO 8601, `revision` e `data`. A versão inicial é 1 e a revisão cresce a cada alteração efetiva.

| Campo de `data` | Conteúdo |
| --- | --- |
| `career` | Saldo, propriedade das motos, garagem, acessórios, preparo, combustível, hodômetro, condições mecânicas, desbloqueio da Cub, preferência do caramelo, expedição, histórico de expedições e anúncios da concessionária |
| `settings` | Moto selecionada e preferências existentes do jogo |
| `colors`, `dirt` | Pinturas legadas e sujeira por moto. A pintura registrada na garagem tem precedência |
| `explored`, `caramelos` | Locais descobertos, incluindo acampamentos, e progresso da missão de caramelos |
| `soloPosition` | Posição da moto e do piloto em solo, orientação, indicação de piloto a pé e estado da ignição no ponto salvo |
| `nickname` | Apelido usado no menu online |

`validateProgress` lê somente os campos previstos e valida seus tipos, IDs de veículos e limites. `LocalProgressStore` opera sobre um adaptador de armazenamento, relê o save antes de editar e aceita um `progressId` e uma revisão esperados para detectar gravações desatualizadas. O armazenamento local conserva a revisão anterior para recuperar um documento corrompido. Uma versão de formato mais recente fica protegida contra gravações de um cliente antigo.

## Sessão e reconexão

O contrato ativo e a carga pertencem à sessão em execução. Ao recarregar a página, a aba guarda apenas o sinal para exibir o aviso de cancelamento. Os intervalos temporários dos serviços de estrada continuam locais. A credencial e a identificação da sala permanecem em `sessionStorage`, e o servidor mantém os pontos de reconexão, metadados de frete e credenciais com hash em `rooms.json`. Esses dados ficam fora de `data`.

## Próximas fases

Use o servidor Node existente para validar a identidade e processar operações de progresso. Reaproveite a estrutura de rotas HTTP e a validação de entrada, mantendo no servidor WebSocket o tráfego, as salas e as reservas de reconexão. Use Supabase Auth para identidade e PostgreSQL para progresso durável, com proprietário, versão e revisão em colunas e o conteúdo em JSONB. Aplique RLS por proprietário e mantenha as chaves privilegiadas no backend. [Supabase Auth](https://supabase.com/docs/guides/auth/architecture) · [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

Resolva revisões em uma transação que verifica a versão esperada antes de gravar. Registre operações econômicas com identificadores idempotentes e recalcule saldo, recompensas e compras no servidor. A validação desta fase confirma a estrutura do save local. A vinculação a uma conta, a admissão de progresso legado e a autoridade econômica ficam para as próximas fases.
