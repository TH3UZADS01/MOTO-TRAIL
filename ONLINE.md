# Publicar multiplayer: GitHub + Vercel + servidor

O online está implementado, mas não é publicado automaticamente ao enviar somente o frontend à Vercel. São dois serviços do mesmo repositório.

## Testar no computador

1. `npm install`
2. Terminal 1: `npm run server` (porta 8787).
3. Terminal 2: `npm run dev`.
4. Abra duas abas independentes. Na primeira, Passear com amigos → apelido → Criar sala. Na outra, use o código e outro apelido. Cada aba tem sua própria sessão.
5. Para executar a suíte de rede: `npm run test:online`.

## Assistência entre jogadores

- **Chupeta:** pare a moto com menos de 15% de carga ao lado da moto doadora em até 4 m. O doador precisa estar parado, com o motor ligado e mais de 40% de carga. Pressione **Y** ou toque em **Pedir chupeta** e aguarde o aceite. Após 5 s, o receptor fica com 25% e o doador perde 5 pontos percentuais. O intervalo por receptor é de 2 min.
- **Empurrão:** com os dois a pé junto de uma moto compatível com tranco, o ajudante oferece a ajuda em até 3 m e o dono aceita. O dono usa **P** para empurrar e segura a embreagem como de costume. O ajudante fica do outro lado da moto e os dois seguram o avanço na mesma direção. O teto combinado é de 9,5 km/h no plano. O dono solta a embreagem ao atingir o mínimo de 4, 5 ou 6 km/h, conforme o modelo.
- **Y** aceita quando houver um pedido aberto. **Esc** recusa ou cancela. As mesmas ações têm botões de toque.
- O servidor anuncia `assistanceVersion: 1` em `/health` e na entrada na sala. O protocolo do mapa continua igual. Prefira atualizar o servidor antes do cliente. Se os deploys forem automáticos e terminarem em outra ordem, a sala continua acessível e o recurso aparece quando os dois lados oferecerem suporte.
- A chupeta entre visitantes grava no save local. Para contas Cloud, aplique primeiro a `032_multiplayer_assistance.sql` depois da 031. Configure `SUPABASE_URL` e `SUPABASE_SECRET_KEY` somente no servidor de salas. Também é aceita a credencial JWT legada em `SUPABASE_SERVICE_ROLE_KEY`. A chave nunca deve ser incluída em `VITE_*` ou no frontend. Sem essa configuração, a chupeta de contas fica indisponível. Empurrão, sintomas remotos e chupeta entre visitantes continuam disponíveis.

## 1. GitHub

Envie o projeto inteiro, incluindo package-lock.json, public/audio, server, src, vercel.json e Dockerfile. Não envie node_modules, dist, server-data ou arquivos .env. .gitignore já contém essas exclusões. server-data guarda credenciais de reconexão e nunca deve ser publicado.

## 2. Frontend na Vercel

Importe o repositório, raiz do projeto, framework Vite. Instalação `npm ci`, build `npm run build`, saída `dist`. vercel.json já define isso. Guarde a URL HTTPS final, por exemplo https://pe-na-estrada.vercel.app.

## 3. Servidor no Render (ou servidor Node equivalente)

Crie um Web Service a partir do mesmo repositório. Runtime Node, build `npm ci --omit=dev`, start `npm run server`. Uma única instância: não habilite escalonamento horizontal, pois esta implementação usa um arquivo local de sessões.

Variáveis do servidor:

```
NODE_ENV=production
HOST=0.0.0.0
DATA_DIR=/var/data/pe-na-estrada
ALLOWED_ORIGINS=https://SEU-PROJETO.vercel.app
```

O Render fornece PORT automaticamente. Configure um disco persistente montado em `/var/data`. Discos persistentes no Render exigem serviço pago; nenhum serviço ou assinatura foi contratado por este projeto. Como alternativa, use uma máquina Node com diretório durável e proxy HTTPS/WebSocket, ou o Dockerfile com volume montado em `/data`.

Health check: `/health`. A resposta deve conter `ok: true`. Endpoint WebSocket: `/ws`. No Render, por exemplo: `wss://SEU-SERVIDOR.onrender.com/ws`.

ALLOWED_ORIGINS aceita origens exatas separadas por vírgula, sem barra final. Adicione domínios de preview explicitamente se precisar testá-los. Não use a URL do backend nesse campo: ele contém as URLs do frontend autorizado.

## 4. Conectar os dois serviços

Na Vercel → Settings → Environment Variables:

```
VITE_MULTIPLAYER_URL=wss://SEU-SERVIDOR.onrender.com/ws
```

Marque os ambientes desejados e faça novo deploy. Variáveis VITE são incorporadas no build; só salvar a variável não altera uma versão já publicada. O endpoint é público, não uma senha. Site HTTPS exige wss://.

## 5. Validação na internet

