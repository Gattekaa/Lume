# Validação e cobertura

A validação combina verificações de tipos, testes unitários, integração com PostgreSQL e cenários de navegador. Os comandos e requisitos de cada cenário estão em [tests/README.md](../tests/README.md).

## Verificações básicas

```sh
npm run typecheck
npm test
npm run build
```

Os testes unitários não exigem banco ou navegador. O build gera o cliente Prisma, os assets da extensão e a aplicação Next.js.

## Integração com PostgreSQL

```sh
npm run test:integration
```

Defina `TEST_DATABASE_URL` com um banco descartável. O comando aplica as migrações e executa os arquivos de integração em sequência. Os servidores HTTP e Socket.IO usam portas temporárias.

| Área | Cobertura |
| --- | --- |
| Salas e convites | Criação, entrada concorrente, permissões, retomada, revogação e encerramento. |
| Chat | Entrega, deduplicação, limites e exclusão com a sala. |
| Consistência | Estado entre instâncias, sinalização, reconexão, presença e expiração. |
| Métricas | Primeira presença, contadores, buckets UTC, rollback e relatórios sem conteúdo do chat. |
| Requisições | Payloads limitados, validação de origem e tratamento de erros. |

## Cenários de navegador

Com a aplicação local em execução e Chrome instalado:

```sh
BROWSER_CANONICAL_URL=http://localhost:3000 npm run test:e2e
```

Use o mesmo valor de `NEXT_PUBLIC_APP_URL` em `BROWSER_CANONICAL_URL` ao ajustar a configuração local. É possível selecionar cenários pelo nome, como `npm run test:e2e -- invite`.

Os cenários cobrem entrada por convite, controles do player, chat, compartilhamento, preferência de qualidade por receptor, reconexão, layout responsivo e recuperação de erros. As verificações de acessibilidade usam axe nos estados previstos por cada cenário.

O cenário `seo` verifica metadados no HTML sem JavaScript, canônicas, Open Graph, Twitter Cards, JSON-LD, imagem de compartilhamento, sitemap, robots, manifest e ícones. Salas e convites devem informar `noindex`, e o acesso de um crawler não deve criar uma sala ou participação.

## Mídia e extensão

As fixtures de mídia usam canvas e áudio sintéticos com RTP nativo. Cenários especializados exercitam captura de abas sintéticas, adaptação de qualidade e renegociação. Consulte os requisitos antes de executar verificações que dependem de Brave, recursos do Chrome ou rede local.

O download da extensão é verificado como ZIP real, incluindo manifesto, assets e a origem autorizada. A ponte e o adaptador HTML5 também possuem fixtures. Esses cenários não equivalem a instalar a extensão em um perfil pessoal ou validar um serviço externo de streaming.

## Limites da cobertura

- Viewports mobile não substituem testes em iPhone ou Android físicos.
- Fixtures sintéticas não comprovam captura de janelas, áudio do sistema ou seleção de dispositivos em todos os navegadores.
- Conexões locais não comprovam conectividade WebRTC entre redes distintas ou restritivas.
- A presença de uma metatag de verificação não confirma a conclusão da validação por um serviço externo.
