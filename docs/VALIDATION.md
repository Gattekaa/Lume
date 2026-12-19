> Estado atual: banco local reiniciado a pedido do usuário, configuração criada com `npx prisma@prev init`, uma migração Prisma inicial e nenhum executor legado. As seções anteriores registram versões históricas; veja a validação mais recente ao final.

# Validação desta entrega

Executada localmente no Node24, Next16.5.3, PostgreSQL17 em Docker descartável e Chrome. Nenhum serviço foi contratado, provisionado remotamente ou publicado.

| Verificação | Resultado e alcance |
|---|---|
| TypeScript e build produção | Passaram no conjunto integrado |
| Banco + protocolo | Passou com PostgreSQL real; entradas concorrentes acima do antigo limite de quatro, autorização owner/guest, convites expirados/revogados, tokens separados, remoção, retomada e encerramento |
| Chat entre2 clientes Socket.IO | Entrega real, persistência, renderização de texto, tamanho máximo e dedup por clientId no histórico recente |
| Acesso anônimo | APIs de conta, lista pessoal e recuperação de proprietário removidas (404); criação sem cookie; encerramento remove dados da sala |
| Saída | ACK após persistência e antes de desconectar para owner/guest/close |
| Player HTML5 | Dois contextos Chrome: play, pause, seek e divergência observada abaixo1,5s |
| Sincronização pura | Compensação de relógio/latência, buffering/pausa, clamp e correção de drift |
| Mídia | Dois contextos Chrome, peer conectado nativo, voz sintética bidirecional, mute libera track, captura de canvas com RTP recebido, stop/restart/ended, liberação ao sair, sem exceções JS |
| Falha de mídia injetada | Negociação bloqueada propositalmente; timeout20s, peers encerrados, falha e retry visíveis; chat e player continuam após a falha; retry manual inicia tentativa nova |
| UI | Desktop1440 e mobile390, criação, chat, configurações, sem overflow horizontal ou erros JS; screenshots inspecionadas |
| Extensão | Fixture com API chrome stub: play/posição, eco bloqueado, sequência antiga ignorada, comando controlador, desconexão; não é teste do pacote MV3 instalado |
| Provedor real | Internet Archive abriu, mas não expôs video/iframe acessível na inspeção; viabilidade pendente |

Os testes reais de protocolo rodam com `npm run test:integration` e exigem `TEST_DATABASE_URL`. `npm test` executa somente os testes unitários. Os relatos anteriores à organização dos comandos registram a antiga execução conjunta das duas categorias. Os testes de navegador precisam de serviços ativos. Nenhum teste de localhost comprova conectividade entre redes.

## Etapas

1–2: arquitetura, contratos, persistência mínima, sala/convite/chat validados com banco e dois clientes. 3–4: tela e voz implementadas e testadas com mídia sintética; seletor/dispositivos/redes reais pendentes. 5: contas/dashboard removidos por mudança de escopo; acesso restrito à sessão atual. 6: player controlado validado em dois contextos. 7: pacote/adaptador experimental implementados, fixture validada, suporte ao provedor real **pendente**. 8: refinamento visual/responsivo e documentação implementados; auditoria completa de acessibilidade ainda pendente.

## Pendências que exigem outros ambientes

- getDisplayMedia com interação/seletor nativo, negação e cancelamento reais em Chrome/Edge/Safari; áudio da captura de aba/janela/SO.
- Microfones/dispositivos físicos, alternância de entradas e autoplay em dispositivos móveis.
- Dois computadores em redes distintas; NAT restritivo sem TURN; falha de mídia preservando chat/watch em rede real.
- Grupos maiores, upload agregado do apresentador e CPU, resolução/taxa de quadros e degradação sob carga. O contador getStats é real, não benchmark de capacidade.
- Queda/reinício do backend, perda de pacotes e grace de2min por relógio real; o código aplica política, mas esses cenários não receberam teste de longa duração automatizado.
- Instalação MV3 real em Chrome/Edge, reconexão após reload, player do provedor e conteúdo divergente.
- Revisão completa com leitor de tela e navegação por teclado ainda necessária. A auditoria automatizada axe WCAG A/AA do redesign passou sem violações nas telas/estados analisados; isso não constitui certificação de acessibilidade.

Produto sem conta ou histórico pessoal. As últimas 100 mensagens existem durante a sala; o encerramento apaga seus registros. Sala encerrada não pode ser reaberta; não há recuperação da credencial do anfitrião por login. Estado temporário perde-se no restart do único backend.

## Atualização: entrada direta

Build e TypeScript passaram após remover a pré-entrada. Integração PostgreSQL passou com POST /rooms e ingresso por convite sem nome/título; identificações automáticas distintas foram verificadas sob concorrência. Chrome desktop/mobile confirmou um clique criando exatamente uma sala, convite entrando direto, reabertura do mesmo convite sem ocupar outra vaga, nenhum pedido de microfone/captura ao entrar, chat entre anfitrião e convidado e erro de convite inválido.

## Atualização: produto sem contas

Build e TypeScript passaram com as rotas account/dashboard removidas. Integração executada também em schema PostgreSQL novo isolado, contendo apenas rooms, invites, sessions, participations e messages. Verificadas APIs de conta/histórico/recuperação retornando 404, criação sem cookie e exclusão dos registros da sala após encerramento. O teste de UI passou em desktop/mobile com navegação sem conta, criação/convite diretos, chat, saída e limpeza das credenciais; antigas páginas retornam 404. O teste de mídia passou novamente, incluindo encerramento de peers ao sair.

## Redesign dark