Abra a URL da Vercel em dois dispositivos. Crie uma sala, envie o convite e entre pelo segundo dispositivo. Confira apelidos, movimento, troca de moto e saída. Desconecte temporariamente a rede e restaure em menos de cinco minutos e selecione **Reconectar ao servidor**. Só considere a hospedagem validada após esse teste externo; os testes executados neste projeto foram locais.

## Comportamento e limites

Até 4 jogadores por sala. Estado enviado a 10 Hz e interpolado no cliente. Motos remotas mostram o modelo escolhido e apelido; sem colisão entre jogadores. Todos usam o mesmo mundo e ciclo de dia/noite, identificados pela versão do protocolo. Menu/aba fora de foco para apenas o próprio jogador.

Sessões são gravadas antes da confirmação de entrada, com checkpoints de posição a cada segundo. Um crash pode perder até aproximadamente um segundo de posição. A sala reserva a vaga por 300 segundos após detectar a desconexão. O piloto pode tentar novamente pelo painel ou voltar ao solo. Uma reconexão confirmada recupera a posição com velocidade zero e troca a credencial. Recarregar a página cancela o frete ativo. Reiniciar o servidor exige o mesmo DATA_DIR durável; não se deve usar disco efêmero para prometer continuidade.

Publique a reconexão no frontend e no servidor a partir do mesmo commit. O servidor mantém a sala enquanto houver viajantes conectados ou vagas reservadas. Em uma reconexão à mesma sala, o frete continua se o contrato ativo na página corresponder ao registrado pelo servidor.

Servidor valida tipos, limites, versão, origem e frequência. Payload máximo de 4 KB, limite de mensagens por conexão, limite global de conexões/salas e heartbeat. Posições são informadas pelos clientes: não há simulação autoritativa ou anticheat completo. As salas continuam acessíveis por código, inclusive para visitantes. As contas opcionais usam um serviço próprio de autenticação. [Configuração do Moto Trail Cloud](CLOUD.md)

A Vercel atualmente suporta WebSockets, mas funções com múltiplas instâncias precisam de armazenamento/coordenação externos para salas compartilhadas. Este backend foi deliberadamente implementado como serviço Node de instância única com disco persistente; não coloque server/index.mjs em uma Function esperando compartilhar o Map de salas.

Fontes consultadas:
- https://vercel.com/docs/functions/websockets
- https://render.com/docs/websocket
- https://render.com/docs/disks

## Som dos outros jogadores

A buzina e os motores dos outros jogadores têm volume por distância e direção estéreo relativa à câmera. H ou LB envia a buzina somente à sala atual. Indicadores opcionais no estado da sala reproduzem arranque lento, lenta irregular e pipocos e exibem farol fraco. O histórico e os valores detalhados de manutenção ficam no save.

## Mapa de 20 km — protocolo v5

Esta atualização exige publicar tanto o servidor no Render quanto o frontend na Vercel. Ambos usam `vale-horizonte-v5`; salas antigas v3/v4 são descartadas e os jogadores precisam criar/entrar em uma sala nova. Os limites de posição abrangem o vale ampliado e a velocidade aceita a Pop a 100 km/h. O tempo de conexão inicial foi ampliado para 60 segundos para tolerar a inicialização de servidores gratuitos. Isso não substitui a necessidade de verificar os logs se o host continuar encerrando conexões.

Gasolina é local, salva por moto no navegador, e não sincronizada entre jogadores. Cada pessoa abastece sua própria moto.

A revisão de serras, bifurcações e terra usa v5 porque o relevo e as posições das vias mudaram. Depois do push, confira ambos os deploys; se o Render não atualizar automaticamente, use Manual Deploy → Deploy latest commit. `/health` deve retornar `world: vale-horizonte-v5`. Recarregue todos os clientes e crie uma sala nova. O erro de incompatibilidade agora informa a versão do servidor e a necessidade de atualizar Render/Vercel.

## Revisão anterior — protocolo v6

CG 150, cores por moto, vegetação e litoral usam `vale-horizonte-v6` nos dois lados. Publique o mesmo commit no Render e na Vercel; confira `/health`, recarregue os clientes e crie uma sala nova. O estado inclui opcionalmente `color` como `#RRGGBB`, validado pelo servidor. O limite de velocidade do protocolo passou a 34 m/s para comportar a CG (115 km/h). Motos e pilotos remotos continuam com interpolação; somente a buzina remota produz áudio. A seção v5 acima documenta a revisão anterior.

## UPDATE 01 — protocolo v7

A revisão atual usa `vale-horizonte-v7`. Publique Vercel e Render juntos e crie uma sala nova. O servidor valida `bodyLean` entre -1 e 1, `wheelie` entre 0 e π/4, e velocidade até 38 m/s. Poses são interpoladas; o ciclo de iluminação usa o timestamp dos snapshots existentes, sem criar mensagens adicionais. Faróis são calculados em cada cliente a partir do mesmo horário. Motores/corte de giro continuam locais; somente buzinas são transmitidas como áudio/evento remoto. Instruções e testes em [UPDATE-01.md](UPDATE-01.md).
