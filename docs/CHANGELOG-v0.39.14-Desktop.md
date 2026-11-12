# Stand Logistics v0.39.14 Desktop

## Polimento profundo e otimização

- Coalescência de pedidos GET idênticos enquanto estão em curso, sem cache persistente.
- Redesenho de pesquisas/filtros agrupado por frame para reduzir trabalho de DOM.
- Indicador de navegação, skeleton sem flashes e recuperação de erros com botão de retry.
- Reutilização de `Intl.NumberFormat` e `Intl.DateTimeFormat`.
- Melhorias transversais em tabelas, scroll, estados vazios, foco, formulários e responsividade.
- Modais focam o primeiro campo útil e mantêm cabeçalho estável.
- Correção do offset sticky da barra operacional da Feira.
- Novo `runtime-polish.js` + `runtime-polish.css`.
- Schema de dados mantém-se em 3.
