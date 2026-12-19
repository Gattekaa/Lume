# Redesign em dark mode

## Direção

Ferramenta de salas privadas, com uma interface de mídia discreta. Página inicial e produto usam o mesmo tema escuro, inclusive em sistema configurado para tema claro. Não existe seletor de tema. A direção de marketing da skill design-taste-frontend foi aplicada somente à página inicial; a sala foi tratada como interface funcional de comunicação.

Parâmetros: DESIGN_VARIANCE 5, MOTION_INTENSITY 2, VISUAL_DENSITY 4. A prioridade é uma ferramenta legível e previsível, com pouco movimento e protagonismo da mídia.

## Auditoria anterior

O visual anterior misturava landing creme e sala verde-escura, slogans editoriais, serif itálica, tipografia muito grande, círculo decorativo e botões em pílula. Esses elementos competiam com a ação principal. O painel de configurações alongava a coluna do palco. O redesenho mantém os fluxos, mas substitui essa composição por superfícies neutras, tipografia de interface e controles compactos.

## Sistema

- Canvas #111315, superfícies #181b1e e #202428, palco #0c0e10.
- Texto #edf0f2, secundário #a0a9b1; um acento verde acinzentado #b1cbb8.
- Erros e saída usam rosa dessaturado apenas para significado. Avisos usam âmbar dessaturado.
- Fonte Geist variável com next/font/local; WOFF2 incluído via pacote aberto, sem fontes remotas em runtime.
- Botões e campos: 6px; painel de mídia: 8px. Play circular é uma convenção exclusiva do player. Avatares usam cantos discretos; o ponto de presença representa estado real.
- Transições de cor de 150ms, sem autoplay decorativo ou animação de entrada. prefers-reduced-motion remove transições.
- Estilos em utilitários Tailwind 4, com um único CSS global de tokens/base. Popup compilado pelo mesmo Tailwind e fonte local com licença OFL incluída.

## Interfaces

Página inicial com abertura direta de sala e um vídeo local real, reproduzível sob demanda. O clipe é arte abstrata original de linhas em movimento e também serve ao teste de sincronização; não há participantes ou transmissões fictícios. Uma imagem do próprio clipe é usada como poster.

Sala com palco maior, barra de mídia, chat e participantes. Configurações ocupam o painel lateral; no celular o foco e a rolagem levam ao painel quando ele é aberto. Ao fechar, o foco retorna ao controle. Entrar continua sem cadastro ou formulário. A página da extensão, 404, carregamento e erros compartilham os mesmos tokens escuros.

## Validação

`npm run test:e2e -- design` verifica tema fixo com preferência de sistema clara, layout sem overflow, tamanho do botão principal, demonstração reproduzível e auditoria axe WCAG A/AA em páginas e estados. O popup é analisado como fixture de layout, sem afirmar instalação MV3. Screenshots e relatório ficam em work/.

`npm run test:e2e -- frontend`, `npm run test:e2e -- media` e `npm run test:e2e -- watch` preservam verificações dos fluxos reais. O teste de mídia continua limitado a localhost, microfone sintético e captura de canvas; não valida redes diferentes ou seletor nativo. A auditoria automatizada não substitui leitores de tela e revisão manual completa de teclado.

## Seletor de dispositivo

O menu nativo do campo de microfone foi substituído por SelectField reutilizável, baseado em [Radix Select](https://www.radix-ui.com/primitives/docs/components/select). Todas as partes visuais usam os tokens Tailwind do app, inclusive o popup em portal. A lista respeita o viewport e tem rolagem; a seleção pode ser feita por ponteiro ou teclado. A integração preserva o valor vazio como padrão do sistema e informa dispositivo indisponível quando a seleção não existe mais.


## Nome provisório e marca compartilhada

Lume é o nome provisório escolhido pelo usuário. Wordmark, título das páginas, favicon e extensão usam Lume. O símbolo reutiliza exatamente o path do Gatree/portfólio; no cabeçalho apenas a área vazia ao redor do desenho foi recortada no viewBox. Cor do app permanece #b1cbb8, com o tema escuro existente. O nome ainda pode mudar sem migrar sessões ou links. Identificadores de storage, protocolo e banco permanecem compatíveis com as versões anteriores. A pasta do projeto foi renomeada para lume.
