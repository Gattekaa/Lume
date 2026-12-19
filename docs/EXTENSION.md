# Extensão experimental

Manifest V3, Chrome/Brave/Edge no computador. A página `/extension`, acessível pela navbar e pela barra de status da sincronização na sala, oferece o download do ZIP e o guia de instalação manual. Extraia a pasta `lume-extension` e carregue-a como extensão descompactada no modo de desenvolvedor. Popup compilado com Tailwind, sem script inline. Permissões: activeTab, scripting e storage. Sem permissões globais de hosts, cookies, webRequest ou credenciais do provedor. Cada injeção exige clicar no popup com a aba desejada ativa. Estado de conexão fica em storage.session; tokens da sala nunca são enviados à extensão.

1. Abra uma sala no Lume e clique **Conectar esta aba da sala**.
2. Abra um item público em https://archive.org/details/… e clique **Conectar player do Archive**.
3. Cada participante repete esses passos e mantém a sala aberta. Somente o dono pode emitir comandos aceitos pelo backend.
4. **Desconectar** interrompe a aplicação dos comandos e restaura playbackRate. Recarregar uma aba exige reconectar pelo popup. Fechar a sala desconecta o bridge.

O bridge valida origem e formato; o service worker só encaminha mensagens das duas abas explicitamente vinculadas. Os eventos não transportam vídeo. O adaptador usa exclusivamente HTMLVideoElement, sem DRM, extração ou retransmissão. A seleção atual é um item único, sem suporte anunciado a episódios/playlists. URLs de conteúdo só identificam items archive.org/details; não existe navegação automática ou abertura de conteúdo pelo participante.

## Estado de viabilidade

O protocolo do adaptador passou em fixture HTML5 controlada: aplicar play/posição, evitar eco, ignorar sequências antigas, emitir comandos somente no modo controlador e restaurar velocidade ao desconectar. Esse teste substitui a API chrome por um stub e **não comprova empacotamento/instalação MV3**.

Foi inspecionada a página real https://archive.org/details/BigBuckBunny_328 no Chrome headless. A página carregou, mas após sete segundos não havia `video` nem iframe de player no DOM acessível. Portanto o adaptador ainda não tem viabilidade confirmada nesse provedor e a etapa7 está parcial. Não anuncie suporte ao Internet Archive ou a serviços comerciais. `tests/archive.browser.mjs` reproduz a inspeção; não baixa/salva mídia.

Próxima validação necessária: Chrome/Edge com extensão descompactada, página real e dois dispositivos; verificar criação tardia do player, permissões activeTab, comportamento após reload, autoplay e navegação. Atualizar seletor/adaptador apenas se o provedor expuser controles HTML5 permitidos. Não tentar contornar restrições ou DRM.

O download em `/api/extension/download` empacota somente os arquivos da extensão e gera `config.js` com a origem exata do app de onde o pacote foi baixado. O popup só conecta salas nessa origem. Assim o mesmo download atende ao domínio publicado e ao acesso local, sem liberar hosts por curinga. A pasta fonte mantém `localhost:3000` como padrão para desenvolvimento. O build compila o CSS e inclui os arquivos da extensão na Function de download. A extensão continua experimental e não foi publicada em loja nem carregada no perfil pessoal do usuário.
