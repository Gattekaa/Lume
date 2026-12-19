# Frontend

Next App Router, React e Tailwind v4. O CSS global define Tailwind, tokens/base e o canvas responsivo da sala; componentes usam utilitários. Sem dados fictícios, arquivos remotos ou fontes externas no build.

- `/`: landing, descrição fiel do MVP.
- `/new`: criação automática e redirecionamento direto à sala, sem formulário.
- `/join/:invite`: entra diretamente pelo convite, sem nome, formulário ou cadastro. A mesma aba recupera sua participação para não reservar outra vaga.
- `/room/:id`: sinalização, mídia, chat, participantes, configurações e status da reprodução externa.

A API HTTP usa `/api` e o Socket.IO usa `/api/realtime/socket.io`, ambos na mesma origem da página. Não há URL pública de backend para configurar. Requisições usam credentials omit e Socket.IO withCredentials false; a credencial de participação segue explicitamente no corpo/evento. Em produção, configure HTTPS e a origem exata autorizada no serviço.

Credenciais de participação e convite do proprietário ficam em sessionStorage, separados da URL de convite. Não há conta nem recuperação de anfitrião: abrir o ID da sala sem credencial pede o convite. Renovar convite invalida entradas futuras pelo anterior. Sair é ação explícita; recarregar apenas desconecta e permite retomada.

Entrar não aciona microfone/captura. Permissão para apresentar é separada do clique que abre seletor nativo. Estados de reprodução bloqueada oferecem ação explícita. Mensagens são texto React, sem HTML, IDs do cliente preservados no retry e histórico limitado.

Verificação manual ainda necessária: navegação só por teclado, captura nativa, seleção de microfone, playback com restrições de autoplay e conexões em redes distintas. Sem alegação de suporte a provedor externo.

Validação executada: `npm run build` passou; `node tests/frontend.browser.mjs` com Chrome local passou em 1440×1000 e 390×844, incluindo criação real via PostgreSQL/backend, entrada, chat com texto parecido com HTML renderizado literalmente, lista de participantes e configurações. Nenhum erro de página nem overflow horizontal. Capturas visuais inspecionadas em `work/screenshots` do diretório do trabalho. Ajustes posteriores de seleção de dispositivo e indicação de navegador sem captura passaram no typecheck; repetir o build integrado antes da entrega.


A configuração de microfone fica no popover da barra do player, dentro da sala. O backend atribui Sala privada, Anfitrião e Convidado N automaticamente. AutoEntry preserva a operação entre replays de efeitos do Strict Mode e mostra erros com retry, sem tela de pré-entrada.

O cabeçalho oferece apenas Criar sala. As rotas de conta e dashboard foram removidas. Ao sair ou receber encerramento, sessionStorage esquece as credenciais da sala. Criação/entrada não enviam cookies.

O campo de dispositivo dentro do popover de microfone usa SelectField sobre Radix Select, com trigger e menu próprios em dark mode. Suporta teclado, busca digitando, marca da opção atual, lista rolável e nomes longos. O fundo fica inerte enquanto aberto e é restaurado ao fechar; Esc retorna o foco ao trigger. Com o microfone desligado, a seleção não solicita captura; ligado, troca a entrada e só libera a anterior após obter a nova.

O convite do anfitrião fica na navbar. Em larguras a partir de 1024px, mostra URL somente leitura e Copiar link; abaixo disso, somente o botão. Ao copiar, ícone e texto mudam para check/Copiado por três segundos, com confirmação anunciada a leitores de tela sem aumentar a altura da navbar. O cartão acima do palco e o atalho duplicado foram removidos. Se a cópia automática falhar, um popover oferece o link selecionado para cópia manual, inclusive no mobile; Escape fecha e devolve o foco. Revogar o convite atualiza a URL e limpa a confirmação anterior. Resultados assíncronos de uma tentativa antiga não confirmam um convite que já mudou.

A sala ocupa 100dvh sem rolagem do documento: cabeçalho natural e player flexível, sem altura mínima artificial. Chat, participantes e configurações têm rolagem interna. A conversa começa fechada em todas as telas; no celular abre sobre o palco; o convite fica compacto e acessível no topo. Parar tela e Sair ficam na barra do player, inclusive em tela cheia, com labels e confirmação de encerramento para o anfitrião.

