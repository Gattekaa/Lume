# Mídia direta

`src/lib/media.ts` contém o único `iceServers`: STUN público, sem TURN e sem SFU. Cada participante tem uma conexão direta com cada outro participante (sem teto numérico configurado). O hook mede o upload agregado por `getStats`, em kb/s, incluindo todas as conexões; a ausência de um teto de participantes não garante desempenho em grupos grandes. Para uma tela enviada a três pessoas o apresentador transmite três cópias.

A negociação usa papéis estáveis pelos ids dos participantes: apenas um lado inicia a oferta e cria o data channel. Três transceivers negociam tela, áudio da tela e voz desde a entrada, com stream IDs estáveis e um único transporte BUNDLE. Iniciar, parar ou trocar uma fonte substitui tracks nos senders existentes. Operações SDP/ICE são serializadas por peer; candidatos aguardam a descrição da geração ICE correspondente. A sinalização é restrita à sala pelo backend. O listener de sinalização é instalado antes de Socket.IO connect(), sem aguardar o efeito React do player. Um inbox por socket preserva SDP/ICE até a mídia estar pronta; disconnect descarta sinais pendentes antigos. O buffer de inicialização é limitado a 256 sinais, removendo candidatos antes de descrições quando precisa liberar espaço; isso não limita a admissão de participantes. A fila SDP/ICE de cada peer continua separada e serializada.

O estado de sala usado pela mídia é atualizado sincronicamente nos eventos/ACK de sala, antes do commit da interface. Assim uma oferta válida de um novo participante não é recusada porque a lista renderizada ainda está atrasada, e um efeito antigo não fecha o peer recém-criado. A UI continua usando React normalmente. No fluxo saudável, convidados já presentes recebem o vídeo sem recarregar/retry quando o apresentador começa ou reinicia a captura. O retry do palco fica restrito ao estado de falha; configurações continuam oferecendo recuperação manual para falhas reais. Um data channel de metadados identifica streams de microfone e captura, sem gravar nem retransmitir conteúdo por servidor. `remoteScreens` inclui áudio capturado quando disponível; `remoteAudio` inclui apenas microfones. A interface deve reproduzir uma única vez cada stream e oferecer um botão para desbloquear áudio se autoplay for recusado.

Microfone inicia desligado. `toggleMic(deviceId?)` solicita consentimento no gesto do usuário e permite trocar o dispositivo. A análise local de volume publica somente um booleano de fala. `startScreen` abre o seletor diretamente no gesto do botão. O anfitrião recebe a concessão do servidor após escolher a origem e antes de publicar qualquer track; o convidado precisa ter recebido autorização previamente. O seletor nativo solicita tela/aba/janela e, quando suportado, áudio. A ausência de áudio aparece explicitamente. Cancelamento libera a concessão para evitar reserva permanente.

Uma tentativa tem limite de 20 segundos. Perda de conexão aguarda 2,5 segundos e tenta ICE restart uma vez, com novo limite. Falha exige ação de tentar novamente. O chat e o protocolo de sincronização usam Socket.IO e continuam independentes. Não existe garantia de conexão em redes corporativas, NAT restritivo ou firewalls; trocar STUN não resolve isso de forma garantida. TURN poderá ser adicionado futuramente na configuração centralizada, com credenciais temporárias e autorização própria.

Parar pelo navegador, revogar a apresentação, sair ou desmontar a sala libera tracks e conexões. Perder temporariamente a sinalização preserva a mídia já estabelecida; a reconexão não abre dispositivos ou inicia uma captura nova.

## Validação necessária em dispositivos reais

O build e a checagem de tipos não comprovam transporte entre redes. Validar desktop Chrome/Edge com dois dispositivos em redes distintas: tela com e sem áudio, parada nativa, cancelamento, negação de microfone, troca de dispositivo, upload do apresentador com grupos maiores, rede restritiva, timeout, retry, revogação, remoção e saída. Confirmar indicadores do navegador apagados após sair. Duas abas locais comprovam apenas integração local, nunca conectividade entre redes.

