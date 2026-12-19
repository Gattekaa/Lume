# Backend

Next.js Route Handlers, Socket.IO e **Prisma ORM 7** sobre PostgreSQL. O banco foi reiniciado e a estrutura consolidada em uma única migração inicial. Não existem tabelas de contas, autenticação pessoal ou histórico legado de migrações SQL.

## Configuração e cliente

O scaffold foi criado pelo comando oficial:

```sh
npx prisma@prev init --datasource-provider postgresql --output ../server/generated/prisma --no-skills
```

- `prisma7.config.ts`: configuração gerada pelo Prisma, com dotenv e conexão direta para a ferramenta de migração (`DATABASE_DIRECT_URL`, com fallback para `DATABASE_URL`).
- `prisma/schema.prisma`: modelos, relações, índices, mapeamento de colunas e enum `ParticipantRole`.
- `prisma/migrations/*_init/migration.sql`: única migração inicial.
- `server/database.ts`: cria `PrismaClient` com `PrismaPg`; o Prisma é responsável pelo pool de consultas.
- `src/app/api/`: Route Handlers HTTP do Next para criação, convite, retomada, saúde e limpeza.
- `server/http/`: composição dos serviços HTTP, validação de requisições e tratamento de erros; sem Express.
- `server/realtime/`: composição do Socket.IO, adaptador PostgreSQL, manutenção periódica e handlers por domínio.
- `api/realtime.ts`: entrada exclusiva do Socket.IO na Vercel.
- `server/rooms/`: persistência, transações, snapshots e limpeza de salas expiradas.
- `server/realtime/connection.ts`: identidade da conexão, autorização e transações das mutações de sala.
- `server/realtime/{chat,presentation,moderation,media,signaling,watch}.ts`: handlers separados por domínio. Eles usam o contexto da conexão e não criam clientes de banco ou pools adicionais.
- `server/security.ts`: capacidades opacas, validação e erros públicos.
- `server/usage.ts`: operações de métricas com Prisma.

Os serviços HTTP reutilizam um cliente Prisma por instância, inclusive durante o hot reload do Next. Cada instância de tempo real tem seu próprio cliente e reutiliza a inicialização da Function. O pool separado de `pg` atende ao adaptador Socket.IO e seu `LISTEN/NOTIFY`; o CRUD permanece no Prisma.

## HTTP e conexão local

A API usa os Route Handlers nativos do App Router, com `Request`/`Response` e parâmetros dinâmicos assíncronos. Os handlers traduzem HTTP e delegam as operações aos serviços de sala:

| Método | Caminho | Operação |
| --- | --- | --- |
| `POST` | `/api/rooms` | Criar sala e credencial do anfitrião. |
| `GET` | `/api/invites/:invite` | Conferir convite válido. |
| `POST` | `/api/invites/:invite/join` | Reservar participação de convidado. |
| `POST` | `/api/rooms/:id/resume` | Retomar com a capacidade da aba. |
| `GET` | `/api/health` | Conferir acesso ao banco. |
| `GET` | `/api/cleanup` | Executar limpeza com autenticação do cron. |

As respostas privadas usam `Cache-Control: no-store`. Payloads JSON são validados e limitados a 16 KB. Origens externas não autorizadas são recusadas; não há middleware Express, configuração `trust proxy` ou dependência de CORS.

O cliente chama `/api` e `/api/realtime/socket.io` na mesma origem da página. `npm run dev` e `npm start` combinam Next e Socket.IO no servidor HTTP local, usando `PORT` com padrão `3000`. Na Vercel, o Next atende as rotas HTTP e somente o endpoint WebSocket é encaminhado à Function de Socket.IO.

Os limites de HTTP não confiam em um `X-Forwarded-For` enviado livremente pelo cliente. Na Vercel, o endereço vem do cabeçalho preenchido pela plataforma; no servidor local, a origem do endereço é a conexão TCP e o cabeçalho interno é sobrescrito antes de encaminhar a requisição ao Next.

## Migrações

```sh
npm run db:migrate
```

Esse comando chama diretamente `prisma migrate deploy --config prisma7.config.ts`. O histórico pertence ao Prisma (`_prisma_migrations`). Não há spawn de CLI, baselining ou alteração de schema durante uma requisição ou inicialização do servidor.

Para desenvolver uma mudança de schema:

