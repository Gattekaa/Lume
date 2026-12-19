# Deploy na Vercel

Frontend, API HTTP e Socket.IO podem ser publicados no mesmo projeto Vercel. A API HTTP usa Route Handlers do Next. O Socket.IO tem uma Function Node.js própria com Fluid Compute; não é necessário hospedar um processo Node em outro provedor. A aplicação continua dependendo de um PostgreSQL persistente, que pode ser conectado pelo Marketplace da Vercel.

## Preparação

1. Crie ou conecte um PostgreSQL ao projeto (por exemplo, Neon pelo Marketplace). Use bancos separados para Production e Preview.
2. Obtenha uma URL para consultas e uma URL **direta** para o mesmo banco. `LISTEN/NOTIFY` exige uma sessão persistente: não use um endpoint com PgBouncer em modo transaction em `DATABASE_DIRECT_URL`. No Neon, use a URL sem `-pooler` nessa variável.
3. Importe a pasta do projeto na Vercel, com preset **Next.js** e Node.js 24. Mantenha **Fluid Compute** habilitado.
4. Configure as variáveis abaixo antes do build e publique o projeto.

Use [.env.vercel.example](../.env.vercel.example) como referência. Não envie o `.env` local para a Vercel.

| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | URL PostgreSQL com TLS; pode ser a URL com pooler. |
| `DATABASE_DIRECT_URL` | URL direta ou session-mode para o **mesmo banco**, com suporte a `LISTEN/NOTIFY`. |
| `NEXT_PUBLIC_APP_URL` | URL canônica HTTPS para SEO e compartilhamento; em produção, `https://trylume.vercel.app`. |
| `GOOGLE_SITE_VERIFICATION` | Opcional: token de verificação do Google Search Console. |
| `WEB_ORIGIN` | Origem HTTPS exata do app, como `https://seu-projeto.vercel.app`. Aceita várias origens separadas por vírgula. |
| `CRON_SECRET` | Segredo aleatório de pelo menos 32 bytes para autenticar a limpeza agendada. |

O frontend usa caminhos relativos na mesma origem da página: `/api` para HTTP e `/api/realtime/socket.io` para Socket.IO. Remova a antiga variável `NEXT_PUBLIC_API_URL` de ambientes já configurados; ela não é mais utilizada. `PORT` só se aplica à execução local.

As URLs e o domínio no exemplo são placeholders. Para gerar um segredo localmente, use `openssl rand -hex 32` e salve o resultado diretamente na variável da Vercel.

Para um primeiro deploy, o domínio normalmente segue o nome do projeto. Se a URL escolhida pela Vercel for diferente, corrija `WEB_ORIGIN` e `NEXT_PUBLIC_APP_URL` e faça outro deploy. Domínios customizados e previews precisam estar na lista exata de origens; não há liberação por curinga.

## SEO e compartilhamento

`NEXT_PUBLIC_APP_URL` centraliza o domínio usado nas URLs canônicas, Open Graph, Twitter Cards, sitemap e dados estruturados. Configure o domínio público definitivo antes do build; a origem da requisição não altera os links canônicos.

Somente `/` e `/extension` entram no sitemap. As páginas `/new`, `/join/...` e `/room/...` recebem `noindex, nofollow` no HTML e no header `X-Robots-Tag`. Os previews da Vercel bloqueiam indexação e geram sitemap vazio. O cartão de compartilhamento usa apenas a marca e textos públicos, sem consultar dados das salas.

O token `GOOGLE_SITE_VERIFICATION` habilita a tag de verificação quando informado. A propriedade precisa ser verificada no Search Console; o app não envia o sitemap ao Google automaticamente.

## Build e endpoints

O [vercel.json](../vercel.json) configura:

- `npm run db:migrate && npm run build`: aplica as migrações antes de compilar. O usuário PostgreSQL precisa das permissões de criação/alteração de tabelas.
- `src/app/api/`: Route Handlers do Next para a API HTTP.
- `api/realtime.ts`: Function exclusiva de Socket.IO que exporta um servidor HTTP Node e recebe upgrades WebSocket, com duração máxima de 300 segundos.
- `/api/realtime/socket.io`: único endpoint encaminhado por rewrite à Function de tempo real. As rotas HTTP não passam por esse rewrite.
- `/api/cleanup`: limpeza diária às 04:00 UTC, autenticada com `CRON_SECRET`.