Build e TypeScript passaram. UI desktop/mobile, criação/convite/chat/saída, mídia local e sincronização do novo clipe passaram novamente. `npm run test:e2e -- design` passou: preferência de sistema clara com dark fixo, demonstração funcional, alvos de interação e zero violações axe WCAG A/AA em dez telas/estados (home, extensão, 404, chat, pessoas, configurações, watch, home mobile, erro de convite mobile e fixture visual do popup). A fixture do popup não comprova instalação MV3. Screenshots foram inspecionadas. Detalhes em DESIGN.md.

## Participantes sem teto configurado

O bloqueio de quatro pessoas foi removido do servidor e da interface. Integração passou com cinco ingressos concorrentes e seis clientes Socket.IO conectados na mesma sala, com identificações distintas, presença, chat, permissões e encerramento. UI desktop/mobile passou com contagem de presentes sem denominador fixo. Isso não mede desempenho de mídia para seis ou mais pessoas em redes reais.

## Menu de microfone customizado

Build passou. `npm run test:e2e -- select` passou em desktop e celular: popup dark, abertura/seleção por teclado, Home/End, busca digitando, Esc com retorno de foco, fundo restaurado ao fechar, seleção sem ativar microfone, encaminhamento do deviceId escolhido à API, nomes longos/lista rolável e zero violações axe A/AA no menu aberto. Dispositivos e nomes são fixtures explícitas e não validam hardware físico.

## Convite visível

Build e TypeScript passaram. `npm run test:e2e -- invite` passou em desktop e celular: painel visível na primeira tela sem abrir configurações, atalho para o campo, cópia completa com feedback, ingresso real de outro navegador na mesma sala, rotação/revogação e fallback com seleção completa quando a API de clipboard é negada. O teste substitui somente o clipboard por uma fixture, preservando a área de transferência pessoal.

## Regressão de negociação entre Brave e Chrome

Reproduzida falha SCTP ao convidado entrar durante captura já ativa. Corrigidas oferta inicial concorrente, ordem de operações e reutilização de trilhas. O teste com Brave/Chrome instalados passou com entrada tardia, seis trocas de captura com/sem áudio, voz simultânea e retry iniciado pelos dois clientes, sem erros nativos de SDP/SCTP. Teste geral de mídia e teste de falha isolada passaram novamente. PostgreSQL, contrato de sinalização com geração/restart, TypeScript e build passaram. A janela nativa do Instagram não foi automatizada: captura e áudio desse teste são sintéticos em browsers reais.

## Tela cheia, chat opcional e qualidade

TypeScript e build passaram. npm run test:e2e -- fullscreen-quality passou em Chrome real com dois clientes locais e captura canvas explícita de 1920×1080. O convidado decodificou vídeo nativo nessa resolução; o sender confirmou teto de 8 Mb/s, perfil padrão 1080p/30 e contentHint detail. Verificados fullscreen nativo no elemento da sala, chat ao lado, ocultação ampliando palco, rascunho e stream preservados, envio de mensagem, saída pelo botão e evento de saída nativa.

No fullscreen, o menu customizado permitiu trocar para 1080p/60 e economia: constraints e parâmetros nativos refletiram a mudança, com uma única chamada de captura. Isso verifica configuração, não garante 60 fps efetivos em qualquer origem. O fallback explícito sem Fullscreen API passou em viewport 390×844, incluindo fechamento do chat e Escape restaurando rolagem. Sem erros JS. Screenshots inspecionadas em work/screenshots/fullscreen-*.png.

A regressão Brave/Chrome passou novamente com seis trocas de captura, áudio e retry; UI desktop/mobile e select customizado também passaram, incluindo axe do menu. Captura nativa da janela real, desempenho entre redes e 1440p/60 fps efetivos em dispositivos físicos continuam exigindo validação manual.

## Compartilhamento direto e controles do convidado

TypeScript e build passaram. npm run test:e2e -- sharing-ux passou com Chrome, vídeo/áudio sintéticos e RTP nativo local: um clique chama captura com ativação do usuário, cancelamento não reserva o palco, convidado não recebe botão Apresentar indisponível e uma rejeição AbortError antiga não deixa overlay de reprodução. Pedido de convidado não captura dispositivos; aprovação no anfitrião habilita um clique para apresentar e o anfitrião recebe o vídeo.

Uma fixture explícita de NotAllowedError no autoplay audível confirmou vídeo mudo rodando, aviso do bloqueio e Ativar áudio desbloqueando o som e removendo o aviso. Não é evidência de política uniforme entre navegadores. Capturas sharing-guest.png e sharing-audio-blocked.png inspecionadas. Sem erros de página. Mídia geral (RTP, voz, mute, restart, ended e limpeza), Brave/Chrome com seis trocas e retry, fullscreen/qualidade e UI desktop/mobile passaram novamente. Seletor nativo e dispositivos físicos continuam com validação manual pendente.

## Fullscreen restrito ao player e à conversa

TypeScript e build passaram. O teste de fullscreen/qualidade passou com captura e áudio sintéticos em dois clientes Chrome: alvo nativo limitado ao contêiner do player/chat, cabeçalho/abas/estatísticas/microfone/saída/participantes ocultos, volume real do elemento alterado para 0,37 e mute/unmute, chat opcional com envio e rascunho preservado, stream sem remontagem e restauração ao sair. Configurações voltam fora do fullscreen. O player sincronizado usa os mesmos controles; fullscreen nele também oculta textos auxiliares.

Compartilhamento direto/autoplay, sincronização play/pause/seek com dois clientes e UI desktop/mobile passaram novamente. Screenshots fullscreen-chat.png e fullscreen-video.png inspecionadas. A captura continua sendo uma fixture; seletor nativo e comportamento de volume em dispositivos físicos exigem validação manual.

## Microfone no player e remoção dos textos inferiores

