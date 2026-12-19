# Testes

## Comandos principais

| Comando | Executa | Requisitos |
| --- | --- | --- |
| `npm test` | Testes unitários em `tests/*.test.ts`. | Dependências instaladas; não usa banco nem navegador. |
| `npm run test:integration` | Aplica a migração Prisma e executa a integração real da API, Socket.IO e PostgreSQL em `tests/integration/`. | `TEST_DATABASE_URL` apontando para um banco descartável. Carrega `.env` quando existe; falha se a variável estiver ausente. As duas URLs usadas pelo CLI são substituídas pela URL de testes. |
| `npm run test:e2e` | Suíte de navegador padrão, um cenário por vez, interrompendo na primeira falha. | Aplicação ativa em localhost:3000 e Google Chrome instalado. |

O comando de integração inicia sua própria infraestrutura HTTP e Socket.IO em portas temporárias. Não use o banco de uso cotidiano para os testes.

Para executar um cenário específico ou consultar os disponíveis:

```sh
npm run test:e2e -- invite
npm run test:e2e -- chat-notifications room-layout
npm run test:e2e -- --list
```

O cenário especializado `errors` exige uma versão de produção em execução (`npm run build` e `npm start`), com a API ativa. Valida as telas de erro publicadas sem o overlay de desenvolvimento do Next.

A suíte padrão reúne todos os arquivos `*.browser.mjs`, exceto as verificações especializadas: `automatic-sharing` e `media-browsers` exigem Brave no macOS; `hydration` exige a URL de um Next em desenvolvimento; `lan` exige configuração da rede local; `native-text-quality`, `tab-audio-isolation` e `motion-quality` dependem de captura nativa ou recursos específicos do Chrome. `archive` é um diagnóstico externo do provedor, não um teste de aprovação. Execute esses cenários explicitamente com o mesmo comando e os requisitos descritos abaixo.

## Cenários e requisitos

- `npm run test:e2e -- seo`: navegador sem JavaScript com user agent de crawler social. Verifica metadados no HTML, canônicas, OG/Twitter, JSON-LD, imagem PNG real, ícones, manifest, robots e sitemap. Confere `noindex` e ausência de criação/entrada em salas durante o unfurl. Aceita `BROWSER_WEB_URL` para o endereço testado e `BROWSER_CANONICAL_URL` para o domínio esperado; o padrão canônico é `https://trylume.vercel.app`.

- `npm run test:e2e -- frontend`: layout e fluxo create/chat/settings em desktop/mobile.
- `npm run test:e2e -- watch`: status de reprodução externa em dois contextos Chrome, ausência de abas/player interno, permissões, reconexão e acesso à extensão sem sair da sala. O protocolo da extensão é simulado explicitamente.
- `npm run test:e2e -- media`: RTC real local com mídia sintética e captura canvas, lifecycle de tracks.
- `npm run test:e2e -- media-failure`: timeout20s injetado na negociação, chat/status da reprodução externa independentes e retry.
- `npm run test:e2e -- extension`: adaptador em fixture com chrome stub; não valida MV3 instalado.
- `npm run test:e2e -- archive`: inspeção diagnóstica do provedor real. Resultado observado: sem player acessível; não é evidência de suporte.

Browser tests exigem Chrome instalado e aplicação em localhost:3000, incluindo `/api` e `/api/realtime/socket.io`. Os testes de mídia substituem explicitamente o seletor por captura canvas e dispositivos sintéticos; o produto usa APIs nativas. Veja docs/VALIDATION.md.

- `npm run test:e2e -- design`: tema dark com preferência de sistema clara, responsividade, player da landing e auditoria automatizada axe WCAG A/AA; inclui fixture do layout do popup.

- `npm run test:e2e -- select`: popup dark em desktop/mobile, teclado/typeahead, Escape/foco, listas e nomes longos, seleção enviada à API sem ativar o microfone e axe com menu aberto. Usa dispositivos explicitamente simulados, sem dados pessoais.

- `npm run test:e2e -- invite`: convite na navbar em 320, 390, 768, 1024 e 1440px, URL oculta abaixo de 1024px, botão/confirmacão sem aumentar a altura, entrada real, revogação e popover de cópia manual com seleção, Escape e foco. Sem rolagem do documento. Clipboard isolado por fixture.

- `npm run test:e2e -- media-browsers`: regressão Brave → Chrome em processos reais separados no macOS; exige Brave e Chrome instalados. Usa captura canvas/áudio sintético, entrada durante apresentação, seis trocas e retry nos dois lados. Perfis pessoais não são usados.

