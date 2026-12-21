# Manutenção no Moto Trail Cloud — Fase 5

A 031 é uma migração transacional para bancos na versão 030. Nenhum comando de publicação faz parte do arquivo. Os testes usam PGlite em memória.

## Ordem de aplicação

1. Aguardar autorização explícita para a 031. Antes da execução, verificar backup recuperável, sequência 001–030 e se as funções instaladas correspondem às migrações do repositório.
2. Executar uma vez o arquivo completo `supabase/migrations/031_motorcycle_maintenance.sql`. A migração bloqueia escritas em `moto_progress` enquanto inspeciona os documentos e substitui a restrição. Programar uma janela adequada ao tamanho da tabela.
3. Se falhar, interromper a implantação. A verificação inicial rejeita registros anteriores com manutenção embutida sem procedência conhecida. Preservar os registros e investigar antes de tentar novamente.
4. Confirmar que a RPC `public.moto_maintenance_version()` retorna 31 para o papel autenticado. Conferir a leitura de um perfil antigo e uma gravação de teste em ambiente controlado.
5. Aguardar autorização para publicar o cliente. Conferir compra de peça, serviço, reconexão e histórico em conta de teste. Acompanhar rejeições 23514 e conflitos 40001.
6. Se houver problema após novas gravações, suspender a publicação. Preservar o esquema, documentos e recibos. Um cliente antigo pode perder a capacidade de escrever em perfis atualizados.

## Decisões e limites

- Garagem sem manutenção continua válida. O cliente interpreta os campos ausentes como manutenção em dia. O bônus de revenda começa com a caderneta materializada. Assim, vendas de saves antigos sem caderneta mantêm o orçamento anterior.
- A avaliação usa o valor depreciado e arredondado. Soma 2% sem vazamento, nível de pelo menos 35%, óleo dentro do intervalo, vela abaixo de 70% e saúde da bateria de pelo menos 60%. Soma 1% por categoria distinta entre óleo (troca, junta ou reposição 2T), troca de vela e troca de bateria nas últimas 16 entradas. Recargas e limpezas não geram bônus.
- Os sorteios usam o UUID do anúncio ativo. O servidor reproduz o estado ao liquidar a compra. A inspeção é calculada a partir desse mesmo UUID sem acrescentar campos ao anúncio legado.
- O servidor compara quilômetros e tempo entre documentos com o tempo disponível no servidor. Há tolerância inicial de 3 segundos, até 10 segundos de sobra entre gravações próximas e limite de 120 m/s. Giro alto, número de partidas, posição física na bancada e duração da animação do carregador não são observados pelo banco. As taxas são limites de plausibilidade. O carregador de 60 segundos é controlado pelo cliente.
- O vínculo inicial recusa estoque, limpezas e histórico sem recibos. Substituir o progresso exige caderneta e estoque iguais aos anteriores. A recuperação usa as operações registradas e recusa divergências simultâneas de manutenção entre dispositivos. Manter backups de ambas as cópias.
- A recuperação de sala vale por até 300 segundos na sessão. O frete ativo permanece temporário e não é reconstruído de um save após recarregar a página.
- Assistência entre jogadores permanece fora desta fase.

## Testes reproduzíveis

```sh
node node_modules/typescript/bin/tsc --noEmit
node --import tsx --test --test-concurrency=3 tests/starter.test.ts tests/riding.test.ts tests/workshop.test.ts tests/workshop-maintenance.test.ts tests/parking.test.ts tests/phone.test.ts tests/cloud-save.test.ts tests/cloud-offline.test.ts tests/cloud-sync.test.ts tests/maintenance-save.test.ts tests/career.test.ts tests/adventures.test.ts tests/audio.test.ts tests/idle-audio.test.ts tests/powertrain-lighting.test.ts tests/oil.test.ts tests/plug.test.ts tests/remote-audio.test.ts tests/battery.test.ts tests/trail-and-mount.test.ts tests/world.test.ts tests/cloud-accounts.test.ts tests/online.test.mjs tests/freight-session.test.ts
```