TypeScript e build passaram. npm run test:e2e -- microphone passou em desktop e mobile com popover no fullscreen nativo, captura apenas após ativação, seleção sem captura enquanto desligado, troca ativa de USB para padrão liberando a track anterior, recusa de nova entrada preservando a atual, mute liberando todas as tracks, foco/teclado, Escape independente no menu e no painel, clique fora e posicionamento no viewport. A barra permanece visível enquanto o painel está aberto.

O teste select passou com menu aninhado no popover em desktop/mobile e zero violações axe A/AA nos estados analisados. Mídia geral e fullscreen/qualidade passaram novamente; Brave/Chrome passou com seis trocas, voz simultânea e retry a partir de configurações. Removidos textos e indicadores abaixo do vídeo; retry continua acessível nas configurações. Os testes usam dispositivos sintéticos e não comprovam hardware físico. Screenshots microphone-desktop.png e microphone-mobile.png inspecionadas.

## Qualidade no popover do player

TypeScript e build passaram. O teste fullscreen/qualidade confirmou troca para 1080p/60 pela engrenagem do player e para economia dentro do fullscreen nativo; constraints e parâmetros reais do sender refletiram os perfis, com uma única captura. Popover portallado dentro do fullscreen, barra visível enquanto aberto, Escape/foco, navegação por setas no mobile e posicionamento no viewport passaram. Auditoria axe A/AA do painel passou sem violações. As configurações gerais da sala não contêm mais o seletor.

Testes de microfone desktop/mobile e UI desktop/mobile passaram novamente. Screenshots fullscreen-quality.png e player-settings-mobile.png inspecionadas. A captura é sintética em transporte RTP nativo local; isso não garante resolução/fps máximos em dispositivos ou redes reais.

## Nitidez: captura nativa e texto antes/depois do codec

Reproduzida perda de detalhe antes do encoder numa aba sintética em densidade 2×. O perfil 1080p permitia redução da captura, enquanto Original aplica resizeMode exact none depois do seletor e usa preferência text. Original agora é padrão, com teto de 24 Mb/s por receptor; os presets anteriores permanecem disponíveis.

TypeScript e build passaram. npm run test:e2e -- native-text-quality passou com getDisplayMedia nativo escolhendo exclusivamente uma aba sintética isolada pelo título, sem captura de desktop/perfil pessoal e sem substituir a API de captura. Chrome e Brave → Chrome foram validados. Recortes de 1000×240 pixels foram comparados com a fonte no mesmo tamanho de exibição; a métrica é RMSE de luminância de 8 bits, menor é melhor.

| Captura → convidado | Perfil | Captura e recepção | Erro antes do encoder | Erro no convidado |
|---|---|---|---|---|
| Chrome → Chrome | 1080p | 1800×1000 | 20,59 | 21,33 |
| Chrome → Chrome | Original | 3600×2000 | 0,21 | 2,96 |
| Brave → Chrome | 1080p | 1800×1006 | 20,59 | 21,33 |
| Brave → Chrome | Original | 3578×2000 | 12,45 | 12,55 |

O Brave retornou dimensões ligeiramente diferentes da viewport emulada; a comparação mantém escala uniforme e usa as dimensões efetivas. Em ambos os navegadores, quase toda a perda do preset menor já estava presente antes do encoder. O teste não atribui toda perda de qualquer conteúdo ao redimensionamento: compressão, adaptação e renderização continuam existindo. A melhora observada não é uma porcentagem universal de qualidade nem garantia de imagem sem perdas.

Confirmados resizeMode none, contentHint text, dimensões codificadas/recebidas correspondentes à captura e uma única chamada de captura ao trocar perfis. Relatórios sanitizados em work/native-text-quality-report-chrome.json e work/native-text-quality-report-brave.json. Screenshots native-text-*-capture/guest.png inspecionadas. Os testes de fullscreen/qualidade, compartilhamento direto/autoplay, Brave/Chrome com seis trocas/retry e microfone desktop/mobile passaram novamente.

Não validados nesta comparação: fonte Instagram real capturada pelo seletor de janela do SO, conteúdo de vídeo em movimento, múltiplas redes e capacidade com grupos grandes. O teste nativo usa uma aba com texto de referência estático.

## Preferência de áudio isolado e chamada externa

TypeScript e build passaram após centralizar a solicitação de captura com systemAudio exclude, windowAudio window, selfBrowserSurface exclude e restrictOwnAudio true. Fullscreen/qualidade e compartilhamento direto/autoplay passaram novamente, incluindo confirmação dos parâmetros pedidos.

O teste tab-audio-isolation passou com captura nativa de aba sintética e RTP real até o convidado: a aba selecionada gerou 440 Hz e outra aba simultânea gerou 880 Hz, ambas por intervalo breve e baixo. No convidado foram medidos aproximadamente -68,43 dB no tom selecionado e -150,45 dB no outro; a diferença superou os 30 dB exigidos. Não foi capturado microfone nem áudio pessoal do sistema. O teste preserva o volume do sistema e silencia as fontes ao terminar.

Isso valida isolamento de uma aba nesta instalação do Chrome, não isolamento de áudio por janela/aplicativo no macOS/Brave, do Discord real ou de todos os browsers. Essas preferências podem ser ignoradas pelo navegador e não permitem inferir escopo com garantia a partir de uma track de áudio. Captura nativa por aplicativo e seletor próprio do SO continuam sendo uma alternativa de arquitetura, não implementada nesta entrega.


## HTTP na rede local e atributo externo de hidratação

Build e TypeScript passaram. `npm test` passou com cinco testes, sem skips: inclui o banco real, mapeamento da API para IPv4 privado e origens exatas HTTP/Socket.IO. localhost e duas origens LAN configuradas foram aceitas; outras origens privada e externa foram rejeitadas tanto no HTTP quanto no handshake Socket.IO. Nenhum curinga foi adicionado.

