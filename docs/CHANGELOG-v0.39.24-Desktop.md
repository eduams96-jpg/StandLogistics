# Stand Logistics v0.39.24 Desktop

## Objetivo
Quinta ronda de emagrecimento do renderer: retirar mais páginas do `app.js`, reduzir o grafo carregado no arranque e eliminar hidratações/pedidos que aconteciam sem o utilizador pedir essa informação.

## Alterações
- `Hoje` → `public/modules/today-ui.js`, carregado sob demanda.
- `Capacidade Anual` → `public/modules/capacity-ui.js`, carregado sob demanda.
- `operational-ui.js`, `execution-polish.js` e `review-polish.js` deixam de ser imports estáticos de `app.js`; cada domínio lazy passa a importar apenas os helpers que usa.
- `app.js` desce de 178 678 para 153 341 bytes (-14,2%). Desde a v0.39.21, desceu 60,5%.
- JavaScript inicial desce de 203 912 para 161 778 bytes (-20,7%).
- Imports JS estáticos descem de 7 para 4; módulos auxiliares estáticos descem de 25 234 para 8 437 bytes (-66,6%).
- Pedidos estáticos iniciais descem de 9 para 6 (5 JS incluindo `app.js` + 1 CSS).
- O bloco fechado “Contexto secundário” em Hoje deixa de carregar `/audit` e `/analytics` automaticamente; ambos são hidratados apenas ao abrir o bloco.
- O resultado de `/automations/status` já obtido por Hoje alimenta o cache/badge global, evitando o pedido duplicado feito após a navegação.
- A densidade visual deixa de ser reaplicada em todas as mudanças de página.
- Novo `ui-domain-lazy-v03924-smoke.mjs` protege as duas extrações, a redução dos imports estáticos, a hidratação tardia e o orçamento <155 KB para `app.js`.

## Compatibilidade
- Schema interno: 3 (inalterado).
- Dados existentes: compatíveis.
- Atualização incremental suportada a partir da v0.39.23.
- Rollback seguro ao nível de ficheiros, sem migração de schema nesta versão.
