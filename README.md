<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/lume-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/lume-logo-light.svg">
    <img src="./docs/assets/lume-logo-light.svg" width="260" height="72" alt="Lume">
  </picture>
</p>

<p align="center"><strong>Uma sala. Só vocês.</strong></p>
<p align="center">Compartilhe a tela, converse e assista junto. Sem cadastro.</p>

<p align="center">
  <a href="#recursos">Recursos</a> ·
  <a href="#rodando-localmente">Instalação</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#documentação">Documentação</a>
</p>

![Página inicial do Lume em tema escuro, com acesso direto à criação de sala e demonstração do player](./docs/assets/lume-preview.png)

Lume é uma aplicação de salas privadas e temporárias para compartilhar uma tela e estar junto, sem criar uma conta. Abra a sala, envie o convite e comece a conversa. Ao sair, o anfitrião encerra a sessão para todos.

Projeto de portfólio em desenvolvimento, com frontend, backend e testes de ponta a ponta incluídos.

## Recursos

- **Entrada por link:** anfitrião e convidados entram direto, sem formulários, perfis ou login.
- **Tela e voz em tempo real:** compartilhe uma aba, janela ou tela inteira via WebRTC. O microfone começa desligado.
- **Qualidade por espectador:** captura na resolução original; cada convidado escolhe adaptação automática, resolução e prioridade entre fluidez e nitidez para sua conexão.
- **Player integrado:** volume, microfone, qualidade, chat e tela cheia nos controles do vídeo, com interface adaptada ao celular.
- **Chat sobre o vídeo:** abra a conversa para mantê-la visível. Quando fechada, mensagens novas aparecem por seis segundos e somem.
- **Controle da sala:** o anfitrião aprova apresentações de convidados e pode revogar convites.
- **Sessões temporárias:** sem gravação de tela, vídeo ou áudio. As mensagens e os registros da sala são removidos ao encerrá-la.

O símbolo da marca é o mesmo usado no Gatree e no portfólio, com a paleta escura do Lume.

## Como funciona

1. Clique em **Abrir minha sala**.
2. Use **Copiar link**, na navbar, e envie o convite para as outras pessoas.
3. Clique em **Compartilhar tela** e escolha a origem no seletor do navegador. Quem já está na sala recebe a apresentação automaticamente.

Uma pessoa apresenta por vez. Não há limite numérico de participantes configurado; a capacidade prática depende da rede e dos dispositivos.

## Rodando localmente

Você precisa de **Node.js 24 LTS**, npm e Docker com Compose. Também é possível usar uma instância própria de PostgreSQL 17, ajustando `DATABASE_URL`.

Na pasta do projeto:

```sh
cp .env.example .env
npm ci

docker compose up -d --wait
npm run db:migrate
npm run dev
```