`test:hydration` passou contra Next em desenvolvimento no endereço LAN. O HTML servido não contém __gcrremoteframetoken. Uma MutationObserver de fixture inseriu esse atributo no html antes da hidratação: sem aviso, atributo externo preservado e handler de retry executando a segunda requisição. Uma adulteração de texto descendente antes da hidratação ainda gerou o erro esperado. Não atribuímos o atributo a um fornecedor/extensão específicos nem desabilitamos SSR.

Reproduzida tela em branco na entrada HTTP pelo IP: crypto.randomUUID não está disponível nesse contexto e a exceção ocorria ao criar um peer. IDs de mensagem, comando e geração RTC passaram a usar UUID v4 com getRandomValues quando necessário; tokens de acesso continuam gerados pelo servidor. O teste LAN verificou explicitamente isSecureContext false e randomUUID ausente, sem flags para contornar a política do navegador.

`test:lan` passou com anfitrião em localhost e convidado no IP do Mac, viewport 390×844 e dois contextos Chrome isolados: requisições ao IP correto na porta 3001, presença de duas pessoas, chat nos dois sentidos, sem overflow/exceções, vídeo de canvas 640×360 decodificado através de RTP nativo e retry criando novo peer conectado. Também passou criação de sala e comandos do player sincronizado a partir da origem HTTP LAN. As salas próprias do teste foram encerradas. `test:media` passou novamente com voz sintética bidirecional, vídeo canvas, mute, troca/restart, ended e liberação dos peers.

Esses testes usam o IP de rede real do Mac no mesmo computador; não comprovam Safari/iOS/Android físico, conectividade Wi-Fi entre aparelhos ou redes distintas. A recepção testada não capturou microfone/tela do convidado. Microfone e captura no aparelho ainda exigem HTTPS confiável e suporte do navegador. Nenhum certificado, túnel, deploy ou serviço pago foi provisionado.


## Fluidez, nitidez e FPS independentes

A combinação anterior de Original classificava qualquer janela como text, com maintain-resolution e 30 FPS máximos. Esses parâmetros favoreciam detalhe por quadro e podiam reduzir a cadência em conteúdo em movimento. Agora o popover separa resolução (Original/720p/1080p/1440p), prioridade (Fluidez/Nitidez) e taxa de quadros (Auto/30/60). O padrão é Original + Fluidez + Auto. Fluidez solicita motion/maintain-framerate e permite reduzir resolução; Nitidez mantém text/maintain-resolution. A escolha é explícita: o aplicativo não promete inferir o conteúdo de toda janela.

No teste motion-quality, uma aba sintética isolada de 3600×2000 foi capturada pela API nativa. Dois peers locais, codec VP8 e emulação P2P global do CDP no Chrome de teste impuseram a mesma rede de 800 kb/s com latência de 30 ms. O teto de encoding também foi mantido em 800 kb/s em todas as alterações, evitando liberar banda extra temporariamente. Essa emulação afeta apenas o browser isolado, sem alteração da rede/SO do usuário.

Na execução final, a política anterior recebeu 3,87 FPS em 3600×2000, aproximadamente 612 kb/s de payload recebido. Fluidez/Auto recebeu 15,99 FPS em 306×170, aproximadamente 689 kb/s. Ambas ficaram sob o mesmo limite de rede; a melhora é uma troca explícita de pixels por movimento em uma restrição severa, não vídeo original intacto usando a mesma banda. O contador nativo de freezes foi 0 antes e 1 depois; o teste não afirma eliminar toda pausa ou perda. A taxa média decodificada aumentou, e as definições do contador dependem da cadência dos frames. A política foi confirmada nos parâmetros nativos. Uma escolha explícita de 60 FPS e o retorno a Auto aplicaram e removeram os limites da track e do sender.

O teste native-text-quality passou selecionando Nitidez: preset 1080p produziu 1800×1000 e erro de luminância no convidado de 20,85; Original produziu/recebeu 3600×2000, com erro de 3,34. Foi preservada uma única chamada de captura. Isso comprova a alternativa para texto estático; não promete o mesmo comportamento de resolução no modo Fluidez.

Os relatórios de fixture ficam em work/motion-quality-report.json e work/native-text-quality-report-chrome.json. Não são capturados dispositivos pessoais, tela do desktop, Instagram real ou microfone. Nenhum resultado local comprova ausência de travamento no celular físico ou em toda rede. Fonte de captura, upload agregado, codec/decodificador e recursos do convidado continuam relevantes.


A versão final do popover compacto passou em fullscreen e viewport mobile: resolução em SelectField customizado, prioridade e FPS visíveis sem rolar o painel, abertura/seleção de resolução por teclado, seleção de 30/Auto e Nitidez no mobile, foco/Escape, posicionamento, portal do menu dentro do fullscreen, seleção de 60 FPS e retorno a Auto removendo limites da track/sender, uma única captura e zero violações axe no estado analisado. Os avisos reais permanecem visíveis no painel mobile. Capturas player-settings-mobile.png e fullscreen-quality.png foram inspecionadas. Build e TypeScript passaram.

A regressão Brave → Chrome passou novamente com prioridade Fluidez padrão: entrada durante captura já ativa, áudio capturado, seis trocas de origem, microfones simultâneos e retry nos dois lados, sem erros de página/SDP. A mídia dessa regressão é sintética em browsers reais; a comparação de texto usa captura nativa de uma aba sintética isolada, e não o Instagram/celular físico.


## Qualidade por receptor, com captura sempre original

O seletor saiu de quem apresenta e passou a quem recebe. O padrão de recepção é Automático; escolhas de resolução, prioridade e FPS são enviadas pelo data channel e aplicadas apenas no RTCRtpSender desse par, com track de vídeo clonada e confirmação por versão. A captura original e a prévia não recebem applyConstraints de convidados. O backend não recebeu processamento de vídeo, serviços novos ou armazenamento de preferências.