- npm run test:e2e -- fullscreen-quality: Chrome com dois clientes e vídeo RTP de canvas 1920×1080; fullscreen nativo restrito a vídeo/chat, volume e mute no elemento de vídeo, controles ocultados por inatividade, chat opcional com rascunho/stream preservados, perfis de qualidade pelo popover do player, solicitados pelo receptor e aplicados ao sender de sua conexão, sem alterar captura; inclui troca dentro do fullscreen, teclado, painel mobile e axe e fallback expandido mobile sem API. Não comprova captura nativa ou taxa/resolução máximas em hardware/rede reais.

- npm run test:e2e -- sharing-ux: Chrome com mídia sintética; chamada de captura no clique com ativação, cancelamento sem reserva, ausência de etapa adicional/controle indisponível, pedido e aprovação de convidado e vídeo automático. Fixtures explícitas de AbortError antigo e bloqueio de áudio validam imagem muda com ação Ativar áudio e recuperação no clique. Não automatiza o seletor nativo nem comprova políticas idênticas em todos os navegadores.

- npm run test:e2e -- microphone: popover do player em desktop/mobile e fullscreen, ausência de captura ao abrir/selecionar desligado, troca ativa inclusive para padrão, recusa de dispositivo preservando a voz, liberação de tracks ao mutar, Escape em dois níveis, clique fora, foco e limites do viewport. Usa áudio nativo sintético e lista de dispositivos explícita. O teste select também valida o menu dentro do popover com axe.

- npm run test:e2e -- native-text-quality: captura getDisplayMedia nativa de uma aba sintética isolada em densidade 2×, escolhida exclusivamente por título; nenhuma substituição por canvas.captureStream, captura de desktop ou perfil pessoal. Compara fonte/captura/recepção, mede erro de luminância no mesmo tamanho de exibição e verifica ganho de detalhe ao trocar 1080p por Original sem recapturar. Usa fonte canvas apenas para desenhar o documento de referência, não como API de captura. NATIVE_CAPTURE_BROWSER=brave usa Brave para capturar e Chrome separado para assistir. Relatórios guardam somente dimensões e métricas de mídia da fixture. Não comprova reprodução idêntica em qualquer conteúdo, janela nativa, rede ou dispositivo.

- npm run test:e2e -- tab-audio-isolation: duas abas sintéticas produzem tons distintos por um período breve e baixo; captura getDisplayMedia nativa de uma única aba, RTP real até o convidado e análise de frequência confirmam a presença do tom compartilhado e a ausência relativa do outro. Não acessa microfone nem captura som pessoal do sistema. Verifica também as preferências systemAudio/windowAudio/restrictOwnAudio. O teste desativa o mute do Chrome de teste sem alterar o volume do sistema; ambas as fontes são silenciadas automaticamente. Não valida isolamento de janela, aplicativo desktop, áudio real do Discord ou todos os navegadores/SOs.


- `BROWSER_WEB_URL=http://IP_DO_MAC:3000 npm run test:e2e -- hydration`: exige Next em desenvolvimento para observar os avisos React. Confirma entrada/retry sem mutação, com atributo externo injetado no html, e erro preservado quando um texto descendente é adulterado antes de hidratar. A API desse teste é uma fixture explícita de convite inválido; não cria sala nem acessa credenciais reais.
- `BROWSER_LAN_ORIGIN=http://IP_DO_MAC:3000 npm run test:e2e -- lan`: exige a origem LAN exata em WEB_ORIGIN, Next no IP, API/banco ativos e frontend local em localhost:3000 (opcional BROWSER_WEB_URL). Testa contexto HTTP realmente inseguro, sem flags que o tornem seguro, API no Mac, entrada/presença, chat nos dois sentidos, recepção RTP de canvas sintético, retry, criação pelo IP e status de reprodução externa. Contextos Chrome isolados com viewport mobile não equivalem a testar um celular físico. Nenhum microfone ou tela pessoal é capturado.


- `npm run test:e2e -- motion-quality`: captura nativa de uma aba sintética em movimento a 3600×2000, sem desktop/perfil pessoal. Usa dois peers locais e emulação P2P global do CDP limitada ao Chrome isolado, com 800 kb/s e latência de 30 ms. Compara a política anterior text/maintain-resolution/30 com a prioridade Fluidez motion/maintain-framerate/Auto, registra FPS codificados/decodificados, dimensões e vazão recebida, e valida que 60 → Auto remove o limite do sender, sem impor limite de FPS à captura. Verifica adaptação nesta instalação, não o desempenho do celular ou da janela real do Instagram. Requer Chrome com Network.emulateNetworkConditionsByRule e suporte às condições P2P.

A regressão fullscreen-quality agora verifica resolução e FPS independentes: 1080p/60, troca para 720p preservando FPS, limite explícito de 30 e retorno a Auto removendo limites, sem recaptura, com portal no fullscreen e auditoria axe do painel.