Tela cheia expande apenas vídeo, controles e chat. O chat flutua sobre o vídeo com fundo discreto, sem diminuir sua largura; pode ser ocultado e mantém histórico, envio e rascunho. Cabeçalho, status da sincronização e configurações gerais ficam ocultos. Escape e saída nativa atualizam o estado. Em dispositivos touch é solicitado screen.orientation.lock('landscape') após requestFullscreen, liberando apenas o bloqueio adquirido pelo app ao sair. Quando a API de fullscreen/rotação não existe ou é recusada, o canvas do player fica horizontal por transformação CSS enquanto o viewport estiver em retrato. Isso mantém vídeo/chat/menus no mesmo subtree, sem remontar a mídia; ao girar fisicamente o celular o fallback é desativado automaticamente. No iPhone, o fallback é um modo dentro da página: não promete controlar a orientação do sistema ou esconder as barras do Safari. Referência: [ScreenOrientation.lock](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock).

Os portais de microfone, qualidade e seletores usam o contexto do canvas do player. Menus respeitam os limites do contêiner; no fallback rotacionado são posicionados em coordenadas locais, com altura limitada e rolagem interna.

Os menus customizados preservam seleção, foco e restauração do fundo inerte. As configurações gerais da sala ficam fora do fullscreen; qualidade fica no popover do player, também acessível no fullscreen. O popover de configurações do player inclui resolução e taxa de quadros de recepção independentes; as métricas recebidas ficam disponíveis internamente para diagnóstico. O vídeo usa toda a área disponível preservando sua proporção. Referência: [requestFullscreen](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen).

Compartilhar tela abre diretamente o seletor nativo em um clique. A ação aparece no palco vazio; durante a transmissão, Parar tela fica na barra de controles. Enquanto outra pessoa apresenta, não aparece um botão Apresentar desativado. O pedido de convidado mostra Aguardando autorização; depois da aprovação há um único botão para a captura. O convidado recebe vídeo automático, com Ativar áudio somente quando o autoplay audível foi recusado; o aviso genérico Reproduzir mídia foi removido.

A barra do player reúne tela cheia, mostrar/ocultar chat e volume/mute da transmissão recebida. A prévia local permanece muda e não oferece controle de volume para evitar eco. O volume altera apenas a reprodução local, não as tracks enviadas nem os microfones dos participantes. Em fullscreen, a barra desaparece após 2,5 segundos de inatividade e reaparece com ponteiro, toque ou foco de teclado; mantém-se visível durante foco nos controles. A conversa preserva o rascunho e o stream permanece montado. Os controles de reprodução sincronizada ficam no site externo, acessado pela extensão.

O microfone usa Radix Popover com visual dark, estado ligado/desligado/fala, dispositivo de entrada customizado e ação ligar/mutar. O painel cabe no viewport, fecha por clique fora ou Escape e devolve o foco; o Select interno tem Escape independente. No fullscreen, o portal fica dentro do elemento nativo. A barra permanece visível enquanto o popover está aberto. Selecionar uma entrada enquanto desligado não captura áudio; a troca durante uso preserva o microfone atual se a nova permissão falhar.

Foram removidos do rodapé do player os textos sobre gravação/apresentador, resolução/fps/upload, conexões por participante e aviso genérico de rede. Reconectar mídia fica nas configurações gerais. Erros reais continuam com aviso. Parar a apresentação e Sair ficam nos controles do player, sem faixa inferior externa.

A engrenagem nos controles da transmissão abre Configurações do player com Automático e quatro resoluções, prioridades Fluidez/Nitidez e três opções de taxa de quadros, seletor customizado de resolução e grupos acessíveis de prioridade e FPS. O painel compacto mantém prioridade e FPS visíveis no celular; o menu de resolução usa o mesmo Radix Select do microfone. A seleção solicita parâmetros de encoding somente para a conexão desse receptor, sem alterar constraints da captura. O painel informa que as opções afetam somente o vídeo recebido. O player HTML5 sincronizado não oferece esses perfis, pois usa arquivo local. O popover usa o mesmo tema, foco e posicionamento do microfone; dentro do fullscreen, seu portal permanece no elemento nativo. A barra não se oculta enquanto qualquer desses painéis está aberto. A seleção de qualidade saiu das configurações gerais da sala.

A captura usa sempre Original e não tem seleção de qualidade. A recepção começa em Automático, FPS Auto e Fluidez; quem assiste pode escolher Original, 720p, 1080p ou 1440p e alternar a prioridade para Nitidez. FPS Auto remove maxFramerate do encoding individual, sem mudar frameRate da fonte. Os alvos dependem da captura, rede e capacidade dos dispositivos. Alterar uma opção preserva as outras e a mesma captura. Falta de confirmação da aplicação gera aviso no receptor. Não há promessa de vídeo sem perdas ou capacidade ilimitada.