## Teste automatizado executado

`node tests/media.browser.mjs` passou com Chrome headless em dois contextos isolados, frontend e backend locais e PostgreSQL real. O teste verificou conexões WebRTC nativas conectadas, microfone sintético nos dois sentidos, liberação da track ao mutar, bytes RTP de vídeo recebidos, parada/reinício de compartilhamento, handler de encerramento pelo navegador, liberação de todas as tracks ao sair e fechamento dos peers, sem exceções não tratadas.

A captura usa uma fixture explícita `canvas.captureStream` no lugar do seletor nativo; o áudio usa o dispositivo sintético do Chrome. Isso valida transporte RTP e ciclo de vida, mas não valida seletor nativo, áudio capturado, dispositivos físicos, redes distintas, NAT/firewall nem upload com grupos maiores. Para executar novamente, iniciar a aplicação na porta 3000 e usar uma instalação local do Chrome. O teste exige que a aplicação local já esteja em execução.

`node tests/media-failure.browser.mjs` também passou: em dois contextos locais, uma injeção de falha impede deliberadamente a conclusão de `setRemoteDescription`. Ambos encerraram a tentativa após o timeout de 20 segundos, fecharam os peers e exibiram falha com ação de retry. Depois da falha, uma mensagem atravessou o chat e o status da reprodução externa continuou recebendo comandos da ponte da extensão. A sala não tem player HTML5 de teste. Atualizações de chat/watch não criaram novas tentativas silenciosas; o retry manual criou um peer novo. Trata-se de falha sintética de negociação, não de validação de NAT, firewall ou redes restritivas reais.

## Correção de negociação Brave → Chrome

A regressão foi reproduzida com o Brave instalado como anfitrião e o Chrome instalado como convidado, em processos e perfis temporários separados. Com captura já ativa, ambos criavam ofertas iniciais e data channels; o rollback no Brave falhou em setLocalDescription com `Failed to start SCTP transport`. Não era necessário acessar o Instagram para reproduzir: a captura sintética com vídeo/áudio já disparou a falha.

Correção: um único iniciador por par, uma fila de operações SDP/ICE por conexão e separação de falha de negociação de timeout de rede. A troca de captura usa RTCRtpSender.replaceTrack por função (vídeo, áudio capturado, microfone), mantendo IDs de stream estáveis. A recepção armazena metadados independentemente da ordem entre Socket.IO e RTC; a exposição da tela continua condicionada ao presenterId autorizado do servidor.

Retry envia restart ao par, recria os dois peers e inclui connectionId/replyTo nos sinais. Respostas de uma tentativa encerrada são descartadas. O servidor valida e retransmite esses campos apenas entre participantes da mesma sala. A mídia continua direta com a mesma configuração STUN; sem TURN ou SFU.

`npm run test:e2e -- media-browsers` valida Brave/Chrome reais no macOS: entrada durante captura com áudio, seis trocas alternando presença de áudio, microfones simultâneos, retry dos dois lados, vídeo recebido e número limitado de transceivers. O teste usa canvas e áudio sintético, não a janela real do Instagram ou dispositivos físicos. O teste geral de mídia, o de timeout com chat/watch independentes, a integração PostgreSQL e o build também devem passar.

Após atualizar esta versão, recarregue os dois navegadores e inicie uma sala nova para que ambos usem o novo protocolo. A seleção nativa da janela real e redes diferentes continuam exigindo validação manual.

Referências consultadas: [perfect negotiation](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation), [setRemoteDescription](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/setRemoteDescription) e [addIceCandidate](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/addIceCandidate).

## Perfis de transmissão e medição

A captura sempre pede resizeMode none, sem resolução ou FPS impostos pelo convidado. O anfitrião não seleciona perfil de envio. O vídeo original alimenta a prévia e clones de track por conexão; áudio e microfone preservam o fluxo existente. Cada clone compartilha a fonte de captura e tem contentHint e parâmetros próprios.

