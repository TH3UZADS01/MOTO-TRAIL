# Acampamento e churrasco

A oficina vende o kit por R$ 450. Ele ocupa um dos oito espaços da mochila e continua com o jogador ao desmontar. Restaurantes e conveniências vendem picanha (R$ 60), linguiça (R$ 25), frango (R$ 30), pão de alho (R$ 12) e refrigerante (R$ 8). A pé, use F, A, ✕ ou o botão na tela. A montagem testa o terreno três metros à frente.

## Estado e integração

- `src/needs.ts`, `career-ui.ts`, `cloud-operations.ts` e `cloud-menu.ts` usam a mochila, as necessidades e as transações existentes. O descanso na cadeira recupera energia até 60%. No solo, o save guarda o acampamento em `career.needs.camp`.
- `src/camp.mjs`, `camp.d.mts`, `camping.ts` e `main.ts` implementam regras e controles. `camp-view.ts`, `place-lights.ts`, `audio.ts`, `rider.ts` e `remote-riders.ts` cuidam dos objetos, iluminação, chiado e poses.
- `src/network.ts`, `server/app.mjs` e `server/camp.mjs` usam a sala atual. Cada comando tem uma sequência por jogador. O servidor grava a última resposta com o estado da grelha e remove a porção por ID quando alguém come. Início e virada usam o relógio do servidor. Tirar da grelha fixa o ponto. A sala oculta o acampamento durante a reserva de 300 s e o descarta na saída definitiva.
- `supabase/migrations/048_camp.sql` estende as validações de itens e pagamentos. A versão 048 exige autorização separada para produção. Contas Cloud só compram os novos itens quando a função `moto_camp_version()` confirma suporte. Visitantes podem comprar localmente.

## Verificação local

- Build aprovado. Passaram os 31 testes de rede e os cinco testes específicos em `tests/camp.test.ts`, `tests/cloud-offline.test.ts` e `tests/online.test.mjs`. A migration foi executada duas vezes no PGlite após as versões 001 a 047.
- Suíte geral com 1.390 aprovações, 17 falhas e um teste de staging ignorado. As 17 falhas deram as mesmas mensagens na revisão original `11ad456` e na versão com acampamento. Envolvem preços e modelos, postura, física e um simulador de canvas sem `roundRect`.
- O teste de rede simulou 299 s de ausência e disputa simultânea por uma porção. No Chrome, a queda real do WebSocket ocultou a barraca para o segundo cliente e a reconexão recuperou as três porções. O segundo piloto usou um cliente WebSocket automatizado.
- Chrome headless, perfil temporário, `?debug-performance&hour=21&weather=clear`, 10 s por amostra, a pé em (-305, 16). Antes das alterações, 42,1 FPS e pior quadro de 67,0 ms. Após as alterações, 41,6 FPS e 66,9 ms sem acampamento, 41,5 FPS e 50,2 ms com acampamento. A ação de montar levou 3,3 ms na amostra final. Os números representam essa máquina e esse enquadramento.
- [Solo](../artifacts/camp-solo.png) e [sala com dois jogadores](../artifacts/camp-online.png).