## Acesso pela rede local e hidratação

Os caminhos relativos da API e do Socket.IO usam automaticamente a origem aberta no celular, sem tradução de localhost ou porta separada. `allowedDevOrigins` deriva dos hostnames exatos de WEB_ORIGIN para os recursos de desenvolvimento do Next.

IDs de deduplicação de mensagem/comando e gerações RTC usam `clientId()`: randomUUID quando disponível, ou UUID v4 com getRandomValues em HTTP LAN. Não usa Math.random nem altera a geração de tokens secretos do servidor. A falta de randomUUID no contexto HTTP antes causava exceção durante a criação dos peers e tela em branco ao entrar um segundo participante. Captura/microfone continuam sujeitos ao contexto seguro exigido pelo navegador; receber RTP não solicita captura local.

Integrações externas podem inserir atributos no html antes do React, como __gcrremoteframetoken. O layout tolera diferenças apenas no elemento html com suppressHydrationWarning; o servidor não gera nem remove esse atributo. Os descendentes continuam com a verificação normal. O teste de hidratação usa uma mutação externa explícita antes do React, confirma handlers da entrada e confirma que uma divergência no texto descendente ainda gera erro. SSR permanece habilitado.


## Qualidade escolhida por quem assiste

A engrenagem de qualidade aparece apenas para quem recebe a apresentação atual, independentemente de ser anfitrião ou convidado. Quem apresenta mantém microfone/volume/chat/fullscreen e captura original, sem escolher a qualidade dos outros. O popover diz Qualidade para você e começa em Automático. Resolução, FPS e prioridade são preferências locais dessa aba, transmitidas ao apresentador pelo data channel. O apresentador aplica a preferência no sender exclusivo desse receptor e confirma sua versão; controles aguardam a confirmação por até 8 segundos, com aviso e tentativa novamente se não confirmada. Trocar de apresentador ou reconectar preserva e reapresenta a preferência na mesma aba. Não há configuração persistida em conta/banco.

Não se usa CSS para simular recepção de qualidade menor. A escolha muda o vídeo codificado daquela conexão; a prévia original não é rebaixada. A transmissão HTML5 de teste continua fora desses controles de WebRTC.


## Início automático da apresentação

RoomClient prepara o inbox de rtc:signal antes de conectar o socket. O snapshot entregue por room:state e pelo ACK de ingresso atualiza mediaRoom.current antes de setRoom. useMedia recebe essa referência estável para validar participantes, reconciliar peers e conferir a permissão de apresentação sem depender do timing de renderização. Quando seus efeitos estão prontos, assina o inbox e consome a sinalização que chegou antes. O replay de efeitos preserva os sinais intermediários; disconnect limpa os pendentes da conexão anterior. O botão Tentar conectar mídia novamente só aparece no palco após falha, não enquanto a conexão normal aguarda vídeo.


## Chat fixo e mensagens temporárias

O chat fica fixo somente depois de abrir pelo botão Mostrar chat. Configurações usam o mesmo espaço lateral sem abrir a conversa implicitamente. Com o chat fechado, apenas eventos chat:message novos de outras pessoas geram avisos sobre o palco, por seis segundos cada, com até três mensagens simultâneas e fundo escuro. O tempo de uma mensagem não é reiniciado pela próxima; a remoção não depende da animação CSS, incluindo preferência por movimento reduzido. Os avisos não têm campo de envio e deixam os cliques passarem para o player. Mensagens longas são resumidas visualmente a três linhas; o histórico preserva o texto completo.

Abrir o chat limpa os avisos e mantém histórico/rascunho até fechar explicitamente. Fechar não reproduz mensagens antigas. Histórico carregado por room:state/resume, ACKs e mensagens próprias não geram aviso; IDs repetidos são deduplicados. Timers são limpos ao abrir ou desmontar. O mesmo comportamento funciona fora do fullscreen e no canvas horizontal.


## Conexão na Vercel

A API usa `/api` e o cliente Socket.IO usa o path `/api/realtime/socket.io`, sem criar um namespace com o prefixo da API. O transporte é `websocket`. A mesma configuração atende desenvolvimento local, rede local e Vercel. Reconexões usam backoff sem limite fixo de cinco tentativas e autenticam novamente a associação à sala. `mergeRoomState` preserva revisões, mensagens e sequências de reprodução já recebidas quando snapshots chegam fora de ordem. Ver DEPLOYMENT.md.