```sh
npx prisma@prev migrate dev --name nome_da_mudanca --config prisma7.config.ts
npx prisma@prev generate --config prisma7.config.ts
```

Funções, triggers e a view de métricas são recursos nativos do PostgreSQL incluídos no SQL da migração inicial, conforme o fluxo de customização do Prisma Migrate. Preserve-os ao criar migrações futuras. A migração inicial foi gerada com `migrate dev --create-only`, complementada com esses recursos e aplicada com `migrate deploy`.

O CRUD usa os modelos gerados. Os poucos comandos nativos usam exclusivamente tagged templates parametrizados de Prisma: lock `FOR UPDATE`, incremento atômico de janela de requisições, atualização atômica de pico e função de concessão de captura. Não há `queryRawUnsafe`, concatenação de entrada do usuário ou consulta ao banco pelo navegador.

## Salas sem contas

Criar uma sala gera uma credencial opaca do anfitrião e um convite separado. Credenciais ficam na aba e são armazenadas no banco apenas por hash. O convite permite entrar como convidado; o backend valida papel e associação à sala em cada operação.

Nomes e título são atribuídos automaticamente. O backend controla concessão de apresentação, moderação e encerramento. Não há cadastro, login, cookies de identidade ou recuperação por conta.

## Consistência e tempo real

`Room`, `Invite`, `Session`, `Participation`, `Message`, `RateLimit`, `SocketIoAttachment` e `UsageDaily` mapeiam as tabelas físicas existentes no schema novo. Presença, apresentador, pedidos, reprodução e limites são compartilhados no banco. Mutações da sala usam transação Prisma com lock da linha; nomes e permissões se mantêm consistentes entre instâncias.

O adaptador oficial PostgreSQL do Socket.IO distribui chat, sinalização e desconexões entre Functions. A limpeza HTTP publica somente o UUID da sala por `pg_notify`, usando o Prisma. Cada instância de tempo real mantém uma conexão direta de manutenção, relê o estado no banco e atualiza ou desconecta apenas seus clientes locais. Pacotes grandes usam uma tabela auxiliar temporária. O cliente usa somente WebSocket e recupera o estado ao reconectar. Revisões evitam substituir snapshots novos por antigos.

Presença é renovada a cada 15 segundos com concessão de 45 segundos. Credenciais têm tolerância de dois minutos. Salas duram no máximo 24 horas; saída explícita do anfitrião remove os registros operacionais em cascata. Manutenção e cron limpam sessões expiradas.

Chat aceita 1–2000 caracteres, com até oito mensagens novas por dez segundos e últimas 100 mensagens retidas. Reenvios são deduplicados por participante e `clientId`. Os limites de eventos e requisições são compartilhados. A coleta de métricas preserva apenas totais diários sem copiar conteúdo do chat; veja [ANALYTICS.md](ANALYTICS.md).

Erros esperados têm mensagens públicas. Exceções do Prisma e do driver produzem respostas genéricas, sem retornar queries, parâmetros, stack ou credenciais. Logs da aplicação registram somente o tipo do erro.

## Verificação

`npm run test:integration` exige um banco descartável em `TEST_DATABASE_URL`, aplica a única migração com Prisma e executa os testes em sequência. O cliente SQL de fixtures fica em `tests/integration/test-database.ts`, separado do backend. A integração cobre autoridade, concorrência, métricas, duas instâncias, reconexão e expiração. Os testes não reiniciam nem apagam automaticamente o banco configurado na aplicação.

[Configuração na Vercel](DEPLOYMENT.md) · [Frontend](FRONTEND.md)

## Contratos internos

As mutações de socket usam `mutateRoom({ permission: "owner", broadcast: false }, operation)`. A operação recebe somente um contexto tipado com `transaction`, `room`, `runtime` e `participant`; a permissão e a decisão de publicar o snapshot ficam explícitas na chamada. `requireParticipant` valida o vínculo com o socket atual e aceita a permissão exigida por nome.

`server/rooms/access-service.ts` implementa criação, entrada e retomada. As rotas HTTP validam payloads e traduzem respostas. `server/rooms/repository.ts` contém acesso e locks do banco; `server/rate-limit.ts` mantém o incremento atômico de janelas, inclusive quando usado dentro da transação do chat. `server/policy.ts` centraliza duração máxima, concessões de presença e tamanho dos históricos. `saveRuntime` retorna a linha atualizada e não altera a linha recebida como argumento.