TypeScript e build passaram. A suíte npm test passou com PostgreSQL real: seis testes, sem skips, incluindo validação de preferências que rejeita chaves herdadas e valores inválidos. O teste receiver-quality passou com vários clientes isolados e RTP nativo de uma fonte canvas explícita: dois receberam 1280×720 e 1920×1080 simultaneamente, com scaleResolutionDownBy 1,5 e 1. FPS de um não alterou o outro, e cada sender usou sua própria track clonada. Uma mudança da fonte para 2560×1440 recalculou a escala do receptor 720p para 2, preservando suas dimensões; ao restaurar a fonte, a escala retornou. Não houve nova captura nem alteração de constraints da fonte por preferências.

A emulação P2P CDP limitou somente um convidado a 1 Mb/s. Seu Automático adaptou o vídeo e continuou decodificando, enquanto o outro permaneceu em Original. Remover a emulação e selecionar Original/Nitidez restaurou 1920×1080 sem recapturar. Retry refez o peer/canal e reaplicou a preferência. Quando um convidado passou a apresentar, perdeu o seletor e capturou em Original, mesmo tendo escolhido 720p ao assistir; o anfitrião, então espectador, ganhou o seletor e recebeu 720p. Isso valida papel de apresentador/espectador, não uma regra fixa de anfitrião/convidado.

O teste também confirmou fullscreen, menu mobile, axe sem violações no painel analisado, mensagem de confirmação/retry e liberação dos clones. Uma fixture atrasou e rejeitou replaceTrack(null) durante encerramento para confirmar a liberação da track anterior mesmo com a conexão já fechada. Não foram usados dispositivos pessoais ou captura do desktop. Capturas receiver-quality-mobile.png e receiver-quality-fullscreen.png foram inspecionadas.

A captura nativa de texto em Chrome passou com uma aba sintética isolada em densidade 2×: a fonte e a prévia ficaram em 3600×2000 nas duas escolhas do receptor. 1080p produziu vídeo recebido de 1920×1067 com erro de luminância de 19,38; Original recebeu 3600×2000 com erro de 3,12. O erro na prévia ficou em 0,206 nos dois casos. Houve uma única captura e nenhuma alteração de constraints nas trocas. A escolha realmente afeta o RTP codificado; não é escala CSS depois de receber o vídeo completo.

Fullscreen/volume/chat, regressão Brave → Chrome com seis trocas de captura, microfones e retry, compartilhamento/autoplay e entrada/chat/vídeo no IP HTTP LAN passaram novamente. A regressão entre navegadores usa mídia sintética; a comparação em alta densidade usa captura nativa somente de uma aba de referência. Esses testes não comprovam celular físico, janela real do Instagram, todas as redes/decodificadores ou capacidade ilimitada com grupos maiores.


## Apresentação iniciada com convidados já presentes

Reproduzida perda da oferta inicial em Brave → Chrome: o log da fixture registrou offer/ICE chegando enquanto o convidado ainda mostrava Conectando. O anfitrião ficou em have-local-offer e o convidado em stable/new, sem aplicar a oferta perdida. A conexão de sala Socket.IO já estava confirmada; tentar novamente recriava a negociação depois que a UI/listener estavam prontos.

Correção: registro síncrono do inbox de rtc:signal antes de connect(), consumo quando o ciclo da mídia está pronto e snapshot de sala atualizado antes de renderizar. O estado autoritativo de participantes não depende mais da lista antiga na tela. A reconciliação dos peers e a autorização da apresentação leem esse snapshot. Disconnect limpa sinais antigos; o replay de efeitos não perde sinais novos. Não foi adicionado polling ou loop de retry para mascarar a falha. O retry no palco foi restrito a uma falha real.

TypeScript e build passaram. A suíte com PostgreSQL passou com oito testes, sem skips, incluindo os dois testes do inbox. automatic-sharing passou com os dois papéis de oferta, selecionados explicitamente por credenciais de fixture: apresentador inicia SDP e convidado inicia SDP. O teste verifica que a oferta chegou antes do commit inicial do convidado ou da atualização de participantes do anfitrião. Em cada cenário, dois convidados estavam conectados e aguardando antes de três apresentações consecutivas. Ambos receberam e reproduziram vídeo automaticamente, sem cliques, reload ou retry, inclusive com atraso explícito no processamento de SDP de vídeo. O retry não apareceu na negociação saudável.

Qualidade individual por receptor e compartilhamento/autoplay passaram novamente, preservando a captura original, preferências independentes, troca de apresentador e consentimento do seletor. Os testes usam navegadores Brave/Chrome reais com mídia sintética em perfis isolados, não o seletor da janela real ou celulares físicos. A fixture altera o agendamento de renderização somente no ambiente de teste; não muda o scheduler da aplicação.


A regressão de entrada durante captura já ativa em Brave/Chrome também passou, incluindo seis trocas com/sem áudio, microfones simultâneos, retry nos dois lados e ausência de erros SDP/SCTP. A falha sintética de negociação passou novamente: timeout finito, chat/watch independentes e nenhum loop automático de retry após mensagens; a recuperação manual continua disponível diante de uma falha real. O build final passou após restringir o link de retry no palco ao estado de falha.


## Sala no viewport, chat sobreposto e horizontal mobile

Build e TypeScript passaram. `test:room-layout` confirmou altura/largura do documento dentro do viewport em 1440×800, 1440×540, 1024×600, 390×844, 844×390 e 320×568, rolagem apenas no histórico, parar/sair na barra do player, chat sobreposto em fullscreen sem reduzir o vídeo, envio e rascunho/stream preservados. A fixture touch sem APIs de fullscreen/orientação confirmou canvas horizontal, menus de microfone/qualidade e seletores operáveis dentro do viewport, saída e retorno à orientação real por resize. Uma fixture de orientação nativa confirmou lock landscape e unlock ao sair. Captura sintética de canvas com RTP real; não é teste em iPhone físico.