Abra [localhost:3000](http://localhost:3000). O comando inicia o Next e o Socket.IO no mesmo servidor HTTP e na mesma porta. Aplique as migrações com `npm run db:migrate` antes de iniciar; o backend não altera o schema durante a execução.

| Serviço | Endereço local |
| --- | --- |
| Aplicação Next.js | `http://localhost:3000` |
| API HTTP do Next | `http://localhost:3000/api` |
| Socket.IO | `http://localhost:3000/api/realtime/socket.io` |
| Saúde da API | `http://localhost:3000/api/health` |
| PostgreSQL | `localhost:55432` |

O Compose mantém o banco em um volume persistente. `docker compose down` encerra o serviço sem apagar esse volume.

### Configuração

O arquivo `.env.example` contém os valores de desenvolvimento local. Copie-o para `.env` e ajuste conforme o ambiente.

| Variável | Finalidade |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | URL pública canônica usada em SEO, Open Graph, sitemap e dados estruturados. Em produção: `https://trylume.vercel.app`. |
| `GOOGLE_SITE_VERIFICATION` | Token opcional fornecido pelo Google Search Console para verificar a propriedade do site. |
| `DATABASE_URL` | Conexão PostgreSQL usada pelo Prisma; também é o fallback local para notificações e migrações. |
| `DATABASE_DIRECT_URL` | Conexão direta para `LISTEN/NOTIFY`; obrigatória na Vercel, opcional localmente. |
| `CRON_SECRET` | Autenticação da limpeza agendada na Vercel. |
| `PORT` | Porta única da aplicação local; padrão `3000`. |
| `WEB_ORIGIN` | Origens exatas autorizadas, separadas por vírgula; localmente, `http://localhost:3000`. |
| `TEST_DATABASE_URL` | Opcional: banco descartável para os testes de integração. |

<details>
<summary><strong>Testando em outro aparelho na mesma rede</strong></summary>

Adicione o endereço do computador à lista de origens e reinicie `npm run dev`. Por exemplo, substituindo o IP pelo da sua máquina:

```dotenv
WEB_ORIGIN=http://localhost:3000,http://192.168.1.100:3000
```

Abra `http://192.168.1.100:3000` no outro aparelho. Página, API e Socket.IO usam essa mesma origem; somente a porta `3000` precisa estar acessível na rede. Gere o convite pela página aberta no IP para que o link também funcione nos outros dispositivos.

Captura de tela e microfone exigem um [contexto seguro](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts). Para testar essas funções fora de `localhost`, use HTTPS confiável na origem da aplicação. HTTP na rede local permite testar entrada, chat e recepção compatível, mas não libera essas permissões de captura.

</details>

### Build e execução

```sh
npm run build
npm start
```

`npm start` serve o build do Next e o Socket.IO na mesma porta. Em produção local, configure HTTPS e as origens permitidas. Na Vercel, a API continua sendo atendida pelo Next e o Socket.IO usa sua própria Function.

## SEO e compartilhamento

Metadados centralizados, URLs canônicas, Open Graph e Twitter Cards com a marca do Lume. A página inicial inclui dados estruturados de site e aplicação web. Favicon, ícone para iOS e manifest usam o mesmo símbolo do Gatree e do portfólio.

O sitemap contém somente a página inicial e o guia da extensão. Criação de sala, convites e salas usam `noindex`; previews da Vercel também ficam fora da indexação. Configure `NEXT_PUBLIC_APP_URL` antes de publicar.

## Deploy na Vercel

O projeto inclui Route Handlers do Next para a API HTTP, uma Function exclusiva de Socket.IO, limpeza agendada e migrações para rodar no mesmo projeto Vercel. Configure um PostgreSQL persistente, suas URLs de consulta/conexão direta e as variáveis indicadas em [.env.vercel.example](./.env.vercel.example).

Veja o [guia de deploy](./docs/DEPLOYMENT.md) para configuração, reconexão, limpeza e conferência após publicar. A integração local já cobre duas instâncias; a execução na plataforma deve ser validada depois do deploy.

## Arquitetura

```mermaid
flowchart LR
    A["Navegador · anfitrião"] <-->|"Tela e voz · WebRTC"| B["Navegador · convidado"]
    A <-->|"HTTP · /api"| N["Next.js · Route Handlers"]
    B <-->|"HTTP · /api"| N
    A <-->|"WebSocket"| S["Function · Socket.IO"]
    B <-->|"WebSocket"| S
    N <--> P[("PostgreSQL · estado e LISTEN/NOTIFY")]
    S <--> P
```

| Camada | Tecnologias |
| --- | --- |
| Frontend | Next.js App Router, React, React Query, TypeScript e Tailwind CSS 4 |
| Interface | Radix UI, Phosphor Icons e fonte Geist local |
| Backend | Route Handlers do Next.js, Socket.IO, adaptador PostgreSQL e Zod |
| Mídia | WebRTC entre participantes, com descoberta via STUN |
| Persistência | PostgreSQL, Prisma ORM 7 e Prisma Migrate |
| Testes | Node.js Test Runner, Playwright e axe |

O backend gerencia salas, convites, presença, permissões, chat e sinalização. **Tela e voz trafegam diretamente entre os participantes**, sem passar pelo servidor da aplicação. A preferência de qualidade de cada convidado ajusta a codificação de sua conexão antes do envio.

O banco mantém salas, participações, presença, apresentador, estado de reprodução e as últimas 100 mensagens durante a sessão. O adaptador PostgreSQL do Socket.IO distribui eventos entre instâncias, e o cliente recupera a sala quando uma Function encerra sua conexão. A sala dura no máximo 24 horas; uma queda involuntária do anfitrião permite até dois minutos para reconexão.

### Limitações atuais

- **Conectividade:** há STUN, mas ainda não há TURN. Algumas redes podem impedir a conexão de tela e voz.
- **Escala:** o WebRTC usa conexões diretas entre participantes; o apresentador envia uma cópia por espectador. O upload e o processamento crescem conforme a sala aumenta.
- **Áudio da captura:** as opções disponíveis dependem do navegador e do sistema. Para compartilhar conteúdo web durante uma chamada externa, prefira uma aba com o áudio dela, evitando capturar toda a saída do sistema.
- **Tela cheia no iPhone:** quando o navegador não permite fullscreen ou bloqueio de orientação, o app usa um modo horizontal dentro da página.
- **Extensão:** baixe o ZIP na página `/extension`, acessível pela navbar. Extraia a pasta e siga o guia de instalação manual para Chrome, Brave ou Edge no computador.
- **Sincronização externa:** a sala exibe o estado de reprodução e o acesso à extensão. O vídeo e seus controles ficam no site externo. A extensão Manifest V3 e o adaptador do Internet Archive são experimentais; o provedor real e serviços comerciais de streaming não têm suporte confirmado.

## Prisma e tratamento de erros

O backend usa o cliente tipado do Prisma. A configuração foi criada com `npx prisma@prev init`; o banco novo usa somente a migração `init` em `prisma/migrations`. `npm run db:migrate` executa Prisma Migrate Deploy. O adaptador PostgreSQL do Socket.IO mantém a comunicação entre instâncias.

No frontend, React Query gerencia as requisições HTTP e o cache atualizado pelos eventos da sala. Criação e entrada não têm retry automático. A aplicação inclui 404, validação de rotas malformadas, error boundary de rota e fallback global, com ações de recuperação.

## Métricas de uso

Totais diários preservam salas criadas/encerradas, primeiras conexões, pico de participantes por sala, quantidade de mensagens e tempos acumulados. O histórico não contém conteúdo do chat ou identificadores de pessoas/salas. Médias são calculadas na consulta.

Consulte ou exporte para CSV com o [guia de métricas](./docs/ANALYTICS.md). A coleta começa nas salas criadas no banco inicializado.

## Testes

```sh
npm test                  # Testes unitários, sem banco ou navegador
npm run test:integration  # API, Socket.IO e PostgreSQL
npm run test:e2e          # Fluxos no navegador, executados em sequência
```

Os testes de integração exigem `TEST_DATABASE_URL` apontando para um banco descartável; a variável pode estar em `.env`. Eles iniciam sua própria infraestrutura temporária para HTTP e Socket.IO.

Para os testes de navegador, mantenha a aplicação em execução e tenha **Google Chrome instalado**. É possível selecionar um cenário com `npm run test:e2e -- invite` e consultar todos com `npm run test:e2e -- --list`. Verificações que exigem Brave, rede local ou captura nativa ficam fora da suíte padrão e são executadas explicitamente.

A lista completa, os requisitos e os limites de cada cenário estão em [tests/README.md](./tests/README.md). Para verificar os tipos e a compilação, use `npm run typecheck` e `npm run build`.

## Estrutura

```text
src/          Interface, Route Handlers HTTP e cliente de mídia
api/          Entrada da Function Socket.IO na Vercel
server/       Serviços HTTP, eventos em tempo real e ciclo de vida das salas
shared/       Contratos e validações compartilhados
prisma/       Schema Prisma e única migração inicial
extension/    Extensão experimental Manifest V3
scripts/      Geração de mídia de teste e build da extensão
tests/        Testes unitários, integração e navegador
docs/         Documentação técnica e identidade visual
```

## Documentação

- [Frontend](./docs/FRONTEND.md) — navegação, componentes e estado da interface.
- [Métricas de uso](./docs/ANALYTICS.md) — definições, privacidade, consultas e exportação.
- [Deploy na Vercel](./docs/DEPLOYMENT.md) — variáveis, banco, endpoints e verificação.
- [Backend](./docs/BACKEND.md) — salas, permissões, persistência e eventos.
- [Mídia](./docs/MEDIA.md) — captura, negociação e transmissão WebRTC.
- [Design](./docs/DESIGN.md) — tema e decisões de interface.
- [Extensão](./docs/EXTENSION.md) — protocolo, adaptador e limitações do experimento.
- [Validação](./docs/VALIDATION.md) — verificações realizadas e pendências.