A qualidade pertence ao receptor e começa em Automático. Preferências de resolução, FPS e prioridade são transmitidas pelo data channel existente, com versão crescente e validação de valores. A identidade é a conexão autenticada/sinalizada entre os participantes; uma mensagem não escolhe nem controla outro peer. A aplicação do sender responde com confirmação da mesma versão. Duplicatas/versões antigas são ignoradas, mensagens malformadas não interrompem a negociação e falha ou ausência de confirmação gera aviso/retry no receptor. Reabrir o canal depois de reconectar reapresenta a preferência atual. Nenhuma preferência solicita captura/microfone no convidado.

| Recepção | Dimensões máximas desejadas | Teto de vídeo por receptor (Auto/30 FPS) |
|---|---|---|
| Automático (padrão) | Adaptação nativa do WebRTC | 24 Mb/s |
| Original | Resolução da fonte | 24 Mb/s |
| Economia | 1280×720 | 2,5 Mb/s |
| Alta qualidade | 1920×1080 | 8 Mb/s |
| Alta definição | 2560×1440 | 14 Mb/s |

Para uma escolha manual, scaleResolutionDownBy é calculado com as dimensões da captura original, preservando a proporção e sem ampliar uma fonte menor. O parâmetro pertence somente àquele RTCRtpSender. O monitor de dimensões recalcula a escala se a janela muda de tamanho, sem applyConstraints no vídeo original. Captura, prévia e demais conexões não são reconfiguradas pela preferência do convidado. Isso economiza banda antes de transmitir, em vez de redimensionar somente o elemento HTML no receptor. Parar/substituir a captura, sair ou fechar o peer libera seus clones, sem parar a fonte dos outros convidados.

FPS é separado: Auto remove maxFramerate do sender; 30 e 60 impõem o teto apenas daquela conexão. Não alteram frameRate da captura. Com 60 FPS explícitos, o teto de bitrate dos presets aumenta em 50%, limitado a 24 Mb/s, sem estabelecer um bitrate mínimo. Fluidez, padrão, usa motion/maintain-framerate no clone; Nitidez usa text/maintain-resolution. A prévia mantém a fonte original, não o resultado comprimido de cada destinatário.

São alvos e tetos, não garantias de resolução, taxa efetiva ou bitrate mínimo. A origem escolhida, capacidade do dispositivo, navegador e rede continuam determinantes. Cada receptor recebe uma cópia, portanto o upload total cresce com o grupo. Não há aumento de resolução artificial de uma origem pequena.

A mudança usa setParameters no sender da conexão solicitante, sem applyConstraints na captura ou novo seletor. Os parâmetros preservam encodings, ordem e transactionId; se a implementação recusar a preferência de degradação, tenta somente os campos de encoding. Senders ainda sem encodings são configurados após a negociação. Recursos não suportados geram aviso sem interromper a mídia.

O hook obtém as dimensões e o limite de quadros da captura local por getSettings e, no convidado, dimensões/fps recebidos por getStats. Upload agregado e limitação por banda/CPU continuam medidos internamente; as métricas persistentes abaixo do player foram removidas da interface.

Referências: [setParameters](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters), [constraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints) e [contentHint](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/contentHint).

## Compartilhar em um clique e autoplay

O anfitrião clica uma vez em Compartilhar tela para abrir getDisplayMedia, sem aguardar rede antes do seletor. Após escolher a origem, a concessão é confirmada pelo servidor antes de anexar tracks aos peers. Cancelar antes dessa concessão não reserva a apresentação nem encerra outra pessoa. Falha de autorização ou perda da sessão libera a captura; convidados continuam sem poder conceder autorização a si mesmos.

