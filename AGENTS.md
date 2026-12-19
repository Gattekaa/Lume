<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Estilos

Use utilitários e variantes do Tailwind nos componentes. Compartilhe conjuntos de classes estáticas quando necessário. Não crie CSS Modules nem folhas de estilo para componentes ou layouts.

`src/app/globals.css` contém somente a entrada do Tailwind, os tokens de `@theme` e as animações usadas por utilitários `animate-*`. O CSS do popup da extensão é gerado pelo Tailwind; altere suas classes em `extension/popup.html`, sem editar o artefato gerado.