UI desktop/mobile, convite/cópia/revogação, microfone, fullscreen/volume/qualidade e auditoria visual/axe passaram novamente. A auditoria teve zero violações automatizadas nos dez estados; não substitui revisão completa de acessibilidade. No iPhone o modo horizontal é uma alternativa visual dentro da página quando as APIs são recusadas: não muda a orientação do sistema nem garante ocultação das barras do navegador.


## Chat fixo somente por escolha e avisos temporários

TypeScript e build passaram. `test:chat` confirmou chat inicialmente fechado em desktop/mobile, histórico inicial sem aviso, novas mensagens de outros participantes visíveis por seis segundos cada, expiração independente usando relógio controlado e limite de três avisos na sequência. Verificou abertura explícita limpando avisos, chat aberto persistente com rascunho, ausência de replay ao fechar/recarregar, mensagens próprias sem aviso e avisos que não interceptam controles. O caminho touch sem Fullscreen API passou no canvas horizontal, com mensagens dentro do viewport e envio após abrir o chat. Não é um teste em iPhone físico.

`test:room-layout`, `test:ui` e `test:fullscreen-quality` passaram após adaptar a abertura do chat ao novo padrão. Confirmados scroll interno, altura do documento, rascunho/stream preservados, volume, qualidade e menus no fullscreen. As configurações da sala não abrem a conversa implicitamente.


## Convite na navbar

TypeScript e build passaram. `test:invite` verificou navbar em 320, 390, 768, 1024 e 1440px: URL somente a partir de 1024px, botão sempre visível, confirmação Copiado e check no próprio botão, sem cartão acima do palco, sem quebra da navbar nem rolagem da página. Cópia com clipboard isolado, entrada real por convite, revogação e atualização da URL passaram em desktop/mobile. Falha de clipboard abriu popover com link selecionado, dentro do viewport; Escape/foco foram preservados. `test:ui` e `test:microphone` passaram novamente em desktop/mobile e fullscreen. Screenshots invite-navbar-desktop/mobile.png inspecionadas.


## Lume como nome provisório

Aplicados wordmark Lume, metadados, favicon SVG e nome/textos da extensão. Símbolo vetorial original do Gatree/portfólio reutilizado sem redesenhar o path, com o acento atual do app. TypeScript, build web, compilação do popup e teste da extensão passaram. `test:invite` confirmou navbar de 320 a 1440px, cópia e entrada por convite; `test:design` passou nos dez estados com zero violações automatizadas de acessibilidade. Capturas de home e navbar mobile inspecionadas. IDs de sessão, mensagens da extensão, banco e pasta do projeto foram preservados para compatibilidade.


## Pasta do projeto renomeada

Pasta movida de Desktop/Personal/entre para Desktop/Personal/lume, preservando .env, dependências e os demais arquivos. Reiniciados apenas os servidores de desenvolvimento do projeto, no novo diretório e nas mesmas portas. Frontend respondeu HTTP 200 com título Lume e a saúde do backend confirmou acesso ao banco. O pacote lume-source.zip agora extrai uma pasta lume.


## Organização dos comandos de teste

O package.json expõe somente `test` (unitários), `test:integration` (API/Socket.IO/PostgreSQL) e `test:e2e` (cenários de navegador em sequência). A integração foi movida para `tests/integration/` e exige `TEST_DATABASE_URL`, sem aprovação silenciosa por skip. Os cenários especializados são selecionados explicitamente pelo comando e2e; veja tests/README.md.

Validação desta organização: seis testes unitários e dois de integração passaram, usando um banco exclusivo criado e removido para a verificação. TypeScript passou. A listagem dos cenários e os erros de cenário desconhecido e banco de integração ausente foram conferidos. `npm run test:e2e -- extension invite` passou na extensão e interrompeu corretamente na falha de convite: timeout ao localizar “Revogar convite e gerar outro” após clicar em “Configurações da sala”. O cenário de convite e a interface não foram alterados nesta organização; essa falha continua pendente. A suíte e2e completa não foi executada.


## Adaptação para Vercel Functions

Adicionados `api/backend.ts`, a configuração de Fluid Compute/rewrites/cron, migração distribuída e guia DEPLOYMENT.md. Sala, presença, apresentador, pedidos, reprodução e limites agora são compartilhados no PostgreSQL; broadcasts e sinais usam o adaptador oficial PostgreSQL do Socket.IO. O cliente usa WebSocket direto, reassocia a sala ao reconectar e preserva captura/microfone em quedas de transporte.

Validação final local: oito testes unitários, cinco testes de integração, TypeScript e build Next.js passaram. A integração usou um banco exclusivo criado e removido ao final e duas instâncias reais: chat, SDP maior que 8 KB, permissões, troca de instância, estado e deduplicação de watch party, remoção/encerramento, vencimento de presença após morte abrupta simulada por concessão expirada e resposta segura a erro de inicialização da Function.

Os cenários de navegador `media` e `room-layout` passaram com Chrome isolado. A regressão de mídia foi ampliada para fechar o transporte WebSocket do anfitrião e do convidado separadamente, validar recuperação de RTP e preservar as mesmas tracks de captura/microfone sem nova permissão. Após estabilizar os arquivos, essa regressão passou. Os dispositivos de áudio são sintéticos e a tela é uma fonte canvas explícita. Não se trata de teste de seletor nativo nem de um deploy na plataforma.

Não foram criados projetos, bancos ou serviços na nuvem, nem alteradas credenciais do `.env` local. A compilação Next valida frontend/tipos; a entrada HTTP/upgrade da Function foi executada localmente pelos testes de integração. O build/deploy da Vercel, PostgreSQL gerenciado e execução do cron ainda precisam ser validados com as variáveis e o domínio reais. Os demais cenários da suíte e2e não foram repetidos nesta adaptação.