MediaVideo ignora resultados de tentativas antigas e AbortError de reprodução interrompida. Vídeo sem áudio inicia mudo. Com áudio, tenta reproduzir normalmente; se o navegador recusar autoplay audível, inicia a imagem muda e oferece Ativar áudio com motivo explícito. A ação tenta novamente dentro do clique. Outros erros reais têm retry próprio, sem promises rejeitadas sem tratamento. Isso respeita a política do navegador, sem presumir que áudio automático será permitido.

Referências: [getDisplayMedia e ativação transitória](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [play](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play) e [autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay).

A escolha de microfone foi movida para um popover nos controles do player, disponível também no fullscreen. Entradas são enumeradas sem pedir captura e atualizadas em devicechange. A troca ativa solicita a nova entrada primeiro; somente após sucesso libera a anterior. Permissão negada preserva a entrada e o estado anteriores. Mutar continua encerrando tracks e análise de volume.

## Preservação de texto em telas de alta densidade

O preset 1080p aplicava dimensões ideais de 1920×1080 e permitia ao navegador reduzir os pixels da captura antes do encoder. Um texto rasterizado em uma fonte com densidade maior perde bordas nessa etapa; aumentar o bitrate depois não restaura esses pixels.

A captura original usa resizeMode none na solicitação e aplica resizeMode exact none na track após o consentimento, sem largura/altura que induzam novo escalonamento. A forma exact não é enviada a getDisplayMedia. Presets de recepção reduzem a cópia codificada por conexão, mantendo esse modo da captura original. Uma implementação que recuse o modo original mantém captura funcional e recebe aviso. Captura e senders permanecem os mesmos; não se usa SDP munging nem bitrate mínimo não padronizado.

A captura preserva a solicitação de pixels nativos. A classificação e a adaptação de cada envio seguem a prioridade solicitada por seu receptor. A opção Nitidez usa text/maintain-resolution para manter os pixels e detalhes de texto quando há recursos. A opção Fluidez usa motion/maintain-framerate para permitir reduzir resolução sob carga e preservar movimento. Não se tenta inferir automaticamente se uma janela mistura texto e vídeo. O teto continua por receptor. O app não promete original intacto no receptor nem imagem sem compressão.

Referências: [downscaling e source pixel ratio](https://w3c.github.io/mediacapture-screen-share/#downscaling-and-frame-decimation) e [contentHint text](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/contentHint).

## Áudio da captura e chamadas externas

A solicitação centralizada em src/lib/screen-capture.ts agora pede systemAudio exclude, windowAudio window, selfBrowserSurface exclude e audio.restrictOwnAudio true. O objetivo é oferecer áudio da aba ou do aplicativo selecionado sem incluir o som global do computador, e tentar excluir o áudio da própria aba da sala. Microfone continua sendo uma captura independente.

Esses campos são preferências do navegador, não comprovação do escopo do áudio retornado. Não há detecção portável confiável que confirme que um audio track de janela exclui Discord e todos os outros apps. Navegadores podem ignorar preferências; suporte a áudio por aplicativo depende da versão e do SO. restrictOwnAudio tenta remover o áudio da aba capturadora, não de um Discord externo.

Para conteúdo web, compartilhar uma aba com seu áudio é o caminho recomendado para não reenviar uma chamada de outro app. Capturar a janela não implica capturar somente o som daquela janela: algumas implementações usam áudio do aplicativo inteiro, outras oferecem apenas o sistema. A ausência de áudio informa ao usuário que ele pode compartilhar uma aba. A aplicação não tenta separar voz do Discord depois que ela entrou misturada no áudio da captura.

Um seletor HTML próprio não concede ao site acesso direto às janelas e ao áudio de processos do SO. Para controle nativo, uma opção é um aplicativo ou auxiliar com ScreenCaptureKit no macOS, usando filtro por aplicativo para incluir a origem e excluir Discord. O filtro de áudio é por aplicativo, não por janela individual; se a chamada estiver no mesmo navegador capturado, essa distinção continua relevante. Um empacotador desktop sem integração apropriada não fornece essa exclusão automaticamente. Permissões do SO continuam necessárias.

Referências: [opções getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [preferências podem ser ignoradas](https://w3c.github.io/mediacapture-screen-share/#dom-displaymediastreamoptions-windowaudio), [áudio por aplicativo no Chromium/macOS](https://chromium.googlesource.com/chromium/src/+/71e87a9a6bfb40e74ae715c1052ac4ffaaac5f05) e [filtros de áudio ScreenCaptureKit](https://developer.apple.com/videos/play/wwdc2022/10155/).


## Recuperação da conexão

Perdas transitórias do transporte de sinalização preservam peers conectados, data channels, tracks e o mesmo elemento de vídeo. A presença offline não remove um peer enquanto o participante mantém acesso válido. A permissão de apresentação permanece durante o prazo de reconexão, mas revogação, remoção e expiração continuam sendo decididas pelo servidor. Negociações incompletas podem ser refeitas ao reconectar; recarregar a página anuncia uma nova geração de mídia. A oferta inicial também identifica essa geração quando chega antes da introdução; respostas destinadas à geração anterior são descartadas. Ao abrir o data channel, cada lado solicita os identificadores atuais de streams depois de instalar seu listener, incluindo canais recebidos já abertos. Uma desconexão explícita pelo servidor (remoção/encerramento) e o unmount continuam liberando os dispositivos. A regressão de mídia bloqueia a sinalização de anfitrião e convidado separadamente, verifica quadros decodificados durante a queda e confere a identidade do player, streams e peers, além do retorno do chat.

## Contratos de transporte

`usePeerConnections` adapta o ciclo React à sessão de transporte. `peer-session.ts` coordena fontes locais e conexões, emitindo eventos de streams, conexão, falha, aplicação de preferências e métricas. O transporte não recebe setters do React. `peer-events.ts` cuida de ICE e negociação; `channel-message.ts` valida mensagens recebidas como uma união discriminada antes de executar comandos.

`use-playback-preferences.ts` mantém preferências, versão e timeout de confirmação. O polling de estatísticas aguarda a leitura atual antes de agendar outra e descarta resultados depois do cancelamento. A fila de SDP/ICE, gerações de peer e preservação da captura durante reconexões continuam nas respectivas camadas.


## Picture-in-Picture

O controle fica ao lado da tela cheia. Cada apresentação mantém o mesmo elemento de vídeo e uma stream de reprodução estável, separada da stream recebida pelo transporte. A API nativa abre a janela flutuante a partir do clique; navegadores com a API de apresentação do WebKit usam essa alternativa. O botão só aparece quando há suporte e fica disponível depois que os metadados do vídeo carregam.

Durante uma reconexão, o player permanece montado enquanto a mesma apresentação continua autorizada. Tracks recebidas de uma nova conexão são adicionadas à stream de reprodução antes de remover as anteriores; o `srcObject` não é limpo nessa troca. O retorno de uma track ao estado ativo também tenta retomar a reprodução. Isso permite que o PiP receba os novos quadros sem solicitar outra abertura da janela.

Eventos nativos atualizam o botão quando a janela é aberta ou fechada pelo sistema. Encerrar a apresentação ou desmontar o player fecha somente o PiP desse vídeo. Uma solicitação recusada exibe um aviso e permite tentar novamente. A janela nativa contém o vídeo; o chat permanece na sala.

`npm run test:e2e -- picture-in-picture` verifica PiP nativo no Chrome com vídeo recebido por WebRTC, entrada/saída, fechamento externo, identidade da stream, continuidade dos quadros, reconexão de anfitrião/convidado com reconstrução dos peers e aba em segundo plano, controles em larguras menores e fechamento ao parar a transmissão. A indisponibilidade, a recusa e a API do Safari usam fixtures explícitas; o teste não valida um iPhone físico.