O build executa Prisma Migrate Deploy com `prisma7.config.ts`, usando a conexão direta. Há uma única migração inicial e o histórico é mantido em `_prisma_migrations`. A Function não executa migrações nem lê arquivos SQL durante o atendimento. O cliente Prisma é gerado no postinstall e no build.

A saúde da aplicação fica em `https://SEU_DOMINIO/api/health`. Esse endpoint verifica o acesso SQL e o schema, mas não substitui o teste de comunicação entre clientes.

## Como a execução distribuída funciona

Cada Function mantém somente suas conexões locais. Sala, apresentador, pedidos, sequência de reprodução, deduplicação de comandos, permissões, presença e limites de requisições ficam no PostgreSQL. As mutações da sala usam lock de linha para serializar decisões entre instâncias.

O adaptador oficial `@socket.io/postgres-adapter` distribui broadcasts, sinalização e desconexões por `LISTEN/NOTIFY`. A limpeza nos Route Handlers publica apenas o UUID da sala por `pg_notify`, usando o Prisma; não inicializa Socket.IO. Um listener de manutenção em cada Function relê a sala e atualiza ou encerra as conexões locais. Pacotes maiores, como SDP, usam uma tabela auxiliar temporária. O adaptador e o listener de manutenção mantêm sessões SQL dedicadas abertas para notificações; considere esse consumo no limite de conexões do banco e mantenha a Function e o banco próximos geograficamente.

O cliente usa exclusivamente o transporte WebSocket, sem long-polling ou necessidade de afinidade por cookie. Quando uma Function termina, o cliente reconecta com backoff, autentica novamente com a credencial da aba e recupera o estado compartilhado. A captura e o microfone existentes são preservados durante quedas de transporte; saída explícita, encerramento ou remoção liberam os dispositivos. A negociação entre participantes é refeita após a reconexão.

A presença é renovada a cada 15 segundos e usa uma concessão de 45 segundos. A credencial conserva a tolerância de dois minutos. Se uma Function morrer sem executar seu callback de desconexão, outra instância detecta a concessão vencida. Estado recebido fora de ordem não substitui uma revisão mais recente da sala.

Tela e voz continuam em WebRTC direto entre navegadores. O PostgreSQL e a Function transportam mensagens de controle; não recebem os bytes da transmissão.

## Limpeza e expiração

Instâncias com sockets ativos executam manutenção a cada 15 segundos. A criação de uma sala também executa limpeza. O cron diário remove registros vencidos mesmo sem usuários conectados. O cron é idempotente e recusa chamadas sem a credencial correta.

Convites e credenciais vencidos são rejeitados nas consultas, independentemente de o cron já ter removido os registros. Salas duram no máximo 24 horas; ao sair explicitamente, o anfitrião encerra e apaga a sala imediatamente.

## Conferência após publicar

1. Abra `/api/health`: deve retornar `{ "ok": true }`.
2. Crie uma sala e entre pelo convite em outro navegador. Confira presença, chat, transmissão e áudio.
3. Interrompa temporariamente a conexão de um cliente e confira a recuperação da mesma sala.
4. Revogue o convite e confira a rejeição do antigo. Ao sair como anfitrião, os convidados devem receber o encerramento.
5. Confira o cron e os logs da Function, sem registrar tokens ou URLs de conexão.

A integração local cobre duas instâncias independentes e o formato de endpoint de tempo real usado pela Vercel. Consulte [VALIDATION.md](VALIDATION.md) para a execução registrada. Publicação real, banco gerenciado e execução do cron na plataforma precisam ser verificados após configurar o projeto. Ainda não há TURN: algumas redes podem impedir o WebRTC, mesmo com a API funcionando.

## Referências

- [Vercel: WebSockets, Socket.IO e limites de execução](https://vercel.com/docs/functions/websockets).
- [Socket.IO: adaptador PostgreSQL](https://socket.io/docs/v4/postgres-adapter/).
- [Vercel: configuração de Cron Jobs](https://vercel.com/docs/cron-jobs/quickstart).


## Métricas agregadas

A migração inicial inclui a estrutura de métricas e é aplicada pelo mesmo build. Os agregados em `usage_daily` e a view `usage_daily_report` ficam no PostgreSQL configurado; não exigem um serviço de analytics ou nova variável. A limpeza das salas preserva esses totais. Acesso e exportação são feitos pelo banco ou pelo script privado descrito em [ANALYTICS.md](ANALYTICS.md), sem endpoint público.