A comparação nativa de texto seleciona explicitamente Nitidez: não promete a mesma priorização no modo Fluidez. O teste de movimento usa a prioridade Fluidez padrão. A regressão do popover também confirma a troca real entre text/maintain-resolution e motion/maintain-framerate nos senders, mantendo resolução/FPS e a mesma captura.


- `npm run test:e2e -- receiver-quality`: fonte canvas explícita 1920×1080, RTP nativo e vários contextos isolados. Dois convidados recebem 720p e Original simultaneamente; mudança de FPS/qualidade, resize da fonte e retry não alteram captura/outros receptores. Emulação P2P CDP limita apenas um convidado para confirmar Auto adaptando enquanto outro permanece Original. Também verifica troca de apresentador, controles acompanhando quem assiste, fullscreen/mobile, axe e liberação de clones. Não acessa mídia pessoal nem comprova dispositivos/redes físicos.
- `npm test` inclui a validação de preferências recebidas pelo peer, rejeitando campos desconhecidos/malformados e chaves herdadas. Integrações PostgreSQL rodam separadamente com `npm run test:integration` e exigem `TEST_DATABASE_URL`.

No teste nativo de texto, quem assiste escolhe 1080p/Original com Nitidez. Em ambos a fonte e a prévia continuam na resolução original; são comparadas as imagens recebidas e a ausência de chamadas adicionais de captura/constraints. FPS manual altera o encoding do receptor, sem alterar frameRate da fonte.


- `npm run test:e2e -- automatic-sharing`: Brave apresentando e dois convidados Chrome já na sala, com captura canvas explícita e RTP nativo. Prepara ambos os papéis de oferta usando credenciais reais de salas próprias do teste. Atrasos no agendamento de renderização tornam reproduzíveis a oferta anterior ao efeito do convidado e a oferta anterior ao commit da lista do anfitrião; o teste confirma que essas janelas realmente ocorreram. Valida três inícios/paradas por cenário, sem clicar/recarregar/reconectar nos convidados e sem oferecer retry durante negociação saudável. O tratamento de SDP de vídeo também recebe um atraso explícito de fixture. Não captura desktop, Instagram, áudio pessoal ou dispositivos físicos.
- `npm test` verifica também retenção de SDP recebido antes do assinante, replay de efeitos, cleanup antigo sem remover assinatura nova, descarte no disconnect e buffer limitado priorizando SDP sobre excesso de candidatos.

- `npm run test:e2e -- room-layout`: RTP de canvas sintético, sala em cinco tamanhos de viewport sem rolagem do documento, rolagem interna do chat, parar/sair dentro do player e chat sobreposto sem alterar largura/stream. Fixture touch sem fullscreen/lock verifica canvas horizontal, envio, rascunho, menus e seletores dentro do viewport; girar fisicamente é simulado por resize. Outra fixture confirma chamada de lock landscape e unlock ao sair. Isso não equivale a validar Safari/Chrome num iPhone físico nem a garantir orientação do sistema.

- `npm run test:e2e -- chat-notifications`: dois remetentes e receptores desktop/touch em sala real, sem capturar mídia pessoal. Verifica chat inicialmente fechado, histórico sem aviso, evento novo com duração individual de seis segundos (relógio do navegador controlado), limite de três avisos por sequência, passagem de cliques, fixação explícita, rascunho, limpeza ao abrir, ausência de replay ao fechar/recarregar e encaixe no fullscreen horizontal. O caminho mobile sem Fullscreen API é uma fixture, não um iPhone físico.


## Vercel e execução distribuída

`npm run test:integration` também executa `tests/integration/vercel.test.ts`: duas instâncias com o mesmo banco, Route Handlers HTTP e endpoint de upgrade separado no formato de Function, broadcast de chat, sinalização SDP maior que 8 KB, permissões, recuperação de apresentador/watch party em outra instância, remoção/encerramento e expiração após morte abrupta. O banco continua precisando ser descartável. O teste de mídia padrão inclui fechamento do transporte de sinalização nos dois lados, preservando tracks locais durante a renegociação. Esses testes não publicam nem provisionam recursos na Vercel.


## Agregados de uso

A integração executa seus arquivos em sequência e inclui `analytics.test.ts`: contadores entre duas instâncias, primeira presença sem duplicação na reconexão, reservas sem conexão, mensagens deduplicadas/recusadas, captura confirmada e autorizada, exclusão concorrente, expiração tardia sem inflar duração, buckets UTC, rollback e exportação JSON/CSV. A tabela persistente aceita apenas data e valores numéricos; nenhum texto do chat é arquivado nela.
