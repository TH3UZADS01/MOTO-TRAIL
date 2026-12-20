# Histórias do Vale — Domingo de Manhã

## Como jogar

Abra **Celular → Histórias** ou pare na oficina do **Posto do Ipê** e escolha Seu Firmino. Aproxime-se parado e use U, A do controle ou o botão na tela. Passe pela oficina sem interagir para continuar o passeio normal. O GPS é opcional. Há um marcador dourado no mapa, no minimapa e no mundo enquanto a história está ativa.

Use Enter, espaço ou A para avançar, Tab ou o direcional para escolher e Esc ou Start para sair. O botão Pular ou a tecla P leva à escolha quando há uma decisão. Sair antes de confirmar mantém a etapa atual. As mensagens de Marina ficam no aplicativo. Pause e retome por lá.

1. **A peça que não se fabrica mais** leva ao Zé da Peça no Posto Aurora e de volta ao Ipê. A peça fica no diário, fora do frete. O motor usa a partida do jogo e a marcha lenta da Pop.
2. **Documento e pintura** passa pela porta do DETRAN de São Bento e pelo acostamento de um ponto de fiscalização próximo. O policial conversa diretamente com o jogador. A blitz continua independente. Na oficina há o vermelho original ou a paleta do jogo. A foto da restauração é opcional.
3. **Domingo de manhã** sai do Ipê, para no Aurora e termina no Mirante da Serra Azul. Só no solo há a opção de avançar o calendário para as 7h do dia seguinte. Estacione ao lado da Pop, a até 6 m. Enquadre as duas motos com a câmera do celular, tire a foto e fale com Firmino. A lembrança fica em Histórias. A Pop restaurada volta à oficina e o jogador permanece no mirante.

## Instalação e dados

Aplicar manualmente [026_sunday.sql](supabase/migrations/026_sunday.sql) **depois da 025 e antes de publicar o cliente**. A migração foi testada localmente. Não foi aplicada em produção. Não cria tabelas nem altera as políticas RLS. Clientes antigos que removam a história de um save atualizado terão a gravação recusada. Atualize todas as abas.

O campo opcional `career.sunday` identifica o arco. O cursor de etapa determina missão, objetivo, item, pagamentos, fotos obrigatórias e prêmios. Pausa, pintura, foto opcional e distância no trecho são dados adicionais. A retomada usa pontos de controle a cada 120 m, com possível repetição do último trecho incompleto. O salvamento não contém imagens.

O celular não possuía caixa de mensagens. A conversa da Marina está em Histórias. Os Pix de R$ 180 e R$ 120 são reservas narrativas com recibos Monetra, sem transferência entre contas reais do jogo ou saldo gastável. A instalação e o encerramento creditam R$ 150 e R$ 250 na mesma atualização que registra cada etapa. Não há custo de missão para o jogador. Combustível e despesas normais do passeio seguem as regras do jogo.

O Cloud valida a sequência de operações e os prêmios. Uma restauração que avançaria a história requer o histórico transacional, sujeito aos limites existentes da recuperação. O banco impede apagar ou retroceder a história, trocar uma pintura já confirmada e perder uma foto opcional. A primeira vinculação continua aceitando um save de visitante. A validação não comprova presença física no mapa nem a autenticidade da foto no servidor. A câmera confere a cena local na captura.

## Implementação

- `src/sunday.ts`, `src/career.ts`, `src/save-schema.ts`, `src/cloud-operations.ts`, `src/cloud-progress.ts` e `src/cloud-sync.ts` cuidam da persistência e recuperação.
- `src/sunday-dialogue.ts` agrupa falas por contexto, com personagem, texto e chave como `domingo.meet.1`. Preserve a ordem das falas existentes em cada contexto ao associar gravações futuras. Não há voz.
- `src/sunday-ui.ts`, `src/sunday.css`, `src/phone.ts`, `src/world-map.ts` e `src/main.ts` integram diário, mensagens, diálogos, controles e marcadores. Conversas presenciais bloqueiam a condução. As falas no passeio somem sozinhas.
- `src/sunday-story.ts`, `src/sunday-world.ts`, `src/sunday-ride.ts`, `src/sunday-photo.ts` e `src/audio.ts` reutilizam o piloto, a Pop, pintura, sujeira, sons, GPS, terreno, trânsito e modo foto. O enquadramento usa projeção e raios no disparo. A descoberta de locais continua por proximidade.
- Cada cliente mantém uma única Pop narrativa com Firmino e um segundo piloto reutilizado para Zé ou o policial. Só são criados de perto. Não entram no protocolo da sala, na garagem ou na física compartilhada. Amigos veem a própria versão da história. O passeio usa o traçado do GPS com verificações locais de trânsito e obstáculos, sem um novo simulador de tráfego.

## Verificação

Os testes em `tests/sunday.test.ts`, `tests/cloud-offline.test.ts` e `tests/cloud-accounts.test.ts` cobrem estado, duas pinturas, persistência, cadastro posterior, rota com obstáculos, retomada, desvios, fotos, validação do banco, perda de confirmação e proteção dos pagamentos. Foi usado PostgreSQL local via PGlite. O roteiro também foi percorrido com DOM simulado e duas instâncias independentes.

Ainda requerem validação manual a aparência e o áudio no navegador, controle físico e toque, os trajetos com tráfego ao vivo, frete simultâneo com a história pausada e duas pessoas em uma sala real com desconexão e retomada nas três missões. Os testes automáticos de rede e de Cloud isolados não substituem essa sessão.

Na seleção de 155 testes, 154 passaram juntos e o teste de recuperação do PostgreSQL em disco passou ao ser repetido no D após faltar espaço em C. Os seis testes filtrados por `sunday` passaram em série, incluindo a simulação com PGlite das migrações 001 a 026, duas leituras de dispositivo, tentativas de pular etapas e confirmação perdida nas três missões. Há sobreposição entre essas duas seleções. A tentativa com Chrome sem interface não produziu uma validação visual.