## React Query e recuperação de erros

`QueryProvider` cria um QueryClient por árvore da aplicação, sem cache global compartilhado entre usuários no SSR. `useEnterRoom` usa uma mutation sem retry automático, mantendo uma operação por montagem/efeito replay. `useRoomAccess` consulta a credencial da aba, com cancelamento e retry limitado para falhas de leitura. O cache de acesso é temporário (`gcTime: 0`).

`useRoomState` observa o cache de sala; eventos Socket.IO e ACKs atualizam esse cache com `setQueryData`. A referência usada pela negociação de mídia continua sendo atualizada de forma síncrona antes da renderização. Não há polling para substituir o WebSocket, nem persistência do cache no localStorage. Ao encerrar a sessão, mensagens e entradas do cache são limpas.

`not-found.tsx` atende rotas desconhecidas. Os parâmetros de sala e convite também são validados no servidor para URLs malformadas. Convites bem formados, mas vencidos ou revogados, mostram o erro de entrada com recuperação explícita.

`error.tsx` trata erros inesperados da rota e integra o reset do React Query ao retry do Next.js 16.5. `global-error.tsx` possui seu próprio html/body e tema escuro, sem depender do QueryProvider que pode ter falhado. Mensagens internas e stack nunca são renderizadas. Criação de sala não é repetida automaticamente em caso de falha; só há uma nova tentativa por ação explícita.

O cenário especializado `npm run test:e2e -- errors` deve ser executado com build de produção (`npm start`) e API ativa; o overlay de desenvolvimento do Next intercepta erros de propósito e não representa a tela publicada. Ele confere status 404, URLs inválidas, responsividade, axe, ocultação de detalhes e recuperação do error boundary.


## Organização do código

`src/components/room-client.tsx` compõe a tela. A feature em `src/features/room/` mantém o ciclo da conexão e a interface separados:

- `use-room-session.ts` cuida de Socket.IO, entrada/reconexão, cache do React Query e confirmação de mensagens pendentes. Atualiza o snapshot de mídia antes do render para preservar sinais que chegam cedo.
- `use-room-controller.ts` coordena estado de interface, ações do anfitrião, microfone e controles do player. Os componentes visuais recebem callbacks e não emitem eventos de rede diretamente.
- `room-header`, `room-toolbar`, `room-stage`, `room-settings`, `chat-panel`, `participant-list` e `remote-audio` renderizam áreas próprias. O rascunho do chat permanece no controller para sobreviver à troca de abas e ao fullscreen.

`src/lib/media.ts` continua sendo a entrada pública de mídia. `src/lib/media/` separa captura de tela, microfone, ciclo dos peers, sinalização SDP/ICE, metadados no data channel, envio de tracks e estatísticas. As gerações de negociação, a fila de operações por peer e o descarte de operações assíncronas antigas permanecem preservados. Trocas de chat ou de qualidade não recriam a captura.

## Contratos da sala e reprodução

O controller constrói props tipadas para cabeçalho, toolbar, palco e sidebar. `RoomClient` compõe esses contratos; não recebe uma lista de setters internos. `use-room-commands.ts` valida a conexão, executa comandos e mantém um contador de operações pendentes. A captura é invocada antes de qualquer espera de rede para preservar a ativação do clique. `use-room-panels.ts` mantém rascunho e foco durante alternância de abas. `presentation-model.ts` deriva textos e ações da permissão, do apresentador e da disponibilidade da captura, com regras puras testadas.

A sala não tem abas de Tela/Assistir junto nem player de teste. O palco atende ao compartilhamento de tela. A barra superior exibe somente o estado da reprodução externa recebido em `room.watch` e o acesso à extensão, aberto em outra aba. O bridge da extensão continua publicando/recebendo comandos com o backend; o player e seus controles ficam no site externo. O status mostra aguardando conexão, aguardando sincronização, reproduzindo, pausado ou carregando. Ele descreve o último estado recebido pela sala e não comprova que o player local de cada convidado está pronto. A reconexão recupera esse estado no snapshot da sala.

`src/lib/api.ts` preserva a entrada pública. Seus módulos separam HTTP, confirmação de comandos Socket.IO e armazenamento das capacidades da aba. Dados locais são lidos como `unknown`, validados antes da retomada e tratados como ausentes quando o navegador bloqueia acesso ao storage. O timer de confirmação é liberado também quando o transporte lança durante o envio.