## Métricas agregadas de uso

A migração 003 mantém somente totais numéricos por dia UTC em `usage_daily`. Criação, inserção de mensagens e encerramento são contabilizados na transação original. Marcas de primeira participação e intervalos de captura ficam temporariamente nas linhas operacionais e desaparecem com a sala. A view calcula médias e conversões na consulta; não há histórico por pessoa/sala, cópia de texto do chat ou endpoint público de analytics. A coleta começa nas novas salas após a migração.

Validação final: oito testes unitários, oito de integração, TypeScript e build Next.js passaram. O banco da integração foi criado exclusivamente para o teste e removido ao final. Os novos cenários cobriram dois backends, reconexão/takeover sem duplicar participantes, reserva sem conexão, deduplicação/rejeição de mensagens, autorização e confirmação de captura, stop repetido, exclusão de sala preservando os totais, dois cleanups concorrentes, cron atrasado sem inflar duração, limite da concessão de captura, rollback, buckets UTC em timezone diferente e relatórios JSON/CSV. A tabela histórica só aceita data e números; o teste confirmou ausência dos textos, nomes e credenciais sintéticos.

A regressão `npm run test:e2e -- media` passou com RTP nativo, dispositivos sintéticos e canvas explícito, incluindo emissão do status booleano de captura, parada e reconexões nos dois clientes sem recaptura. Não foi repetida toda a suíte de navegador, nem realizado deploy na Vercel. Permanecem somente três comandos principais de testes. Definições e consultas estão em ANALYTICS.md.


## Prisma, React Query, 404 e error boundaries

O backend foi refeito para o banco limpo. O scaffold veio do CLI oficial `npx prisma@prev init --datasource-provider postgresql --output ../server/generated/prisma --no-skills`. A configuração gerada é `prisma7.config.ts`. Uma única migração `20261218230706_init` foi gerada com Prisma Migrate, complementada com as funções/triggers/view de métricas e aplicada com `migrate deploy`. O diretório `db/` e `server/migrate.ts` foram removidos. Não há migração no startup do backend, baselining automático ou histórico SQL legado. Prisma controla o pool de consultas; o pool Socket.IO continua atendendo ao LISTEN/NOTIFY.

As requisições HTTP usam hooks do React Query; criação/entrada são mutations sem retry automático. O estado recebido por Socket.IO atualiza o cache da sala e mantém a referência síncrona da negociação de mídia. O cache de credenciais é temporário. Foram adicionados validação de parâmetros de rota, 404, error boundary de rota com reset do Query e fallback global independente do provider, sem renderizar mensagens internas.

Passaram: oito testes unitários, oito testes de integração em banco descartável migrado pelo Prisma, TypeScript e build de produção. A regressão desktop/mobile de frontend confirmou criação única em Strict Mode, entrada, chat e saída. A regressão de mídia confirmou RTP, voz, métricas booleanas de captura e reconexão sem recaptura.

Com Next em produção local, `npm run test:e2e -- errors` passou: status HTTP 404 real, rotas malformadas, navegação de recuperação, tema dark em viewport desktop/mobile e zero violações axe A/AA nessas telas; falha HTTP de acesso aciona o boundary real e o retry recupera a mesma sala; falha de criação exige retry explícito e não duplica mutations. Detalhes sintéticos de banco não apareceram na interface. O fallback global foi incluído no build e usa a mesma tela acessível; não foi injetada uma falha no root layout em produção real. Screenshots em work/screenshots foram inspecionadas.

Prisma Migrate Status confirmou uma migração aplicada; Migrate Diff não encontrou diferenças entre o banco e o schema. Auditoria das dependências de produção: zero vulnerabilidades reportadas. A dependência transitiva `effect` está fixada no patch 3.22.1 para evitar o advisory reportado pela dependência de tooling do Prisma.

Ao final, o banco local configurado do Lume foi novamente recriado e recebeu somente a migração inicial: nenhuma sala, participação, mensagem ou métrica sintética foi mantida. Não existem tabelas legadas de contas. O servidor de desenvolvimento foi reiniciado. Nenhum recurso de nuvem foi provisionado e não houve deploy na Vercel.


## Refatoração por responsabilidade

As entradas públicas foram preservadas: `createBackend`, `RoomClient` e `useMedia`. O backend foi separado em HTTP, persistência/manutenção de salas e eventos por domínio. A feature de sala separa conexão/cache, coordenação da interface e componentes visuais. Mídia separa captura, microfone, ciclo de peers, SDP/ICE, data channel, senders e estatísticas.

- `server/index.ts`: 996 → 173 linhas.
- `src/components/room-client.tsx`: 1023 → 266 linhas.
- `src/lib/media.ts`: 1197 → 415 linhas.
- TypeScript passou no projeto e na cópia de compilação.
- 8 testes unitários e 8 testes de integração passaram. A integração criou e removeu um banco PostgreSQL temporário; não reiniciou o banco do app.
- 6 cenários de navegador passaram: frontend, media, receiver-quality, chat-notifications, room-layout e fullscreen-quality. Incluem reconexão da sinalização sem recaptura, qualidade independente por receptor, preservação de rascunho/stream e simulação do fallback horizontal do iPhone.
- O build de produção do Next.js passou em uma cópia temporária com o mesmo código, sem interromper o servidor de desenvolvimento.

Nenhuma dependência, comando de teste ou migração foi adicionado nesta refatoração. Os testes de mídia usam microfone simulado e captura de canvas em navegadores locais; não substituem validação de captura nativa e redes externas.


## Revisão dos contratos e responsabilidades

A revisão foi dividida entre três subagentes (backend, sala e mídia), seguida de revisão cruzada e integração. Foram substituídas flags posicionais de mutação por opções nomeadas de permissão/publicação, removida a alteração de argumentos em `saveRuntime`, isoladas regras de apresentação e validações de conexão e separados HTTP, storage e confirmação de eventos. O transporte WebRTC publica eventos e não recebe setters React. Preferências e polling de métricas possuem ciclos próprios; uma leitura lenta de estatísticas não sobrepõe a próxima.

Validações desta revisão:

- TypeScript passou no staging e no projeto real.
- 16 testes unitários passaram, incluindo mensagens malformadas no data channel, cancelamento de métricas, permissão de apresentação e storage bloqueado/inválido.
- 8 testes de integração PostgreSQL passaram em banco temporário criado e removido durante a execução. O banco do app não foi reiniciado.
- 8 cenários de navegador passaram: frontend, media, receiver-quality, chat-notifications, room-layout, fullscreen-quality, watch e sharing-ux.
- A watch party foi testada com reconexão do convidado mantendo a mesma sequência de reprodução: a correção de posição continua funcionando após a retomada.
- O build de produção Next.js passou na cópia temporária.

A captura foi verificada com fixtures em Chrome local e RTP real, incluindo reconexão sem recaptura, qualidade independente por receptor e captura iniciada no gesto. Os testes não substituem validação de hardware físico, seletor nativo e redes externas. Nenhuma dependência, migração ou comando do package.json foi adicionado.


## API HTTP nativa do Next.js

A API passou para seis Route Handlers em `src/app/api/`: saúde, criação, consulta de convite, entrada, retomada e limpeza. A Function `api/realtime.ts` recebe somente Socket.IO em `/api/realtime/socket.io`. Removidos o servidor Express, os middlewares HTTP de CORS/trust proxy e o endereço público separado da API. Localmente, `npm run dev` atende página, HTTP e Socket.IO na porta 3000; o Next mantém seu hot reload em um listener de upgrade separado.

Prisma é reutilizado durante HMR sem conservar closures antigas dos serviços. A limpeza HTTP publica apenas o UUID da sala com `pg_notify`; as instâncias conectadas reconsultam o estado e atualizam/desconectam seus clientes locais. O conteúdo do chat não entra nessa notificação. O adaptador oficial PostgreSQL continua distribuindo os eventos Socket.IO.

Validação desta migração:

- 21 testes unitários e TypeScript aprovados, incluindo leitura JSON limitada a 16 KB, recusa de origens não autorizadas e identificação de IP sem confiar no `X-Forwarded-For` enviado pelo cliente.
- 9 testes de integração aprovados em PostgreSQL descartável: permissões, concorrência, métricas, chat, SDP grande, retomada, expiração, limpeza HTTP entre instâncias e URL reescrita da Function.
- Build de produção aprovado em cópia com o mesmo código. As seis rotas HTTP foram geradas como dinâmicas.
- 10 cenários de navegador aprovados: frontend, mídia, watch, compartilhamento, layout, notificações do chat, qualidade por convidado, fullscreen, erros e LAN. O cenário de qualidade mobile agora aguarda a recepção RTP antes de verificar os controles do player, em vez de presumir que a conexão da sala já implica vídeo decodificado.
- Em produção local, conferidos os status reais de saúde, métodos, cron autenticado, JSON inválido/maior que o limite, origem recusada e remoção da rota HTTP antiga. Conferida a troca de frames de hot reload no desenvolvimento.

A validação de mídia usa canvas e microfone sintéticos com RTP nativo. Não foi feito deploy real nesta etapa; o cron, o banco gerenciado e os upgrades precisam ser conferidos após a publicação na Vercel.


## Download da extensão pelo app

A página `/extension` oferece o ZIP em `/api/extension/download`, com guia de extração e instalação manual. Navbar e rodapé permitem encontrá-la; links no player Assistir junto e nas configurações abrem outra aba para preservar a sala. O pacote inclui apenas os assets MV3 e gera uma allowlist com a origem pública do download, incluindo localhost ou domínio publicado. O build compila CSS/fontes e o tracing da rota inclui os arquivos necessários na Function.

Validação: 23 testes unitários, TypeScript, build de produção e teste de navegador em 1440, 390 e 320 px aprovados. O teste baixou o ZIP real, abriu os arquivos, verificou manifesto/assets/origem e conferiu layout e acessibilidade. Também foi conferido o tracing do deploy e a abertura do guia sem sair da sala. Esses testes não instalam a extensão no perfil pessoal nem confirmam o funcionamento do adaptador no Internet Archive; ela continua experimental.


## Remoção do player de teste da sala

Removidas as abas Tela/Assistir junto, o componente WatchPlayer e seus hooks/matemática exclusivos de demonstração. O palco permanece dedicado ao compartilhamento de tela. A barra da sala mostra o último estado de reprodução externa recebido e o acesso à extensão em outra aba. A página da extensão não orienta mais o uso do player interno. Salas novas começam sem um conteúdo de demonstração selecionado; sessões antigas com esse conteúdo aparecem como aguardando sincronização.

A sincronização pelo backend e o bridge da extensão foram preservados. O status descreve aguardando conexão, aguardando sincronização, reproduzindo, reprodução pausada ou carregando; não afirma que o player local de todos os convidados está pronto.

Validação: 22 testes unitários, TypeScript, build de produção, 9 integrações PostgreSQL em banco descartável e 7 cenários de navegador aprovados (watch/status, sharing-ux, room-layout, fullscreen-quality, extension-download, media-failure e extension). O cenário watch agora usa comandos explícitos da ponte com backend real, verifica papéis, reconexão, ausência de abas/vídeo de teste, acesso ao guia sem sair da sala, 1440/390/320 px sem scroll e acessibilidade. O teste extension usa uma fixture do adaptador HTML5. Não foi validada uma extensão instalada em provedor real nesta etapa.
